import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  handleCampusApiError,
  requireNotCampusBanned,
  resolveCampusContext,
  verifyCommitteePassHeader,
} from '@/lib/campusAuth';
import type {
  AbuseReport,
  DropPartner,
  DropVoucher,
  EquipmentLogEntry,
  PeerTutoringSession,
  SchoolStudentNotice,
  SchoolStudentSummary,
  SchoolTournament,
  TreasuryLedgerEntry,
} from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createTutoringSchema = z.object({
  action: z.literal('create_tutoring'),
  subject: z.string().trim().min(2).max(80),
  availabilitySlot: z.string().trim().min(3).max(120),
  mode: z.enum(['in_person_hub', 'google_meet']),
  meetUrl: z.string().trim().max(300).optional(),
  tutorLevel: z.number().int().min(1).max(100).optional(),
  verifiedStemScore: z.number().int().min(0).max(100000).optional(),
  conductAccepted: z.literal(true),
});

const bookTutoringSchema = z.object({
  action: z.literal('book_tutoring'),
  sessionId: z.string().trim().min(1).max(128),
  conductAccepted: z.literal(true),
});

const completeTutoringSchema = z.object({
  action: z.literal('complete_tutoring'),
  sessionId: z.string().trim().min(1).max(128),
});

const deleteTutoringSchema = z.object({
  action: z.literal('delete_tutoring'),
  sessionId: z.string().trim().min(1).max(128),
});

const submitReportSchema = z.object({
  action: z.literal('submit_report'),
  reportedUid: z.string().trim().min(1).max(128),
  context: z.enum(['peer_tutoring', 'tournament', 'chat']),
  targetId: z.string().trim().max(128).optional(),
  reason: z.string().trim().min(5).max(600),
});

const stateMutationSchema = z.discriminatedUnion('action', [
  createTutoringSchema,
  bookTutoringSchema,
  completeTutoringSchema,
  deleteTutoringSchema,
  submitReportSchema,
]);

/**
 * GET /api/campus/state
 * Returns the MIUR-isolated Polo Studentesco snapshot for the verified caller.
 * Sensitive collaborator operational arrays (equipmentLogs, abuseReports, sentNotices, schoolRoster)
 * are returned ONLY when BOTH ctx.isCommittee AND an active X-Campus-Pass session are verified.
 */
