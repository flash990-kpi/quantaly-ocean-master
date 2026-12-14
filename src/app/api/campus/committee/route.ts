import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  createCampusNotice,
  findSchoolUserByIdentifier,
  handleCampusApiError,
  isPlatformOwnerEmail,
  requireCommitteePass,
  resolveCampusContext,
  revokeAllUserCommitteeSessions,
} from '@/lib/campusAuth';
import type {
  CampusBannedMember,
  CampusCommitteeRole,
  DropPartner,
  EquipmentLogEntry,
  SchoolCampusConfig,
  SchoolTournament,
} from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-committee-me',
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
    return NextResponse.json(
      {
        miurCode: ctx.miurCode,
        schoolName: ctx.schoolName,
        isCommittee: ctx.isCommittee,
        committeeRole: ctx.committeeRole,
        isPlatformAdmin: ctx.isPlatformAdmin,
        waiverApproved: ctx.waiverApproved,
        isBannedFromCampus: ctx.isBannedFromCampus,
        banInfo: ctx.banInfo,
      },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    return handleCampusApiError(error, rl.headers);
  }
}

const addMemberSchema = z.object({
  action: z.literal('add_member'),
  identifier: z.string().trim().min(3).max(120), // userCode (QNT-...), email, or uid
  role: z.enum(['coordinator', 'treasurer', 'referee', 'logistics']),
});

const removeMemberSchema = z.object({
  action: z.literal('remove_member'),
  targetUid: z.string().trim().min(1).max(128),
});

const approveWaiverSchema = z.object({
  action: z.literal('approve_waiver'),
  identifier: z.string().trim().min(3).max(120), // userCode, email, or uid
  approved: z.boolean().default(true),
});

const logEquipmentSchema = z.object({
  action: z.literal('log_equipment'),
  studentIdentifier: z.string().trim().min(3).max(120),
  itemDescription: z.string().trim().min(2).max(160),
});

const returnEquipmentSchema = z.object({
  action: z.literal('return_equipment'),
  logId: z.string().trim().min(1).max(128),
  status: z.enum(['returned', 'damaged']).default('returned'),
});

const upsertPartnerSchema = z.object({
  action: z.literal('upsert_partner'),
  partnerId: z.string().trim().max(128).optional(),
  businessName: z.string().trim().min(2).max(120),
  category: z.enum(['punto_ristoro', 'copisteria', 'libreria']),
  offerTitle: z.string().trim().min(3).max(140),
  discountEur: z.number().min(0.5).max(50),
  requiredQnt: z.number().int().min(500).max(5000).default(500),
  address: z.string().trim().min(3).max(180),
  active: z.boolean().default(true),
});

const togglePartnerSchema = z.object({
  action: z.literal('toggle_partner'),
  partnerId: z.string().trim().min(1).max(128),
  active: z.boolean(),
});

const revokePartnerSchema = z.object({
  action: z.literal('revoke_partner'),
  partnerId: z.string().trim().min(1).max(128),
  deletePermanently: z.boolean().default(true),
});

const banStudentSchema = z.object({
  action: z.literal('ban_student'),
  identifier: z.string().trim().min(3).max(120),
  reason: z.string().trim().min(5).max(300),
});

const unbanStudentSchema = z.object({
  action: z.literal('unban_student'),
  targetUid: z.string().trim().min(1).max(128),
});

const reviewReportSchema = z.object({
  action: z.literal('review_report'),
  reportId: z.string().trim().min(1).max(128),
});

const updateScheduleSchema = z.object({
  action: z.literal('update_schedule'),
  scheduleInfo: z.string().trim().min(3).max(500),
});

const committeeActionSchema = z.discriminatedUnion('action', [
  addMemberSchema,
  removeMemberSchema,
  approveWaiverSchema,
  logEquipmentSchema,
  returnEquipmentSchema,
  upsertPartnerSchema,
  togglePartnerSchema,
  revokePartnerSchema,
  banStudentSchema,
  unbanStudentSchema,
  reviewReportSchema,
  updateScheduleSchema,
]);

