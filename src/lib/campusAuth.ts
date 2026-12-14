import crypto from 'crypto';
import { NextResponse } from 'next/server';
import {
  getAdminDb,
  getConfiguredDatabaseId,
  getConfiguredProjectId,
  isAdminCredentialError,
  isAdminFirestoreConfigured,
  isFirestoreDatabaseNotFoundError,
  normalizeMiurCode,
  verifyFirebaseIdToken,
} from '@/lib/firebaseAdmin';
import type {
  AppTabId,
  BracketMatch,
  BracketPlayerSlot,
  CampusBannedMember,
  CampusCommitteeRole,
  CampusNoticeCategory,
  CampusNoticePriority,
  SchoolCampusConfig,
  SchoolStudentNotice,
  TournamentParticipant,
} from '@/types';

const PLATFORM_OWNER_EMAILS = new Set<string>([
  'quantalyarchitect@gmail.com',
  'arunmason82@gmail.com',
]);

export function isPlatformOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return PLATFORM_OWNER_EMAILS.has(email.trim().toLowerCase());
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

export const COMMITTEE_PASS_HEADER = 'x-campus-pass';
export const PASS_CHALLENGE_TTL_MS = 2 * 60 * 1000; // 2 minutes single-use challenge
export const PASS_SESSION_TTL_MS = 25 * 60 * 1000; // 25 minutes active collaborator pass

export interface ResolvedCampusContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  userCode: string;
  className: string;
  schoolName: string;
  miurCode: string;
  userRole: string;
  waiverApproved: boolean;
  isPlatformAdmin: boolean;
  isCommittee: boolean;
  committeeRole: CampusCommitteeRole | null;
  isBannedFromCampus: boolean;
  banInfo: CampusBannedMember | null;
  campusConfig: SchoolCampusConfig | null;
}

export type CampusAuthResult =
  | { ok: true; ctx: ResolvedCampusContext }
  | { ok: false; response: NextResponse };

export interface VerifiedCommitteePassSession {
  sessionId: string;
  passCodeHint: string;
  expiresAt: string;
  entropyBits: number;
}

function getSigningSecret(): string {
  return (
    process.env.CAMPUS_PASS_SECRET?.trim() ||
    process.env.AWARDS_MATCH_SECRET?.trim() ||
    EPHEMERAL_SIGNING_SECRET
  );
}

export function hashUserAgent(request: Request): string {
  const ua = (request.headers.get('user-agent') || 'unknown').slice(0, 300);
  return crypto.createHash('sha256').update(ua).digest('hex');
}

export function hashPassToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

