import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  handleCampusApiError,
  requireCommitteePass,
  resolveCampusContext,
} from '@/lib/campusAuth';
import type { TreasuryLedgerEntry } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const treasuryEntrySchema = z.object({
  type: z.enum(['income', 'expense']),
  category: z.enum(['quota_torneo', 'premio', 'attrezzatura_inventario', 'altro']),
  amountEur: z.number().positive().max(50_000),
  description: z.string().trim().min(3).max(240),
  receiptRef: z.string().trim().min(2).max(120),
  tournamentId: z.string().trim().max(64).optional(),
});

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-treasury',
    maxRequests: 25,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe registrazioni di cassa. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const auth = await resolveCampusContext(req, rl.headers);
    if (!auth.ok) return auth.response;
    const { ctx } = auth;

    const denied = await requireCommitteePass(req, ctx, rl.headers);
    if (denied) return denied;

    const rawBody = await req.json().catch(() => null);
    const parsed = treasuryEntrySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Movimento di cassa non valido.', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    const { type, category, amountEur, description, receiptRef, tournamentId } = parsed.data;
    const adminDb = getAdminDb();
    const id = `tr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();

    const entry: TreasuryLedgerEntry = {
      id,
      miurCode: ctx.miurCode,
      type,
      category,
      amountEur: Math.round(amountEur * 100) / 100,
      description,
      receiptRef,
      ...(tournamentId ? { tournamentId } : {}),
      recordedByUid: ctx.uid,
      recordedByName: ctx.displayName,
      createdAt: now,
    };

    await adminDb.collection('school_treasury_ledger').doc(id).set(entry);

    return NextResponse.json({ success: true, entry }, { status: 201, headers: rl.headers });
  } catch (error: unknown) {
    return handleCampusApiError(error, rl.headers);
  }
}
