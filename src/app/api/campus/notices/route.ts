import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  createCampusNotice,
  findSchoolUserByIdentifier,
  handleCampusApiError,
  requireCommitteePass,
  resolveCampusContext,
} from '@/lib/campusAuth';
import type { SchoolStudentNotice } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_SCHOOL_WIDE_AGE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days for broadcast tournament announcements

const sendNoticeSchema = z.object({
  action: z.literal('send_notice'),
  recipientIdentifier: z.string().trim().min(2).max(120), // student QNT code, email, UID, or 'ALL'
  category: z.enum([
    'tournament_published',
    'tournament_revoked',
    'fee_accepted',
    'fee_revoked',
    'voucher_redeemed',
    'waiver_approved',
    'waiver_missing',
    'collaborator_revoked',
    'access_banned',
    'access_restored',
    'committee_message',
  ]),
  priority: z.enum(['info', 'action_required', 'urgent']).default('action_required'),
  title: z.string().trim().min(3).max(140),
  message: z.string().trim().min(5).max(600),
  actionTab: z.enum(['dashboard', 'campus', 'chat', 'calendar', 'profile']).default('campus'),
  relatedId: z.string().trim().max(128).optional(),
});

const acknowledgeNoticeSchema = z.object({
  action: z.literal('acknowledge'),
  noticeId: z.string().trim().min(3).max(128),
});

const revokeNoticeSchema = z.object({
  action: z.literal('revoke_notice'),
  noticeId: z.string().trim().min(3).max(128),
});

const noticeActionSchema = z.discriminatedUnion('action', [
  sendNoticeSchema,
  acknowledgeNoticeSchema,
  revokeNoticeSchema,
]);

const PRIORITY_WEIGHT: Record<string, number> = {
  urgent: 3,
  action_required: 2,
  info: 1,
};

/**
 * GET /api/campus/notices
 * Strictly returns ONLY active notices directed to THIS specific student (recipientUid === ctx.uid)
 * plus non-dismissed recent school-wide tournament notices (recipientUid === 'ALL') in ctx.miurCode.
 */