export function generateCSPRNGCode(prefix = 'DROP', groups = 2): string {
  const len = groups * 4;
  const bytes = crypto.randomBytes(len);
  let raw = '';
  for (let i = 0; i < len; i++) {
    raw += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  const chunks: string[] = [];
  for (let g = 0; g < groups; g++) {
    chunks.push(raw.slice(g * 4, (g + 1) * 4));
  }
  return `${prefix}-${chunks.join('-')}`;
}

export function signDropVoucher(payload: {
  voucherCode: string;
  miurCode: string;
  uid: string;
  partnerId: string;
  issuedAt: string;
  expiresAt: string;
}): string {
  const canonical = [
    payload.voucherCode,
    payload.miurCode,
    payload.uid,
    payload.partnerId,
    payload.issuedAt,
    payload.expiresAt,
  ].join('|');
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(canonical)
    .digest('hex')
    .slice(0, 32);
}

export function signCommitteePassToken(params: {
  sessionId: string;
  uid: string;
  miurCode: string;
  expiresAt: string;
  secretPart: string;
}): string {
  const canonical = [
    'quantaly-campus-pass-v1',
    params.sessionId,
    params.uid,
    params.miurCode,
    params.expiresAt,
    params.secretPart,
  ].join('|');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(canonical)
    .digest('hex')
    .slice(0, 40);
  return `${params.sessionId}.${params.secretPart}.${sig}`;
}

/**
 * Cryptographically verifies Firebase ID token, loads authoritative user & school_campus_config
 * from Cloud Firestore via Admin SDK, and computes multi-tenant + committee permissions.
 */
export async function resolveCampusContext(
  request: Request,
  rlHeaders?: Record<string, string>
): Promise<CampusAuthResult> {
  const authResult = await verifyFirebaseIdToken(request);
  if (!authResult.ok) return authResult;

  if (!isAdminFirestoreConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            'Firebase Admin SDK non configurato sul server. Imposta FIREBASE_SERVICE_ACCOUNT_KEY nelle variabili ambiente.',
          code: 'ADMIN_SDK_UNCONFIGURED',
        },
        { status: 503, headers: rlHeaders }
      ),
    };
  }

  const { user: authUser } = authResult;
  const adminDb = getAdminDb();

  const userSnap = await adminDb.collection('users').doc(authUser.uid).get();
  const userData = userSnap.exists
    ? (userSnap.data() as {
        displayName?: string;
        userCode?: string;
        className?: string;
        schoolName?: string;
        miurCode?: string;
        schoolCode?: string;
        role?: string;
        waiverApproved?: boolean;
      })
    : {};

  const miurCode = normalizeMiurCode(
    userData.miurCode || userData.schoolCode || authUser.miurCode
  );

  const [configSnap, legalAdminSnap] = await Promise.all([
    adminDb.collection('school_campus_config').doc(miurCode).get(),
    adminDb.collection('legal_config').doc('admin_auth').get().catch(() => null),
  ]);

  const campusConfig = configSnap.exists
    ? (configSnap.data() as SchoolCampusConfig)
    : null;

  const lowerEmail = authUser.email.toLowerCase();
  const authorizedLegalEmails =
    legalAdminSnap && legalAdminSnap.exists
      ? ((legalAdminSnap.data() as { authorizedEmails?: string[] })?.authorizedEmails || []).map(
          (e) => String(e).toLowerCase()
        )
      : [];

  const isPlatformAdmin =
    (authUser.emailVerified && PLATFORM_OWNER_EMAILS.has(lowerEmail)) ||
    (authUser.emailVerified && authorizedLegalEmails.includes(lowerEmail));

  const matchedBanMember =
    campusConfig?.bannedMembers?.find((b) => b.uid === authUser.uid) || null;
  const isListedBannedUid = Boolean(campusConfig?.bannedUids?.includes(authUser.uid));
  const isBannedFromCampus = !isPlatformAdmin && (isListedBannedUid || Boolean(matchedBanMember));
  const banInfo: CampusBannedMember | null = isBannedFromCampus
    ? matchedBanMember || {
        uid: authUser.uid,
        displayName: userData.displayName || authUser.name || 'Studente Quantaly',
        userCode: userData.userCode || `QNT-${authUser.uid.slice(0, 4).toUpperCase()}-0000`,
        reason: 'Sospensione dall’area Polo Studentesco per mancato rispetto del regolamento.',
        bannedAt: campusConfig?.updatedAt || new Date().toISOString(),
        bannedByUid: 'committee',
        bannedByName: 'Comitato Polo Studentesco',
      }
    : null;

  const isListedUid = Boolean(campusConfig?.committeeUids?.includes(authUser.uid));
  const isListedEmail = Boolean(
    authUser.emailVerified &&
      campusConfig?.adminEmails?.some((e) => e.toLowerCase() === lowerEmail)
  );
  const isHeadmaster = userData.role === 'headmaster';

  const isCommittee =
    !isBannedFromCampus && (isPlatformAdmin || isListedUid || isListedEmail || isHeadmaster);
  const committeeRole: CampusCommitteeRole | null = isCommittee
    ? campusConfig?.committeeRoles?.[authUser.uid] || 'coordinator'
    : null;

  const waiverApproved = Boolean(
    userData.waiverApproved || campusConfig?.approvedWaiverUids?.includes(authUser.uid)
  );

  return {
    ok: true,
    ctx: {
      uid: authUser.uid,
      email: lowerEmail,
      emailVerified: authUser.emailVerified,
      displayName: userData.displayName || authUser.name || 'Studente Quantaly',
      userCode: userData.userCode || `QNT-${authUser.uid.slice(0, 4).toUpperCase()}-0000`,
      className: userData.className || 'Istituto',
      schoolName: userData.schoolName || campusConfig?.schoolName || 'Istituto Quantaly',
      miurCode,
      userRole: userData.role || 'student',
      waiverApproved,
      isPlatformAdmin,
      isCommittee,
      committeeRole,
      isBannedFromCampus,
      banInfo,
      campusConfig,
    },
  };
}

