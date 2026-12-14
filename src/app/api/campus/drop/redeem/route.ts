import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  createCampusNotice,
  generateCSPRNGCode,
  handleCampusApiError,
  requireCommitteePass,
  requireNotCampusBanned,
  resolveCampusContext,
  signDropVoucher,
} from '@/lib/campusAuth';
import type { DropPartner, DropVoucher } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MINIMUM_DROP_QNT = 500;
const VOUCHER_TTL_MS = 24 * 60 * 60 * 1000;

const redeemSchema = z.object({
  action: z.literal('redeem').default('redeem'),
  partnerId: z.string().trim().min(1).max(128),
});

const verifyVoucherSchema = z.object({
  action: z.literal('verify_voucher'),
  voucherCode: z.string().trim().min(6).max(32),
  checkOnly: z.boolean().default(false),
});

const dropActionSchema = z.union([verifyVoucherSchema, redeemSchema]);

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-drop-redeem',
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste Quantaly Drop. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const auth = await resolveCampusContext(req, rl.headers);
    if (!auth.ok) return auth.response;
    const { ctx } = auth;

    const rawBody = await req.json().catch(() => null);
    const parsed = dropActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parametri Quantaly Drop non validi.', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    const adminDb = getAdminDb();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // -----------------------------------------------------------------------
    // ACTION: VERIFY & REDEEM VOUCHER AT COUNTER (Committee Only)
    // -----------------------------------------------------------------------
    if (parsed.data.action === 'verify_voucher') {
      const denied = await requireCommitteePass(req, ctx, rl.headers);
      if (denied) return denied;

      const { voucherCode, checkOnly } = parsed.data;
      const normalizedCode = voucherCode.toUpperCase();
      const querySnap = await adminDb
        .collection('school_drop_vouchers')
        .where('voucherCode', '==', normalizedCode)
        .limit(1)
        .get();

      if (querySnap.empty) {
        return NextResponse.json(
          { error: 'Codice attestato non trovato. Possibile codice non valido o contraffatto.' },
          { status: 404, headers: rl.headers }
        );
      }

      const voucherDoc = querySnap.docs[0];
      const voucherRef = voucherDoc.ref;

      const verificationResult = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(voucherRef);
        if (!snap.exists) throw new Error('VOUCHER_NOT_FOUND');

        const voucher = snap.data() as DropVoucher;
        if (voucher.miurCode !== ctx.miurCode) throw new Error('CROSS_TENANT_FORBIDDEN');

        const expectedSig = signDropVoucher({
          voucherCode: voucher.voucherCode,
          miurCode: voucher.miurCode,
          uid: voucher.uid,
          partnerId: voucher.partnerId,
          issuedAt: voucher.issuedAt,
          expiresAt: voucher.expiresAt,
        });
        const signatureValid = !voucher.signatureHash || voucher.signatureHash === expectedSig;

        if (voucher.status === 'redeemed') {
          return {
            valid: false,
            reason: `Già riscattato il ${new Date(voucher.redeemedAt || voucher.issuedAt).toLocaleString('it-IT')}.`,
            voucher,
            signatureValid,
          };
        }

        const isExpired = new Date(voucher.expiresAt).getTime() < nowMs;
        if (voucher.status === 'expired' || isExpired) {
          if (voucher.status !== 'expired') {
            tx.update(voucherRef, { status: 'expired' });
          }
          return {
            valid: false,
            reason: 'Attestato scaduto (validità giornaliera 24h superata).',
            voucher: { ...voucher, status: 'expired' as const },
            signatureValid,
          };
        }

        if (checkOnly) {
          return {
            valid: true,
            reason: 'Attestato autentico e pronto per la convalida.',
            voucher,
            signatureValid,
          };
        }

        const updated: DropVoucher = {
          ...voucher,
          status: 'redeemed',
          redeemedAt: nowIso,
          redeemedByUid: ctx.uid,
        };
        tx.update(voucherRef, {
          status: 'redeemed',
          redeemedAt: nowIso,
          redeemedByUid: ctx.uid,
        });

        return {
          valid: true,
          reason: 'Attestato convalidato e marcato come utilizzato (anti-riutilizzo attivo).',
          voucher: updated,
          signatureValid,
        };
      });

      if (!checkOnly && verificationResult.valid) {
        const v = verificationResult.voucher;
        await createCampusNotice({
          miurCode: ctx.miurCode,
          recipientUid: v.uid,
          recipientName: v.displayName,
          recipientCode: v.userCode,
          category: 'voucher_redeemed',
          priority: 'info',
          title: `Attestato riscattato (${v.voucherCode})`,
          message: `Il tuo attestato Quantaly Drop presso ${v.partnerName} (-€ ${(v.discountEur ?? 0).toFixed(2)}) è stato convalidato con successo da ${ctx.displayName}.`,
          actionTab: 'campus',
          relatedId: v.id,
          senderUid: ctx.uid,
          senderName: ctx.displayName,
          senderRole: ctx.committeeRole || 'logistics',
        }).catch(() => undefined);
      }

      return NextResponse.json({ success: true, ...verificationResult }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION: REDEEM 500+ QNT FOR ANTI-FRAUD DIGITAL VOUCHER (Any Student)
    // -----------------------------------------------------------------------
    const banDenied = requireNotCampusBanned(ctx, rl.headers);
    if (banDenied) return banDenied;

    const { partnerId } = parsed.data;
    const partnerRef = adminDb.collection('school_drop_partners').doc(partnerId);
    const userRef = adminDb.collection('users').doc(ctx.uid);
    const voucherId = `vch-${nowMs}-${crypto.randomBytes(3).toString('hex')}`;
    const voucherRef = adminDb.collection('school_drop_vouchers').doc(voucherId);
    const txId = `tx-drop-${nowMs}-${crypto.randomBytes(3).toString('hex')}`;
    const userTxRef = userRef.collection('transactions').doc(txId);
    const expiresAt = new Date(nowMs + VOUCHER_TTL_MS).toISOString();

    const redeemResult = await adminDb.runTransaction(async (tx) => {
      const [partnerSnap, userSnap] = await Promise.all([tx.get(partnerRef), tx.get(userRef)]);
      if (!partnerSnap.exists) throw new Error('PARTNER_NOT_FOUND');

      const partner = partnerSnap.data() as DropPartner;
      if (partner.miurCode !== ctx.miurCode) throw new Error('CROSS_TENANT_FORBIDDEN');
      if (!partner.active) throw new Error('PARTNER_INACTIVE');

      const requiredQnt = Math.max(MINIMUM_DROP_QNT, Math.round(partner.requiredQnt || MINIMUM_DROP_QNT));
      const userData = userSnap.exists ? (userSnap.data() as { qntTokens?: number }) : {};
      const liveBalance =
        typeof userData.qntTokens === 'number' && Number.isFinite(userData.qntTokens)
          ? userData.qntTokens
          : 0;

      if (liveBalance < requiredQnt) {
        throw new Error(`INSUFFICIENT_QNT:${liveBalance}:${requiredQnt}`);
      }

      const newBalance = liveBalance - requiredQnt;
      const voucherCode = generateCSPRNGCode('DROP');
      const signatureHash = signDropVoucher({
        voucherCode,
        miurCode: ctx.miurCode,
        uid: ctx.uid,
        partnerId: partner.id,
        issuedAt: nowIso,
        expiresAt,
      });

      const voucher: DropVoucher = {
        id: voucherId,
        voucherCode,
        miurCode: ctx.miurCode,
        uid: ctx.uid,
        displayName: ctx.displayName,
        userCode: ctx.userCode,
        partnerId: partner.id,
        partnerName: partner.businessName,
        offerTitle: partner.offerTitle,
        discountEur: partner.discountEur,
        qntSpent: requiredQnt,
        signatureHash,
        status: 'active',
        issuedAt: nowIso,
        expiresAt,
      };

      const transactionRecord = {
        id: txId,
        type: 'debit' as const,
        amount: requiredQnt,
        reason: `Quantaly Drop: ${partner.businessName} (-€${partner.discountEur.toFixed(2)})`,
        balanceAfter: newBalance,
        itemId: voucherId,
        counterparty: partner.businessName,
        timestamp: nowIso,
        serverAuthoritative: true,
      };

      tx.set(userRef, { qntTokens: newBalance }, { merge: true });
      tx.set(userTxRef, transactionRecord);
      tx.set(voucherRef, voucher);

      return { voucher, newBalance, transaction: transactionRecord };
    });

    return NextResponse.json({ success: true, ...redeemResult }, { status: 201, headers: rl.headers });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'PARTNER_NOT_FOUND' || msg === 'VOUCHER_NOT_FOUND') {
      return NextResponse.json({ error: 'Partner o attestato non trovato.' }, { status: 404, headers: rl.headers });
    }
    if (msg === 'PARTNER_INACTIVE') {
      return NextResponse.json({ error: 'Questa convenzione non è al momento attiva.' }, { status: 400, headers: rl.headers });
    }
    if (msg === 'CROSS_TENANT_FORBIDDEN') {
      return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
    }
    if (msg.startsWith('INSUFFICIENT_QNT:')) {
      const [, live, required] = msg.split(':');
      return NextResponse.json(
        { error: `Saldo insufficiente: hai ${live} $QNT, servono almeno ${required} $QNT.` },
        { status: 400, headers: rl.headers }
      );
    }
    return handleCampusApiError(error, rl.headers);
  }
}