export async function GET(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-notices-get',
    maxRequests: 90,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste avvisi. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const auth = await resolveCampusContext(req, rl.headers);
    if (!auth.ok) return auth.response;
    const { ctx } = auth;
    const adminDb = getAdminDb();

    const [personalSnap, broadcastSnap] = await Promise.all([
      adminDb
        .collection('school_student_notices')
        .where('miurCode', '==', ctx.miurCode)
        .where('recipientUid', '==', ctx.uid)
        .limit(30)
        .get(),
      adminDb
        .collection('school_student_notices')
        .where('miurCode', '==', ctx.miurCode)
        .where('recipientUid', '==', 'ALL')
        .limit(15)
        .get(),
    ]);

    const nowMs = Date.now();

    const personalNotices = personalSnap.docs
      .map((d) => ({ ...(d.data() as SchoolStudentNotice), id: d.id }))
      .filter((n) => !n.readAt);

    const broadcastNotices = broadcastSnap.docs
      .map((d) => ({ ...(d.data() as SchoolStudentNotice), id: d.id }))
      .filter((n) => {
        const ageMs = nowMs - new Date(n.createdAt).getTime();
        if (Number.isFinite(ageMs) && ageMs > MAX_SCHOOL_WIDE_AGE_MS) return false;
        const dismissed = Array.isArray(n.dismissedByUids) ? n.dismissedByUids : [];
        return !dismissed.includes(ctx.uid);
      });

    // Personal notices ALWAYS appear before school-wide notices, then by urgency & recency
    const notices = [...personalNotices, ...broadcastNotices].sort((a, b) => {
      const aPersonal = a.recipientUid !== 'ALL' ? 1 : 0;
      const bPersonal = b.recipientUid !== 'ALL' ? 1 : 0;
      if (aPersonal !== bPersonal) return bPersonal - aPersonal;

      const pDiff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      if (pDiff !== 0) return pDiff;

      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    return NextResponse.json({ notices }, { headers: rl.headers });
  } catch (error: unknown) {
    return handleCampusApiError(error, rl.headers);
  }
}

/**
 * POST /api/campus/notices
 * - action: 'send_notice' -> Collaborator-only (requires verified Mouse-Entropy Pass!)
 * - action: 'acknowledge' -> Student acknowledges/dismisses their own personal or school notice
 */
export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-notices-post',
    maxRequests: 40,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe operazioni sugli avvisi. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const auth = await resolveCampusContext(req, rl.headers);
    if (!auth.ok) return auth.response;
    const { ctx } = auth;

    const rawBody = await req.json().catch(() => null);
    const parsed = noticeActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parametri comunicazione non validi.', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    const adminDb = getAdminDb();
    const now = new Date().toISOString();
    const data = parsed.data;

    // -----------------------------------------------------------------------
    // ACTION 1: STUDENT ACKNOWLEDGES / ARCHIVES OWN NOTICE
    // -----------------------------------------------------------------------
    if (data.action === 'acknowledge') {
      const noticeRef = adminDb.collection('school_student_notices').doc(data.noticeId);
      const snap = await noticeRef.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Avviso non trovato.' }, { status: 404, headers: rl.headers });
      }
      const notice = snap.data() as SchoolStudentNotice;
      if (notice.miurCode !== ctx.miurCode) {
        return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
      }

      if (notice.recipientUid === 'ALL') {
        const dismissed = Array.isArray(notice.dismissedByUids) ? notice.dismissedByUids : [];
        if (!dismissed.includes(ctx.uid)) {
          await noticeRef.update({
            dismissedByUids: [...dismissed.slice(-499), ctx.uid],
          });
        }
        return NextResponse.json({ success: true }, { headers: rl.headers });
      }

      if (notice.recipientUid !== ctx.uid) {
        return NextResponse.json(
          { error: 'Non puoi archiviare un avviso destinato a un altro studente.' },
          { status: 403, headers: rl.headers }
        );
      }

      await noticeRef.update({ readAt: now });
      return NextResponse.json({ success: true, readAt: now }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION 2: COLLABORATOR REVOKES / DELETES A SENT NOTICE (REQUIRES PASS!)
    // -----------------------------------------------------------------------
    if (data.action === 'revoke_notice') {
      const passDenied = await requireCommitteePass(req, ctx, rl.headers);
      if (passDenied) return passDenied;

      const noticeRef = adminDb.collection('school_student_notices').doc(data.noticeId);
      const snap = await noticeRef.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Avviso non trovato.' }, { status: 404, headers: rl.headers });
      }
      const notice = snap.data() as SchoolStudentNotice;
      if (notice.miurCode !== ctx.miurCode) {
        return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
      }
      await noticeRef.delete();
      return NextResponse.json({ success: true, deletedId: data.noticeId }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // ACTION 3: COLLABORATOR SENDS DIRECT TARGETED NOTICE (REQUIRES MOUSE PASS!)
    // -----------------------------------------------------------------------
    const passDenied = await requireCommitteePass(req, ctx, rl.headers);
    if (passDenied) return passDenied;

    const isSchoolWide = data.recipientIdentifier.toUpperCase() === 'ALL';
    let recipientUid = 'ALL';
    let recipientName = `Tutti gli studenti (${ctx.miurCode})`;
    let recipientCode = ctx.miurCode;

    if (!isSchoolWide) {
      const target = await findSchoolUserByIdentifier(ctx.miurCode, data.recipientIdentifier);
      if (!target) {
        return NextResponse.json(
          {
            error:
              'Studente non trovato in questo istituto. Inserisci il Codice Quantaly (QNT-XXXX-XXXX) o la sua email scolastica.',
          },
          { status: 404, headers: rl.headers }
        );
      }
      recipientUid = target.uid;
      recipientName = target.displayName;
      recipientCode = target.userCode;
    }

    const notice = await createCampusNotice({
      miurCode: ctx.miurCode,
      recipientUid,
      recipientName,
      recipientCode,
      category: data.category,
      priority: data.priority,
      title: data.title,
      message: data.message,
      actionTab: data.actionTab,
      relatedId: data.relatedId,
      senderUid: ctx.uid,
      senderName: ctx.displayName,
      senderRole: ctx.committeeRole || 'coordinator',
    });

    return NextResponse.json({ success: true, notice }, { status: 201, headers: rl.headers });
  } catch (error: unknown) {
    return handleCampusApiError(error, rl.headers);
  }
}