export function requireNotCampusBanned(
  ctx: ResolvedCampusContext,
  rlHeaders?: Record<string, string>
): NextResponse | null {
  if (ctx.isBannedFromCampus) {
    return NextResponse.json(
      {
        error: `Accesso al Polo Studentesco sospeso: ${ctx.banInfo?.reason || 'violazione del regolamento d’istituto.'}`,
        code: 'CAMPUS_BANNED',
        banInfo: ctx.banInfo,
      },
      { status: 403, headers: rlHeaders }
    );
  }
  return null;
}

export function requireCommitteeAccess(
  ctx: ResolvedCampusContext,
  rlHeaders?: Record<string, string>
): NextResponse | null {
  if (ctx.isBannedFromCampus) {
    return requireNotCampusBanned(ctx, rlHeaders);
  }
  if (!ctx.isCommittee) {
    return NextResponse.json(
      {
        error:
          'Accesso negato: questa operazione è riservata ai Collaboratori autorizzati dell’istituto.',
        code: 'COMMITTEE_ONLY',
      },
      { status: 403, headers: rlHeaders }
    );
  }
  return null;
}

/**
 * Immediately invalidates ALL active Mouse-Entropy Pass sessions for a user in a school
 * (called when a collaborator is revoked or banned from the Campus area).
 */
export async function revokeAllUserCommitteeSessions(
  targetUid: string,
  miurCode: string
): Promise<number> {
  const adminDb = getAdminDb();
  const snap = await adminDb
    .collection('campus_committee_sessions')
    .where('uid', '==', targetUid)
    .limit(50)
    .get();
  if (snap.empty) return 0;

  const now = new Date().toISOString();
  const batch = adminDb.batch();
  let count = 0;
  snap.docs.forEach((docSnap) => {
    const d = docSnap.data() as { miurCode?: string; revoked?: boolean };
    if (d.miurCode === miurCode && !d.revoked) {
      batch.update(docSnap.ref, { revoked: true, revokedAt: now });
      count++;
    }
  });
  if (count > 0) {
    await batch.commit();
  }
  return count;
}

/**
 * Verifies the ephemeral mouse-entropy collaborator pass sent in the X-Campus-Pass header
 * against both HMAC signature and server-side hashed Firestore session.
 */
export async function verifyCommitteePassHeader(
  request: Request,
  ctx: ResolvedCampusContext
): Promise<
  | { valid: true; session: VerifiedCommitteePassSession }
  | { valid: false; reason: string }
