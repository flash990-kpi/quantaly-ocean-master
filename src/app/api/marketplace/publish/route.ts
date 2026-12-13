import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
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

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLISH_REWARD_QNT = 50;

const publishSchema = z.object({
  title: z.string().trim().min(3).max(160),
  author: z.string().trim().min(1).max(120),
  school: z.string().trim().min(1).max(160),
  subject: z.string().trim().min(1).max(80),
  priceQnt: z.number().int().min(1).max(5000),
  description: z.string().trim().min(4).max(1200),
  type: z.enum([
    'notes',
    'mindmap',
    'summary',
    'cheat_sheet',
    'contrast_theme',
    'tutoring_slot',
  ]),
  previewText: z.string().trim().max(400).optional().default(''),
  pdfFileName: z.string().max(255).optional(),
  pdfFileSize: z.string().max(64).optional(),
  driveFileUrl: z.string().max(2048).optional(),
  pdfDataUrl: z.string().max(720_000).optional(),
  extractedText: z.string().max(185_000).optional(),
});

/**
 * Server-Authoritative Marketplace Publish Endpoint (Quantaly v3.1)
 * - Verifies Firebase ID Token cryptographically.
 * - Computes SHA-256 content hash server-side and atomically verifies uniqueness in
 *   `marketplace_content_hashes/{hashHex}` to block duplicate +50 $QNT farming.
 * - Segregates lightweight catalog metadata (`marketplace_items/{itemId}`) from private
 *   paywall-gated PDF/text payload (`marketplace_contents/{itemId}`).
 * - Credits +50 $QNT and writes immutable ledger record strictly via Firebase Admin SDK.
 */
export async function POST(req: NextRequest) {
  const authResult = await verifyFirebaseIdToken(req);
  if (!authResult.ok) return authResult.response;
  const { user: authUser } = authResult;

  const rl = checkRateLimit({
    req,
    bucket: 'marketplace-publish',
    maxRequests: 15,
    windowMs: 5 * 60_000,
    identity: authUser.uid,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe pubblicazioni ravvicinate. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const rawBody = await req.json();
    const parsed = publishSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dati risorsa non validi', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    if (!isAdminFirestoreConfigured()) {
      return NextResponse.json(
        {
          error:
            'Firebase Admin SDK non ancora configurato sul server (imposta FIREBASE_SERVICE_ACCOUNT_KEY per pubblicare risorse e accreditare +50 $QNT lato server).',
          code: 'ADMIN_SDK_UNCONFIGURED',
        },
        { status: 503, headers: rl.headers }
      );
    }

    const input = parsed.data;
    const safeDriveUrl =
      input.driveFileUrl && /^https?:\/\//i.test(input.driveFileUrl)
        ? input.driveFileUrl
        : undefined;
    const safePdfDataUrl =
      input.pdfDataUrl && input.pdfDataUrl.startsWith('data:application/pdf')
        ? input.pdfDataUrl.slice(0, 700_000)
        : undefined;
    const safeExtractedText = input.extractedText?.trim().slice(0, 180_000) || undefined;
    const hasPrivateContent = Boolean(safePdfDataUrl || safeExtractedText);

    const hashSource =
      safePdfDataUrl ||
      safeExtractedText ||
      `${input.title.toLowerCase()}::${input.previewText.toLowerCase()}::${input.description.toLowerCase()}`;
    const contentHash = crypto.createHash('sha256').update(hashSource, 'utf8').digest('hex');

    const itemId = `mp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const txId = `tx-pub-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const createdAt = new Date().toISOString();

    const adminDb = getAdminDb();
    const hashRef = adminDb.collection('marketplace_content_hashes').doc(contentHash);
    const itemRef = adminDb.collection('marketplace_items').doc(itemId);
    const contentRef = adminDb.collection('marketplace_contents').doc(itemId);
    const authorRef = adminDb.collection('users').doc(authUser.uid);
    const txRef = authorRef.collection('transactions').doc(txId);

    const lightweightItem = {
      id: itemId,
      title: input.title,
      author: input.author,
      authorUid: authUser.uid,
      school: input.school,
      miurCode: authUser.miurCode,
      subject: input.subject,
      priceQnt: input.priceQnt,
      rating: 5.0,
      reviewsCount: 0,
      salesCount: 0,
      description: input.description,
      type: input.type,
      previewText: (input.previewText || input.description).slice(0, 240),
      contentHash,
      hasPrivateContent,
      verifiedByPeer: true,
      createdAt,
      ...(input.pdfFileName ? { pdfFileName: input.pdfFileName } : {}),
      ...(input.pdfFileSize ? { pdfFileSize: input.pdfFileSize } : {}),
      ...(safeDriveUrl ? { driveFileUrl: safeDriveUrl } : {}),
    };

    const result = await adminDb.runTransaction(async (tx) => {
      const [hashSnap, authorSnap] = await Promise.all([tx.get(hashRef), tx.get(authorRef)]);

      if (hashSnap.exists) {
        throw new Error('DUPLICATE_CONTENT_HASH');
      }

      const authorData = authorSnap.exists ? (authorSnap.data() as { qntTokens?: number }) : {};
      const prevBalance =
        typeof authorData.qntTokens === 'number' && Number.isFinite(authorData.qntTokens)
          ? authorData.qntTokens
          : 250;
      const newBalance = prevBalance + PUBLISH_REWARD_QNT;

      const rewardTx = {
        id: txId,
        type: 'credit' as const,
        amount: PUBLISH_REWARD_QNT,
        reason: `Pubblicazione appunti "${input.title}"`,
        balanceAfter: newBalance,
        itemId,
        timestamp: createdAt,
        serverAuthoritative: true,
      };

      const { id: _ignoreId, ...catalogDoc } = lightweightItem;
      void _ignoreId;

      tx.set(hashRef, {
        itemId,
        authorUid: authUser.uid,
        createdAt,
      });
      tx.set(itemRef, catalogDoc);

      if (hasPrivateContent) {
        tx.set(contentRef, {
          itemId,
          authorUid: authUser.uid,
          contentHash,
          ...(safePdfDataUrl ? { pdfDataUrl: safePdfDataUrl } : {}),
          ...(safeExtractedText ? { extractedText: safeExtractedText } : {}),
          createdAt,
        });
      }

      tx.set(authorRef, { qntTokens: newBalance }, { merge: true });
      tx.set(txRef, rewardTx);

      return { newBalance, rewardTx };
    });

    return NextResponse.json(
      {
        success: true,
        serverAuthoritative: true,
        item: lightweightItem,
        newBalance: result.newBalance,
        rewardTransaction: result.rewardTx,
      },
      { status: 201, headers: rl.headers }
    );
  } catch (error: unknown) {
    if (isAdminCredentialError(error)) {
      return NextResponse.json(
        {
          error:
            'Credenziali Firebase Admin SDK non autorizzate per pubblicare su Firestore. Configura FIREBASE_SERVICE_ACCOUNT_KEY.',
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

    const msg = error instanceof Error ? error.message : 'Errore pubblicazione risorsa';
    if (msg === 'DUPLICATE_CONTENT_HASH') {
      return NextResponse.json(
        {
          error:
            'Contenuto identico già pubblicato nel Marketplace (controllo anti-duplicazione SHA-256 lato server).',
        },
        { status: 409, headers: rl.headers }
      );
    }

    return NextResponse.json({ error: msg }, { status: 500, headers: rl.headers });
  }
}