export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-committee',
    maxRequests: 40,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe operazioni di regia. Riprova tra ${rl.retryAfterSeconds}s.` },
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
    const parsed = committeeActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Parametri Comitato non validi.', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    const adminDb = getAdminDb();
    const configRef = adminDb.collection('school_campus_config').doc(ctx.miurCode);
    const now = new Date().toISOString();
    const data = parsed.data;

    // -----------------------------------------------------------------------
    // ADD COMMITTEE MEMBER
    // -----------------------------------------------------------------------
    if (data.action === 'add_member') {
      const target = await findSchoolUserByIdentifier(ctx.miurCode, data.identifier);
      if (!target) {
        return NextResponse.json(
          { error: 'Utente non trovato in questo istituto (usa Codice QNT-XXXX-XXXX o email scolastica).' },
          { status: 404, headers: rl.headers }
        );
      }

      const updatedConfig = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(configRef);
        const current: SchoolCampusConfig = snap.exists
          ? (snap.data() as SchoolCampusConfig)
          : {
              miurCode: ctx.miurCode,
              schoolName: ctx.schoolName,
              committeeUids: [ctx.uid],
              committeeRoles: { [ctx.uid]: ctx.committeeRole || 'coordinator' },
              committeeMembers: [
                {
                  uid: ctx.uid,
                  displayName: ctx.displayName,
                  userCode: ctx.userCode,
                  email: ctx.email,
                  role: ctx.committeeRole || 'coordinator',
                },
              ],
              adminEmails: ctx.email ? [ctx.email] : [],
              approvedWaiverUids: [],
              scheduleInfo: 'Lun–Ven · 14:15–16:30 · Aula Polivalente & Spazio Ricreativo',
              updatedAt: now,
            };

        const committeeUids = Array.from(new Set([...(current.committeeUids || []), target.uid]));
        const committeeRoles: Record<string, CampusCommitteeRole> = {
          ...(current.committeeRoles || {}),
          [target.uid]: data.role,
        };
        const existingMembers = (current.committeeMembers || []).filter((m) => m.uid !== target.uid);
        const committeeMembers = [
          ...existingMembers,
          {
            uid: target.uid,
            displayName: target.displayName,
            userCode: target.userCode,
            email: target.email,
            role: data.role,
          },
        ];

        const nextConfig: SchoolCampusConfig = {
          ...current,
          committeeUids,
          committeeRoles,
          committeeMembers,
          updatedAt: now,
        };
        tx.set(configRef, nextConfig, { merge: true });
        return nextConfig;
      });

      return NextResponse.json({ success: true, config: updatedConfig }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // REMOVE / REVOKE COMMITTEE MEMBER (Immediately kills active Pass sessions)
    // -----------------------------------------------------------------------
    if (data.action === 'remove_member') {
      if (data.targetUid === ctx.uid) {
        return NextResponse.json(
          { error: 'Non puoi revocare te stesso dal Comitato mentre sei connesso.' },
          { status: 400, headers: rl.headers }
        );
      }

      let removedMemberInfo: { displayName: string; userCode: string; email?: string } | null = null;
      const updatedConfig = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(configRef);
        if (!snap.exists) throw new Error('CONFIG_NOT_FOUND');
        const current = snap.data() as SchoolCampusConfig;
        const found = (current.committeeMembers || []).find((m) => m.uid === data.targetUid);
        if (found) {
          removedMemberInfo = {
            displayName: found.displayName,
            userCode: found.userCode,
            email: found.email,
          };
        }
        const committeeUids = (current.committeeUids || []).filter((u) => u !== data.targetUid);
        const committeeRoles = { ...(current.committeeRoles || {}) };
        delete committeeRoles[data.targetUid];
        const committeeMembers = (current.committeeMembers || []).filter(
          (m) => m.uid !== data.targetUid
        );
        const removedEmail = found?.email?.toLowerCase();
        const adminEmails = removedEmail
          ? (current.adminEmails || []).filter((e) => e.toLowerCase() !== removedEmail)
          : current.adminEmails;

        const nextConfig: SchoolCampusConfig = {
          ...current,
          committeeUids,
          committeeRoles,
          committeeMembers,
          ...(adminEmails ? { adminEmails } : {}),
          updatedAt: now,
        };
        tx.set(configRef, nextConfig, { merge: true });
        return nextConfig;
      });

      const revokedSessions = await revokeAllUserCommitteeSessions(data.targetUid, ctx.miurCode);

      const info = removedMemberInfo as { displayName: string; userCode: string; email?: string } | null;
      await createCampusNotice({
        miurCode: ctx.miurCode,
        recipientUid: data.targetUid,
        recipientName: info?.displayName,
        recipientCode: info?.userCode,
        category: 'collaborator_revoked',
        priority: 'action_required',
        title: 'Ruolo Collaboratore revocato',
        message: `${ctx.displayName} ha revocato i tuoi permessi di Collaboratore nel Comitato Polo Studentesco. Eventuali Pass attivi sono stati disconnessi subito.`,
        actionTab: 'campus',
        senderUid: ctx.uid,
        senderName: ctx.displayName,
        senderRole: ctx.committeeRole || 'coordinator',
      }).catch(() => undefined);

      return NextResponse.json(
        { success: true, config: updatedConfig, revokedSessions },
        { headers: rl.headers }
      );
    }

    // -----------------------------------------------------------------------
    // APPROVE / REVOKE AFTERNOON INSURANCE WAIVER
    // -----------------------------------------------------------------------
    if (data.action === 'approve_waiver') {
      const target = await findSchoolUserByIdentifier(ctx.miurCode, data.identifier);
      if (!target) {
        return NextResponse.json(
          { error: 'Studente non trovato in questo istituto (verifica Codice Quantaly o email).' },
          { status: 404, headers: rl.headers }
        );
      }

      const targetUserRef = adminDb.collection('users').doc(target.uid);

      await adminDb.runTransaction(async (tx) => {
        const cfgSnap = await tx.get(configRef);
        const current: SchoolCampusConfig = cfgSnap.exists
          ? (cfgSnap.data() as SchoolCampusConfig)
          : {
              miurCode: ctx.miurCode,
              schoolName: ctx.schoolName,
              committeeUids: [ctx.uid],
              committeeRoles: { [ctx.uid]: ctx.committeeRole || 'coordinator' },
              approvedWaiverUids: [],
              scheduleInfo: 'Lun–Ven · 14:15–16:30 · Aula Polivalente & Spazio Ricreativo',
              updatedAt: now,
            };

        const waiverSet = new Set(current.approvedWaiverUids || []);
        if (data.approved) waiverSet.add(target.uid);
        else waiverSet.delete(target.uid);

        tx.set(targetUserRef, { waiverApproved: data.approved }, { merge: true });
        tx.set(
          configRef,
          { ...current, approvedWaiverUids: Array.from(waiverSet), updatedAt: now },
          { merge: true }
        );
      });

      // Best-effort sync of waiver flag on open/ongoing tournaments for immediate UI reflection
      const activeTrns = await adminDb
        .collection('school_tournaments')
        .where('miurCode', '==', ctx.miurCode)
        .limit(20)
        .get();
      const batch = adminDb.batch();
      let updates = 0;
      activeTrns.docs.forEach((docSnap) => {
        const trn = docSnap.data() as SchoolTournament;
        if (trn.participants?.some((p) => p.uid === target.uid)) {
          const nextParticipants = trn.participants.map((p) =>
            p.uid === target.uid ? { ...p, waiverApproved: data.approved } : p
          );
          batch.update(docSnap.ref, { participants: nextParticipants });
          updates++;
        }
      });
      if (updates > 0) await batch.commit();

      // Notify ONLY this specific student on their Dashboard first card + Push notification
      await createCampusNotice({
        miurCode: ctx.miurCode,
        recipientUid: target.uid,
        recipientName: target.displayName,
        recipientCode: target.userCode,
        category: data.approved ? 'waiver_approved' : 'waiver_missing',
        priority: data.approved ? 'info' : 'action_required',
        title: data.approved
          ? 'Liberatoria assicurativa approvata'
          : 'Mancata consegna modulo firmato',
        message: data.approved
          ? `La tua liberatoria pomeridiana è stata convalidata da ${ctx.displayName}. Ora sei abilitato a tutti i tornei e spazi ricreativi!`
          : `Il modulo di liberatoria assicurativa firmato risulta ancora mancante o da riconsegnare in Vicepresidenza. Consegnalo prima del prossimo torneo.`,
        actionTab: 'campus',
        senderUid: ctx.uid,
        senderName: ctx.displayName,
        senderRole: ctx.committeeRole || 'logistics',
      }).catch(() => undefined);

      return NextResponse.json(
        { success: true, target, waiverApproved: data.approved },
        { headers: rl.headers }
      );
    }

    // -----------------------------------------------------------------------
    // LOG EQUIPMENT CHECK-OUT
    // -----------------------------------------------------------------------
    if (data.action === 'log_equipment') {
      const target = await findSchoolUserByIdentifier(ctx.miurCode, data.studentIdentifier);
      if (!target) {
        return NextResponse.json(
          { error: 'Studente non trovato in questo istituto per il prestito attrezzatura.' },
          { status: 404, headers: rl.headers }
        );
      }

      const id = `eq-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const logEntry: EquipmentLogEntry = {
        id,
        miurCode: ctx.miurCode,
        studentUid: target.uid,
        studentName: target.displayName,
        studentCode: target.userCode,
        itemDescription: data.itemDescription,
        status: 'checked_out',
        checkedOutAt: now,
        operatorUid: ctx.uid,
      };

      await adminDb.collection('school_equipment_logs').doc(id).set(logEntry);
      return NextResponse.json({ success: true, logEntry }, { status: 201, headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // RETURN / MARK DAMAGED EQUIPMENT
    // -----------------------------------------------------------------------
    if (data.action === 'return_equipment') {
      const logRef = adminDb.collection('school_equipment_logs').doc(data.logId);
      const logSnap = await logRef.get();
      if (!logSnap.exists) {
        return NextResponse.json({ error: 'Prestito non trovato.' }, { status: 404, headers: rl.headers });
      }
      const existing = logSnap.data() as EquipmentLogEntry;
      if (existing.miurCode !== ctx.miurCode) {
        return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
      }
      await logRef.update({ status: data.status, returnedAt: now });
      return NextResponse.json({ success: true, status: data.status, returnedAt: now }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // UPSERT QUANTALY DROP PARTNER
    // -----------------------------------------------------------------------
    if (data.action === 'upsert_partner') {
      const id =
        data.partnerId && data.partnerId.length > 0
          ? data.partnerId
          : `prt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const partnerRef = adminDb.collection('school_drop_partners').doc(id);

      if (data.partnerId) {
        const existingSnap = await partnerRef.get();
        if (existingSnap.exists) {
          const existing = existingSnap.data() as DropPartner;
          if (existing.miurCode !== ctx.miurCode) {
            return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
          }
        }
      }

      const partner: DropPartner = {
        id,
        miurCode: ctx.miurCode,
        businessName: data.businessName,
        category: data.category,
        offerTitle: data.offerTitle,
        discountEur: Math.round(data.discountEur * 100) / 100,
        requiredQnt: data.requiredQnt,
        address: data.address,
        active: data.active,
        createdAt: now,
      };

      await partnerRef.set(partner, { merge: true });
      return NextResponse.json({ success: true, partner }, { status: 201, headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // TOGGLE DROP PARTNER ACTIVE STATUS
    // -----------------------------------------------------------------------
    if (data.action === 'toggle_partner') {
      const partnerRef = adminDb.collection('school_drop_partners').doc(data.partnerId);
      const snap = await partnerRef.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Partner non trovato.' }, { status: 404, headers: rl.headers });
      }
      const existing = snap.data() as DropPartner;
      if (existing.miurCode !== ctx.miurCode) {
        return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
      }
      await partnerRef.update({ active: data.active });
      return NextResponse.json({ success: true, active: data.active }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // REVOKE / DELETE DROP PARTNER
    // -----------------------------------------------------------------------
    if (data.action === 'revoke_partner') {
      const partnerRef = adminDb.collection('school_drop_partners').doc(data.partnerId);
      const snap = await partnerRef.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Partner non trovato.' }, { status: 404, headers: rl.headers });
      }
      const existing = snap.data() as DropPartner;
      if (existing.miurCode !== ctx.miurCode) {
        return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
      }
      if (data.deletePermanently) {
        await partnerRef.delete();
        return NextResponse.json(
          { success: true, deleted: true, partnerId: data.partnerId },
          { headers: rl.headers }
        );
      }
      await partnerRef.update({ active: false });
      return NextResponse.json(
        { success: true, deleted: false, active: false, partnerId: data.partnerId },
        { headers: rl.headers }
      );
    }

    // -----------------------------------------------------------------------
    // BAN / REVOKE ACCESS TO CAMPUS AREA (Rule Violation)
    // -----------------------------------------------------------------------
    if (data.action === 'ban_student') {
      const target = await findSchoolUserByIdentifier(ctx.miurCode, data.identifier);
      if (!target) {
        return NextResponse.json(
          { error: 'Studente non trovato in questo istituto (usa Codice QNT-XXXX-XXXX o email).' },
          { status: 404, headers: rl.headers }
        );
      }
      if (target.uid === ctx.uid) {
        return NextResponse.json(
          { error: 'Non puoi revocare l’accesso a te stesso.' },
          { status: 400, headers: rl.headers }
        );
      }
      if (isPlatformOwnerEmail(target.email)) {
        return NextResponse.json(
          { error: 'Non è possibile bannare un amministratore principale di piattaforma.' },
          { status: 403, headers: rl.headers }
        );
      }

      const banRecord: CampusBannedMember = {
        uid: target.uid,
        displayName: target.displayName,
        userCode: target.userCode,
        ...(target.email ? { email: target.email } : {}),
        reason: data.reason,
        bannedAt: now,
        bannedByUid: ctx.uid,
        bannedByName: ctx.displayName,
      };

      const updatedConfig = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(configRef);
        const current: SchoolCampusConfig = snap.exists
          ? (snap.data() as SchoolCampusConfig)
          : {
              miurCode: ctx.miurCode,
              schoolName: ctx.schoolName,
              committeeUids: [ctx.uid],
              committeeRoles: { [ctx.uid]: ctx.committeeRole || 'coordinator' },
              approvedWaiverUids: [],
              bannedUids: [],
              bannedMembers: [],
              scheduleInfo: 'Lun–Ven · 14:15–16:30 · Aula Polivalente & Spazio Ricreativo',
              updatedAt: now,
            };

        const bannedUids = Array.from(new Set([...(current.bannedUids || []), target.uid]));
        const bannedMembers = [
          ...(current.bannedMembers || []).filter((b) => b.uid !== target.uid),
          banRecord,
        ];

        const committeeUids = (current.committeeUids || []).filter((u) => u !== target.uid);
        const committeeRoles = { ...(current.committeeRoles || {}) };
        delete committeeRoles[target.uid];
        const committeeMembers = (current.committeeMembers || []).filter(
          (m) => m.uid !== target.uid
        );
        const targetLowerEmail = target.email?.toLowerCase();
        const adminEmails = targetLowerEmail
          ? (current.adminEmails || []).filter((e) => e.toLowerCase() !== targetLowerEmail)
          : current.adminEmails;

        const nextConfig: SchoolCampusConfig = {
          ...current,
          bannedUids,
          bannedMembers,
          committeeUids,
          committeeRoles,
          committeeMembers,
          ...(adminEmails ? { adminEmails } : {}),
          updatedAt: now,
        };
        tx.set(configRef, nextConfig, { merge: true });
        return nextConfig;
      });

      const revokedSessions = await revokeAllUserCommitteeSessions(target.uid, ctx.miurCode);

      await createCampusNotice({
        miurCode: ctx.miurCode,
        recipientUid: target.uid,
        recipientName: target.displayName,
        recipientCode: target.userCode,
        category: 'access_banned',
        priority: 'urgent',
        title: 'Accesso al Polo Studentesco sospeso',
        message: `Il Comitato (${ctx.displayName}) ha sospeso il tuo accesso all’area Polo Studentesco. Motivo: ${data.reason}. Rivolgiti al referente scolastico per chiarimenti o riammissione.`,
        actionTab: 'campus',
        senderUid: ctx.uid,
        senderName: ctx.displayName,
        senderRole: ctx.committeeRole || 'coordinator',
      }).catch(() => undefined);

      return NextResponse.json(
        { success: true, config: updatedConfig, banRecord, revokedSessions },
        { headers: rl.headers }
      );
    }

    // -----------------------------------------------------------------------
    // UNBAN / RESTORE ACCESS TO CAMPUS AREA (Undo Ban Decision)
    // -----------------------------------------------------------------------
    if (data.action === 'unban_student') {
      let unbannedInfo: CampusBannedMember | null = null;

      const updatedConfig = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(configRef);
        if (!snap.exists) throw new Error('CONFIG_NOT_FOUND');
        const current = snap.data() as SchoolCampusConfig;
        unbannedInfo = (current.bannedMembers || []).find((b) => b.uid === data.targetUid) || null;

        const bannedUids = (current.bannedUids || []).filter((u) => u !== data.targetUid);
        const bannedMembers = (current.bannedMembers || []).filter((b) => b.uid !== data.targetUid);

        const nextConfig: SchoolCampusConfig = {
          ...current,
          bannedUids,
          bannedMembers,
          updatedAt: now,
        };
        tx.set(configRef, nextConfig, { merge: true });
        return nextConfig;
      });

      const info = unbannedInfo as CampusBannedMember | null;
      await createCampusNotice({
        miurCode: ctx.miurCode,
        recipientUid: data.targetUid,
        recipientName: info?.displayName,
        recipientCode: info?.userCode,
        category: 'access_restored',
        priority: 'info',
        title: 'Accesso al Polo Studentesco riabilitato',
        message: `${ctx.displayName} ha revocato la sospensione: puoi nuovamente accedere ai tornei, SOS Verifica e Quantaly Drop rispettando il regolamento d’istituto.`,
        actionTab: 'campus',
        senderUid: ctx.uid,
        senderName: ctx.displayName,
        senderRole: ctx.committeeRole || 'coordinator',
      }).catch(() => undefined);

      return NextResponse.json({ success: true, config: updatedConfig }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // REVIEW ABUSE REPORT
    // -----------------------------------------------------------------------
    if (data.action === 'review_report') {
      const reportRef = adminDb.collection('abuse_reports').doc(data.reportId);
      const snap = await reportRef.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Segnalazione non trovata.' }, { status: 404, headers: rl.headers });
      }
      const report = snap.data() as { miurCode?: string };
      if (report.miurCode !== ctx.miurCode) {
        return NextResponse.json({ error: 'Accesso inter-istituto negato.' }, { status: 403, headers: rl.headers });
      }
      await reportRef.update({ status: 'reviewed' });
      return NextResponse.json({ success: true, status: 'reviewed' }, { headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // UPDATE SCHEDULE INFO
    // -----------------------------------------------------------------------
    await configRef.set(
      {
        miurCode: ctx.miurCode,
        schoolName: ctx.schoolName,
        scheduleInfo: data.scheduleInfo,
        updatedAt: now,
      },
      { merge: true }
    );
    return NextResponse.json({ success: true, scheduleInfo: data.scheduleInfo }, { headers: rl.headers });
  } catch (error: unknown) {
    return handleCampusApiError(error, rl.headers);
  }
}