export async function GET(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-state-get',
    maxRequests: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const auth = await resolveCampusContext(req, rl.headers);
    if (!auth.ok) return auth.response;
    const { ctx } = auth;
    const adminDb = getAdminDb();

    if (ctx.isBannedFromCampus) {
      return NextResponse.json(
        {
          accessStatus: {
            miurCode: ctx.miurCode,
            schoolName: ctx.schoolName,
            isCommittee: false,
            committeeRole: null,
            isPlatformAdmin: false,
            waiverApproved: ctx.waiverApproved,
            passActive: false,
            passSession: null,
            isBannedFromCampus: true,
            banInfo: ctx.banInfo,
          },
          campusConfig: null,
          tournaments: [],
          ledger: [],
          tutoringSessions: [],
          partners: [],
          myVouchers: [],
          equipmentLogs: [],
          abuseReports: [],
          sentNotices: [],
          schoolRoster: [],
        },
        { headers: rl.headers }
      );
    }

    const passCheck = ctx.isCommittee
      ? await verifyCommitteePassHeader(req, ctx)
      : ({ valid: false, reason: 'not_committee' } as const);
    const hasUnlockedPass = ctx.isCommittee && passCheck.valid;

    const [
      tournamentsSnap,
      ledgerSnap,
      tutoringSnap,
      partnersSnap,
      myVouchersSnap,
      equipmentSnap,
      reportsSnap,
      sentNoticesSnap,
      schoolUsersSnap,
    ] = await Promise.all([
      adminDb
        .collection('school_tournaments')
        .where('miurCode', '==', ctx.miurCode)
        .limit(40)
        .get(),
      adminDb
        .collection('school_treasury_ledger')
        .where('miurCode', '==', ctx.miurCode)
        .limit(120)
        .get(),
      adminDb
        .collection('school_peer_tutoring')
        .where('miurCode', '==', ctx.miurCode)
        .limit(80)
        .get(),
      adminDb
        .collection('school_drop_partners')
        .where('miurCode', '==', ctx.miurCode)
        .limit(50)
        .get(),
      adminDb
        .collection('school_drop_vouchers')
        .where('uid', '==', ctx.uid)
        .limit(30)
        .get(),
      hasUnlockedPass
        ? adminDb
            .collection('school_equipment_logs')
            .where('miurCode', '==', ctx.miurCode)
            .limit(80)
            .get()
        : Promise.resolve(null),
      hasUnlockedPass
        ? adminDb
            .collection('abuse_reports')
            .where('miurCode', '==', ctx.miurCode)
            .limit(60)
            .get()
        : Promise.resolve(null),
      hasUnlockedPass
        ? adminDb
            .collection('school_student_notices')
            .where('miurCode', '==', ctx.miurCode)
            .limit(50)
            .get()
        : Promise.resolve(null),
      hasUnlockedPass
        ? adminDb
            .collection('users')
            .where('miurCode', '==', ctx.miurCode)
            .limit(150)
            .get()
        : Promise.resolve(null),
    ]);

    const tournaments = tournamentsSnap.docs
      .map((d) => ({ ...(d.data() as SchoolTournament), id: d.id }))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const ledger = ledgerSnap.docs
      .map((d) => ({ ...(d.data() as TreasuryLedgerEntry), id: d.id }))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const tutoringSessions = tutoringSnap.docs
      .map((d) => ({ ...(d.data() as PeerTutoringSession), id: d.id }))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const partners = partnersSnap.docs
      .map((d) => ({ ...(d.data() as DropPartner), id: d.id }))
      .sort((a, b) => a.businessName.localeCompare(b.businessName));

    const myVouchers = myVouchersSnap.docs
      .map((d) => ({ ...(d.data() as DropVoucher), id: d.id }))
      .filter((v) => v.miurCode === ctx.miurCode)
      .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));

    const equipmentLogs = equipmentSnap
      ? equipmentSnap.docs
          .map((d) => ({ ...(d.data() as EquipmentLogEntry), id: d.id }))
          .sort((a, b) => (b.checkedOutAt || '').localeCompare(a.checkedOutAt || ''))
      : [];

    const abuseReports = reportsSnap
      ? reportsSnap.docs
          .map((d) => ({ ...(d.data() as AbuseReport), id: d.id }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      : [];

    const sentNotices = sentNoticesSnap
      ? sentNoticesSnap.docs
          .map((d) => ({ ...(d.data() as SchoolStudentNotice), id: d.id }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          .slice(0, 30)
      : [];

    const approvedSet = new Set(ctx.campusConfig?.approvedWaiverUids || []);
    const bannedSet = new Set(ctx.campusConfig?.bannedUids || []);
    const schoolRoster: SchoolStudentSummary[] = schoolUsersSnap
      ? schoolUsersSnap.docs
          .map((d) => {
            const u = d.data() as {
              displayName?: string;
              userCode?: string;
              className?: string;
              waiverApproved?: boolean;
            };
            return {
              uid: d.id,
              displayName: u.displayName || 'Studente',
              userCode: u.userCode || `QNT-${d.id.slice(0, 4).toUpperCase()}`,
              className: u.className,
              waiverApproved: Boolean(u.waiverApproved || approvedSet.has(d.id)),
              isBanned: bannedSet.has(d.id),
            };
          })
          .sort((a, b) => a.displayName.localeCompare(b.displayName))
      : [];

    const safeCampusConfig =
      ctx.campusConfig && !hasUnlockedPass
        ? {
            miurCode: ctx.campusConfig.miurCode,
            schoolName: ctx.campusConfig.schoolName,
            committeeUids: [],
            committeeRoles: {},
            approvedWaiverUids: ctx.waiverApproved ? [ctx.uid] : [],
            scheduleInfo: ctx.campusConfig.scheduleInfo,
            updatedAt: ctx.campusConfig.updatedAt,
          }
        : ctx.campusConfig;

    return NextResponse.json(
      {
        accessStatus: {
          miurCode: ctx.miurCode,
          schoolName: ctx.schoolName,
          isCommittee: ctx.isCommittee,
          committeeRole: ctx.committeeRole,
          isPlatformAdmin: ctx.isPlatformAdmin,
          waiverApproved: ctx.waiverApproved,
          passActive: hasUnlockedPass,
          passSession: passCheck.valid ? passCheck.session : null,
          isBannedFromCampus: false,
          banInfo: null,
        },
        campusConfig: safeCampusConfig,
        tournaments,
        ledger,
        tutoringSessions,
        partners,
        myVouchers,
        equipmentLogs,
        abuseReports,
        sentNotices,
        schoolRoster,
      },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    return handleCampusApiError(error, rl.headers);
  }
}

/**
 * POST /api/campus/state
 * Server-authoritative SOS Verifica (peer tutoring) and Abuse Report submission
 * strictly scoped to the verified caller's MIUR school tenant.
 */
export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-state-post',
    maxRequests: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const auth = await resolveCampusContext(req, rl.headers);
    if (!auth.ok) return auth.response;
    const { ctx } = auth;

    const banDenied = requireNotCampusBanned(ctx, rl.headers);
    if (banDenied) return banDenied;

    const rawBody = await req.json().catch(() => null);
    const parsed = stateMutationSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parametri non validi.', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    const adminDb = getAdminDb();
    const now = new Date().toISOString();
    const data = parsed.data;

    if (data.action === 'create_tutoring') {
      const cleanMeetUrl = (data.meetUrl || '').trim();
      if (
        data.mode === 'google_meet' &&
        cleanMeetUrl &&
        !/^https:\/\/meet\.google\.com\/[a-zA-Z0-9\-_/?=&]+$/.test(cleanMeetUrl)
      ) {
        return NextResponse.json(
          { error: 'Inserisci un link Google Meet valido (https://meet.google.com/...).' },
          { status: 400, headers: rl.headers }
        );
      }

      const id = `tut-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const session: PeerTutoringSession = {
        id,
        miurCode: ctx.miurCode,
        tutorUid: ctx.uid,
        tutorName: ctx.displayName,
        tutorCode: ctx.userCode,
        ...(typeof data.tutorLevel === 'number' ? { tutorLevel: data.tutorLevel } : {}),
        ...(typeof data.verifiedStemScore === 'number'
          ? { verifiedStemScore: data.verifiedStemScore }
          : {}),
        subject: data.subject,
        availabilitySlot: data.availabilitySlot,
        mode: data.mode,
        ...(cleanMeetUrl ? { meetUrl: cleanMeetUrl } : {}),
        status: 'open',
        conductAccepted: true,
        createdAt: now,
      };
      await adminDb.collection('school_peer_tutoring').doc(id).set(session);
      return NextResponse.json({ success: true, session }, { status: 201, headers: rl.headers });
    }

    if (data.action === 'book_tutoring') {
      const ref = adminDb.collection('school_peer_tutoring').doc(data.sessionId);
      await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new Error('SESSION_NOT_FOUND');
        const session = snap.data() as PeerTutoringSession;
        if (session.miurCode !== ctx.miurCode) throw new Error('CROSS_TENANT_FORBIDDEN');
        if (session.tutorUid === ctx.uid) throw new Error('SELF_BOOK_FORBIDDEN');
        if (session.status !== 'open') throw new Error('SESSION_NOT_OPEN');
        tx.update(ref, {
          status: 'booked',
          bookedByUid: ctx.uid,
          bookedByName: ctx.displayName,
        });
      });
      return NextResponse.json({ success: true }, { headers: rl.headers });
    }

    if (data.action === 'complete_tutoring') {
      const ref = adminDb.collection('school_peer_tutoring').doc(data.sessionId);
      const snap = await ref.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Sessione non trovata.' }, { status: 404, headers: rl.headers });
      }
      const session = snap.data() as PeerTutoringSession;
      if (session.miurCode !== ctx.miurCode) {
        return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
      }
      if (session.tutorUid !== ctx.uid && !ctx.isCommittee) {
        return NextResponse.json({ error: 'Solo il tutor o il Comitato può chiudere la sessione.' }, { status: 403, headers: rl.headers });
      }
      await ref.update({ status: 'completed' });
      return NextResponse.json({ success: true }, { headers: rl.headers });
    }

    if (data.action === 'delete_tutoring') {
      const ref = adminDb.collection('school_peer_tutoring').doc(data.sessionId);
      const snap = await ref.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Sessione non trovata.' }, { status: 404, headers: rl.headers });
      }
      const session = snap.data() as PeerTutoringSession;
      if (session.miurCode !== ctx.miurCode) {
        return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
      }
      if (session.tutorUid !== ctx.uid && !ctx.isCommittee) {
        return NextResponse.json({ error: 'Non autorizzato a eliminare questa sessione.' }, { status: 403, headers: rl.headers });
      }
      await ref.delete();
      return NextResponse.json({ success: true }, { headers: rl.headers });
    }

    // submit_report
    const id = `rep-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const report: AbuseReport = {
      id,
      miurCode: ctx.miurCode,
      reporterUid: ctx.uid,
      reportedUid: data.reportedUid,
      context: data.context,
      ...(data.targetId ? { targetId: data.targetId } : {}),
      reason: data.reason,
      createdAt: now,
      status: 'open',
    };
    await adminDb.collection('abuse_reports').doc(id).set(report);
    return NextResponse.json({ success: true, report }, { status: 201, headers: rl.headers });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'SESSION_NOT_FOUND') {
      return NextResponse.json({ error: 'Sessione SOS Verifica non trovata.' }, { status: 404, headers: rl.headers });
    }
    if (msg === 'CROSS_TENANT_FORBIDDEN') {
      return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
    }
    if (msg === 'SELF_BOOK_FORBIDDEN') {
      return NextResponse.json({ error: 'Non puoi prenotare una sessione creata da te.' }, { status: 400, headers: rl.headers });
    }
    if (msg === 'SESSION_NOT_OPEN') {
      return NextResponse.json({ error: 'Questa sessione è già stata prenotata o conclusa.' }, { status: 409, headers: rl.headers });
    }
    return handleCampusApiError(error, rl.headers);
  }
}
