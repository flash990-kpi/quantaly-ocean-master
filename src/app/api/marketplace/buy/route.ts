import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  getAdminDb,
  getConfiguredDatabaseId,
  getConfiguredProjectId,
  isAdminCredentialError,
  isAdminFirestoreConfigured,
  isFirestoreDatabaseNotFoundError,
  verifyFirebaseIdToken,
} from '@/lib/firebaseAdmin';
import { checkRateLimit } from '@/lib/rateLimit';
import { getSeedMarketplaceItemById } from '@/data/seedMarketplaceCatalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SALES_SHARD_COUNT = 5;

const buyRequestSchema = z.object({
  itemId: z.string().min(1).max(128),
});

/**
 * Server-Authoritative Atomic Marketplace Purchase (Quantaly v3.1)
 * - Verifies Firebase ID Token cryptographically (Zero Trust on client UID/balance/price).
 * - Runs adminDb.runTransaction checking live qntTokens >= item.priceQnt and no duplicate purchase.
 * - Atomically deducts qntTokens, records users/{uid}/purchases/{itemId}, appends immutable
 *   users/{uid}/transactions/{txId}, and increments a random sales shard (shard_0..shard_4).
 */
export async function POST(req: NextRequest) {
  const authResult = await verifyFirebaseIdToken(req);
  if (!authResult.ok) return authResult.response;
  const { user: authUser } = authResult;

  const rl = checkRateLimit({
    req,
    bucket: 'marketplace-buy',
    maxRequests: 25,
    windowMs: 60_000,
    identity: authUser.uid,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste di acquisto. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const rawBody = await req.json();
    const parsed = buyRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parametri di acquisto non validi', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    if (!isAdminFirestoreConfigured()) {
      return NextResponse.json(
        {
          error:
            'Firebase Admin SDK non ancora configurato sul server (imposta FIREBASE_SERVICE_ACCOUNT_KEY per abilitare le transazioni Marketplace server-authoritative).',
          code: 'ADMIN_SDK_UNCONFIGURED',
        },
        { status: 503, headers: rl.headers }
      );
    }

    const { itemId } = parsed.data;
    const adminDb = getAdminDb();
    const buyerRef = adminDb.collection('users').doc(authUser.uid);
    const purchaseRef = buyerRef.collection('purchases').doc(itemId);
    const itemRef = adminDb.collection('marketplace_items').doc(itemId);
    const txId = `tx-buy-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const buyerTxRef = buyerRef.collection('transactions').doc(txId);
    const shardIdx = crypto.randomInt(0, SALES_SHARD_COUNT);
    const shardRef = itemRef.collection('sales_shards').doc(`shard_${shardIdx}`);
    const timestamp = new Date().toISOString();

    const txResult = await adminDb.runTransaction(async (tx) => {
      const [buyerSnap, purchaseSnap, itemSnap] = await Promise.all([
        tx.get(buyerRef),
        tx.get(purchaseRef),
        tx.get(itemRef),
      ]);

      const seedFallback = !itemSnap.exists ? getSeedMarketplaceItemById(itemId) : undefined;
      if (!itemSnap.exists && !seedFallback) {
        throw new Error('ITEM_NOT_FOUND');
      }
      if (purchaseSnap.exists) {
        throw new Error('ALREADY_PURCHASED');
      }

      const itemData = itemSnap.exists
        ? (itemSnap.data() as {
            title?: string;
            subject?: string;
            type?: string;
            author?: string;
            authorUid?: string;
            priceQnt?: number;
            driveFileUrl?: string;
            pdfFileName?: string;
          })
        : {
            title: seedFallback!.title,
            subject: seedFallback!.subject,
            type: seedFallback!.type,
            author: seedFallback!.author,
            authorUid: seedFallback!.authorUid,
            priceQnt: seedFallback!.priceQnt,
            driveFileUrl: seedFallback!.driveFileUrl,
            pdfFileName: seedFallback!.pdfFileName,
          };

      const authoritativePrice =
        typeof itemData.priceQnt === 'number' && Number.isFinite(itemData.priceQnt)
          ? Math.max(0, Math.round(itemData.priceQnt))
          : 0;

      if (itemData.authorUid === authUser.uid) {
        throw new Error('SELF_PURCHASE_NOT_ALLOWED');
      }

      const buyerData = buyerSnap.exists ? (buyerSnap.data() as { qntTokens?: number }) : {};
      const liveBalance =
        typeof buyerData.qntTokens === 'number' && Number.isFinite(buyerData.qntTokens)
          ? buyerData.qntTokens
          : 0;

      if (liveBalance < authoritativePrice) {
        throw new Error(`INSUFFICIENT_FUNDS:${liveBalance}:${authoritativePrice}`);
      }

      const newBalance = liveBalance - authoritativePrice;
      const itemTitle = itemData.title || 'Risorsa Marketplace';
      const itemAuthor = itemData.author || 'Autore Quantaly';

      const purchaseRecord = {
        itemId,
        title: itemTitle,
        subject: itemData.subject || 'Generale',
        type: itemData.type || 'notes',
        priceQnt: authoritativePrice,
        author: itemAuthor,
        purchasedAt: timestamp,
        serverAuthoritative: true,
      };

      const transactionRecord = {
        id: txId,
        type: 'debit' as const,
        amount: authoritativePrice,
        reason: `Acquisto: ${itemTitle}`,
        balanceAfter: newBalance,
        itemId,
        counterparty: itemAuthor,
        timestamp,
        serverAuthoritative: true,
      };

      tx.set(buyerRef, { qntTokens: newBalance }, { merge: true });
      tx.set(purchaseRef, purchaseRecord);
      tx.set(buyerTxRef, transactionRecord);
      if (itemSnap.exists) {
        tx.set(
          shardRef,
          { count: FieldValue.increment(1), updatedAt: timestamp },
          { merge: true }
        );
      }

      return {
        newBalance,
        purchaseRecord,
        transaction: transactionRecord,
        driveFileUrl:
          itemData.driveFileUrl && /^https?:\/\//i.test(itemData.driveFileUrl)
            ? itemData.driveFileUrl
            : undefined,
        pdfFileName: itemData.pdfFileName,
      };
    });

    return NextResponse.json(
      {
        success: true,
        serverAuthoritative: true,
        receiptId: txId,
        newBalance: txResult.newBalance,
        purchaseRecord: txResult.purchaseRecord,
        transaction: txResult.transaction,
        driveFileUrl: txResult.driveFileUrl,
        pdfFileName: txResult.pdfFileName,
        purchasedAt: timestamp,
      },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    if (isAdminCredentialError(error)) {
      return NextResponse.json(
        {
          error:
            'Credenziali Firebase Admin SDK non autorizzate per scrivere su Firestore. Configura FIREBASE_SERVICE_ACCOUNT_KEY.',
          code: 'ADMIN_SDK_UNCONFIGURED',
        },
        { status: 503, headers: rl.headers }
      );
    }

    if (isFirestoreDatabaseNotFoundError(error)) {
      const projectId = getConfiguredProjectId();
      const databaseId = getConfiguredDatabaseId();
      return NextResponse.json(
        {
          error: `Database Cloud Firestore "${databaseId}" non trovato nel progetto Firebase ${projectId}. Verifica l'ID database in firebase-applet-config.json e pubblica firestore.rules.`,
          code: 'FIRESTORE_DB_NOT_FOUND',
        },
        { status: 503, headers: rl.headers }
      );
    }

    const msg = error instanceof Error ? error.message : 'Errore transazione Marketplace';
    if (msg === 'ITEM_NOT_FOUND') {
      return NextResponse.json(
        { error: 'Risorsa non trovata nel catalogo Marketplace.' },
        { status: 404, headers: rl.headers }
      );
    }
    if (msg === 'ALREADY_PURCHASED') {
      return NextResponse.json(
        { error: 'Hai già sbloccato questa risorsa.' },
        { status: 409, headers: rl.headers }
      );
    }
    if (msg === 'SELF_PURCHASE_NOT_ALLOWED') {
      return NextResponse.json(
        { error: 'Sei già l’autore di questa risorsa: puoi accedervi gratuitamente.' },
        { status: 400, headers: rl.headers }
      );
    }
    if (msg.startsWith('INSUFFICIENT_FUNDS:')) {
      const [, live, reqPrice] = msg.split(':');
      return NextResponse.json(
        { error: `Saldo insufficiente: hai ${live} $QNT, servono ${reqPrice} $QNT.` },
        { status: 400, headers: rl.headers }
      );
    }

    return NextResponse.json({ error: msg }, { status: 500, headers: rl.headers });
  }
}