> {
  if (!ctx.isCommittee) {
    return { valid: false, reason: 'Utente non autorizzato nel Comitato.' };
  }

  const rawToken = (request.headers.get(COMMITTEE_PASS_HEADER) || '').trim();
  if (!rawToken || rawToken.length > 260) {
    return { valid: false, reason: 'Pass dinamico mancante.' };
  }

  const parts = rawToken.split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'Formato pass dinamico non valido.' };
  }
  const [sessionId, secretPart, providedSig] = parts;
  if (
    !/^cps-[0-9a-zA-Z_-]{8,64}$/.test(sessionId) ||
    !/^[a-f0-9]{16,64}$/.test(secretPart) ||
    !/^[a-f0-9]{40}$/.test(providedSig)
  ) {
    return { valid: false, reason: 'Pass dinamico malformato.' };
  }

  const adminDb = getAdminDb();
  const snap = await adminDb.collection('campus_committee_sessions').doc(sessionId).get();
  if (!snap.exists) {
    return { valid: false, reason: 'Sessione pass non trovata o scaduta.' };
  }

  const doc = snap.data() as {
    uid: string;
    miurCode: string;
    tokenHash: string;
    passCodeHint?: string;
    uaHash: string;
    entropyBits?: number;
    revoked?: boolean;
    expiresAt: string;
  };

  if (doc.revoked) {
    return { valid: false, reason: 'Pass dinamico revocato.' };
  }
  if (doc.uid !== ctx.uid || doc.miurCode !== ctx.miurCode) {
    return { valid: false, reason: 'Pass non corrispondente a questo account o istituto.' };
  }
  if (new Date(doc.expiresAt).getTime() <= Date.now()) {
    return { valid: false, reason: 'Pass dinamico scaduto. Generane uno nuovo.' };
  }
  if (!safeEqualHex(doc.uaHash, hashUserAgent(request))) {
    return { valid: false, reason: 'Dispositivo/browser diverso da quello che ha generato il Pass.' };
  }

  const expectedToken = signCommitteePassToken({
    sessionId,
    uid: doc.uid,
    miurCode: doc.miurCode,
    expiresAt: doc.expiresAt,
    secretPart,
  });
  const expectedSig = expectedToken.split('.')[2];
  if (!safeEqualHex(providedSig, expectedSig)) {
    return { valid: false, reason: 'Firma crittografica del Pass non valida.' };
  }

  const computedHash = hashPassToken(rawToken);
  if (!safeEqualHex(doc.tokenHash, computedHash)) {
    return { valid: false, reason: 'Impronta del Pass non corrispondente.' };
  }

  return {
    valid: true,
    session: {
      sessionId,
      passCodeHint: doc.passCodeHint || 'PASS-••••',
      expiresAt: doc.expiresAt,
      entropyBits: typeof doc.entropyBits === 'number' ? doc.entropyBits : 256,
    },
  };
}

/**
 * Enforces BOTH authorized committee membership AND an active, unexpired mouse-entropy Pass.
 */
export async function requireCommitteePass(
  request: Request,
  ctx: ResolvedCampusContext,
  rlHeaders?: Record<string, string>
): Promise<NextResponse | null> {
  const denied = requireCommitteeAccess(ctx, rlHeaders);
  if (denied) return denied;

  const check = await verifyCommitteePassHeader(request, ctx);
  if (!check.valid) {
    return NextResponse.json(
      {
        error: `${check.reason} Sblocca la Console Collaboratori generando un Pass dal movimento del mouse.`,
        code: 'COMMITTEE_PASS_REQUIRED',
      },
      { status: 403, headers: rlHeaders }
    );
  }
  return null;
}

/**
 * Finds a student/user strictly inside the caller's MIUR school tenant by UID, QNT code, or email.
 */
export async function findSchoolUserByIdentifier(
  miurCode: string,
  identifier: string
): Promise<{
  uid: string;
  displayName: string;
  userCode: string;
  email: string;
  className?: string;
} | null> {
  const adminDb = getAdminDb();
  const trimmed = identifier.trim();
  const upper = trimmed.toUpperCase();
  const lower = trimmed.toLowerCase();

  // 1. Direct UID lookup
  const directSnap = await adminDb.collection('users').doc(trimmed).get();
  if (directSnap.exists) {
    const d = directSnap.data() as Record<string, unknown>;
    const docMiur = normalizeMiurCode(String(d.miurCode || d.schoolCode || ''));
    if (docMiur === miurCode) {
      return {
        uid: directSnap.id,
        displayName: String(d.displayName || 'Studente'),
        userCode: String(d.userCode || upper),
        email: String(d.email || '').toLowerCase(),
        className: typeof d.className === 'string' ? d.className : undefined,
      };
    }
  }

  // 2. Lookup by permanent userCode
  const byCode = await adminDb
    .collection('users')
    .where('userCode', '==', upper)
    .limit(2)
    .get();
  for (const docSnap of byCode.docs) {
    const d = docSnap.data() as Record<string, unknown>;
    const docMiur = normalizeMiurCode(String(d.miurCode || d.schoolCode || ''));
    if (docMiur === miurCode) {
      return {
        uid: docSnap.id,
        displayName: String(d.displayName || 'Studente'),
        userCode: String(d.userCode || upper),
        email: String(d.email || '').toLowerCase(),
        className: typeof d.className === 'string' ? d.className : undefined,
      };
    }
  }

  // 3. Lookup within same MIUR school by email
  const schoolUsers = await adminDb
    .collection('users')
    .where('miurCode', '==', miurCode)
    .limit(200)
    .get();
  for (const docSnap of schoolUsers.docs) {
    const d = docSnap.data() as Record<string, unknown>;
    if (String(d.email || '').toLowerCase() === lower) {
      return {
        uid: docSnap.id,
        displayName: String(d.displayName || 'Studente'),
        userCode: String(d.userCode || `QNT-${docSnap.id.slice(0, 4).toUpperCase()}`),
        email: lower,
        className: typeof d.className === 'string' ? d.className : undefined,
      };
    }
  }

  return null;
}

/**
 * Server-authoritative helper to publish a targeted personal student notice
 * (shown as FIRST CARD on ONLY that student's Dashboard + Push Notification)
 * or a school-wide tournament announcement ('ALL').
 */
export async function createCampusNotice(params: {
  miurCode: string;
  recipientUid: string; // exact student UID or 'ALL'
  recipientName?: string;
  recipientCode?: string;
  category: CampusNoticeCategory;
  priority: CampusNoticePriority;
  title: string;
  message: string;
  actionTab?: AppTabId;
  relatedId?: string;
  senderUid: string;
  senderName: string;
  senderRole?: string;
}): Promise<SchoolStudentNotice> {
  const adminDb = getAdminDb();
  const id = `ntc-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const now = new Date().toISOString();

  const notice: SchoolStudentNotice = {
    id,
    miurCode: params.miurCode,
    recipientUid: params.recipientUid,
    ...(params.recipientName ? { recipientName: params.recipientName.slice(0, 100) } : {}),
    ...(params.recipientCode ? { recipientCode: params.recipientCode.slice(0, 32) } : {}),
    category: params.category,
    priority: params.priority,
    title: params.title.trim().slice(0, 140),
    message: params.message.trim().slice(0, 600),
    actionTab: params.actionTab || 'campus',
    ...(params.relatedId ? { relatedId: params.relatedId.slice(0, 128) } : {}),
    senderUid: params.senderUid,
    senderName: params.senderName.slice(0, 100),
    ...(params.senderRole ? { senderRole: params.senderRole } : {}),
    createdAt: now,
    readAt: null,
    ...(params.recipientUid === 'ALL' ? { dismissedByUids: [] } : {}),
  };

  await adminDb.collection('school_student_notices').doc(id).set(notice);
  return notice;
}

export function handleCampusApiError(
  error: unknown,
  rlHeaders?: Record<string, string>
): NextResponse {
  if (isAdminCredentialError(error)) {
    return NextResponse.json(
      {
        error:
          'Credenziali Firebase Admin SDK non autorizzate. Configura FIREBASE_SERVICE_ACCOUNT_KEY.',
        code: 'ADMIN_SDK_UNCONFIGURED',
      },
      { status: 503, headers: rlHeaders }
    );
  }

  if (isFirestoreDatabaseNotFoundError(error)) {
    const projectId = getConfiguredProjectId();
    const databaseId = getConfiguredDatabaseId();
    return NextResponse.json(
      {
        error: `Database Cloud Firestore "${databaseId}" non trovato nel progetto ${projectId}.`,
        code: 'FIRESTORE_DB_NOT_FOUND',
      },
      { status: 503, headers: rlHeaders }
    );
  }

  const msg = error instanceof Error ? error.message : 'Errore interno del server Polo Studentesco.';
  return NextResponse.json({ error: msg }, { status: 500, headers: rlHeaders });
}

function csprngShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a balanced single-elimination bracket (size 4/8/16/32) with CSPRNG shuffling,
 * Wild-Card QNT seeding separation, and automatic BYE advancement into Round 2.
 */
export function buildSingleEliminationBracket(
  participants: TournamentParticipant[],
  maxPlayers: 8 | 16 | 32
): BracketMatch[] {
  const count = participants.length;
  let bracketSize = 4;
  if (count > 16) bracketSize = 32;
  else if (count > 8) bracketSize = 16;
  else if (count > 4) bracketSize = 8;
  bracketSize = Math.min(bracketSize, maxPlayers);

  const totalRounds = Math.log2(bracketSize);

  const seeded = csprngShuffle(participants.filter((p) => p.seeded));
  const standard = csprngShuffle(participants.filter((p) => !p.seeded));
  const ordered = [...seeded, ...standard];

  const slots: Array<BracketPlayerSlot | null> = new Array(bracketSize).fill(null);
  const firstHalfIndices: number[] = [];
  const secondHalfIndices: number[] = [];
  for (let m = 0; m < bracketSize / 2; m++) {
    firstHalfIndices.push(m * 2);
    secondHalfIndices.push(m * 2 + 1);
  }
  const slotOrder = [...firstHalfIndices, ...secondHalfIndices];

  ordered.slice(0, bracketSize).forEach((p, idx) => {
    slots[slotOrder[idx]] = {
      uid: p.uid,
      displayName: p.displayName,
      userCode: p.userCode,
    };
  });

  const matches: BracketMatch[] = [];

  for (let round = 1; round <= totalRounds; round++) {
    const matchCount = bracketSize / Math.pow(2, round);
    for (let matchIndex = 0; matchIndex < matchCount; matchIndex++) {
      const id = `r${round}-m${matchIndex}`;
      if (round === 1) {
        const pA = slots[matchIndex * 2];
        const pB = slots[matchIndex * 2 + 1];
        const byeSlot: BracketPlayerSlot = {
          uid: `BYE-${id}`,
          displayName: 'BYE (Passaggio automatico)',
          userCode: 'BYE',
          isBye: true,
        };

        if (pA && !pB) {
          matches.push({
            id,
            round,
            matchIndex,
            playerA: pA,
            playerB: byeSlot,
            scoreA: 1,
            scoreB: 0,
            winnerUid: pA.uid,
            status: 'completed',
          });
        } else if (!pA && pB) {
          matches.push({
            id,
            round,
            matchIndex,
            playerA: byeSlot,
            playerB: pB,
            scoreA: 0,
            scoreB: 1,
            winnerUid: pB.uid,
            status: 'completed',
          });
        } else if (!pA && !pB) {
          matches.push({
            id,
            round,
            matchIndex,
            playerA: null,
            playerB: null,
            scoreA: null,
            scoreB: null,
            winnerUid: null,
            status: 'completed',
          });
        } else {
          matches.push({
            id,
            round,
            matchIndex,
            playerA: pA,
            playerB: pB,
            scoreA: null,
            scoreB: null,
            winnerUid: null,
            status: 'ready',
          });
        }
      } else {
        matches.push({
          id,
          round,
          matchIndex,
          playerA: null,
          playerB: null,
          scoreA: null,
          scoreB: null,
          winnerUid: null,
          status: 'pending',
        });
      }
    }
  }

  const round1 = matches.filter((m) => m.round === 1);
  for (const m of round1) {
    if (m.status === 'completed' && m.winnerUid) {
      const winnerSlot =
        m.playerA?.uid === m.winnerUid
          ? m.playerA
          : m.playerB?.uid === m.winnerUid
            ? m.playerB
            : null;
      if (!winnerSlot) continue;
      const nextMatchIndex = Math.floor(m.matchIndex / 2);
      const nextMatch = matches.find(
        (nm) => nm.round === 2 && nm.matchIndex === nextMatchIndex
      );
      if (nextMatch) {
        if (m.matchIndex % 2 === 0) nextMatch.playerA = winnerSlot;
        else nextMatch.playerB = winnerSlot;
        if (nextMatch.playerA && nextMatch.playerB) {
          nextMatch.status = 'ready';
        }
      }
    }
  }

  return matches;
}
