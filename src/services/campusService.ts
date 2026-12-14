import { getFirebaseAuthHeaders } from '@/lib/firebase';
import type {
  AbuseReport,
  AppTabId,
  CampusBannedMember,
  CampusCommitteeRole,
  CampusDiscipline,
  CampusNoticeCategory,
  CampusNoticePriority,
  CampusPassSessionInfo,
  DropPartner,
  DropPartnerCategory,
  DropVoucher,
  EquipmentLogEntry,
  PeerTutoringSession,
  SchoolCampusConfig,
  SchoolStudentNotice,
  SchoolStudentSummary,
  SchoolTournament,
  TokenTransaction,
  TreasuryEntryCategory,
  TreasuryLedgerEntry,
} from '@/types';

export interface CampusAccessStatus {
  miurCode: string;
  schoolName: string;
  isCommittee: boolean;
  committeeRole: CampusCommitteeRole | null;
  isPlatformAdmin: boolean;
  waiverApproved: boolean;
  isBannedFromCampus?: boolean;
  banInfo?: CampusBannedMember | null;
  passActive?: boolean;
  passSession?: {
    sessionId: string;
    passCodeHint: string;
    expiresAt: string;
    entropyBits: number;
  } | null;
}

export interface CampusStateSnapshot {
  accessStatus: CampusAccessStatus;
  campusConfig: SchoolCampusConfig | null;
  tournaments: SchoolTournament[];
  ledger: TreasuryLedgerEntry[];
  tutoringSessions: PeerTutoringSession[];
  partners: DropPartner[];
  myVouchers: DropVoucher[];
  equipmentLogs: EquipmentLogEntry[];
  abuseReports: AbuseReport[];
  sentNotices: SchoolStudentNotice[];
  schoolRoster: SchoolStudentSummary[];
}

export const CAMPUS_NOTICES_UPDATED_EVENT = 'quantaly:campus-notices-updated';

// Security-by-design: Ephemeral Mouse-Entropy Pass lives strictly in JS memory (NEVER localStorage/sessionStorage)
let inMemoryPassToken: string | null = null;
let inMemoryPassInfo: CampusPassSessionInfo | null = null;

function notifyNoticesUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CAMPUS_NOTICES_UPDATED_EVENT));
  }
}

async function buildCampusHeaders(): Promise<Record<string, string>> {
  const headers = await getFirebaseAuthHeaders();
  if (inMemoryPassToken) {
    headers['X-Campus-Pass'] = inMemoryPassToken;
  }
  return headers;
}

async function campusApiPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const headers = await buildCampusHeaders();
  const res = await fetch(path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!res.ok) {
    if (data.code === 'COMMITTEE_PASS_REQUIRED') {
      inMemoryPassToken = null;
      inMemoryPassInfo = null;
    }
    throw new Error(data.error || `Errore server (${res.status})`);
  }
  return data;
}

export const campusService = {
  // -------------------------------------------------------------------------
  // EPHEMERAL MOUSE-ENTROPY PASS (IN-MEMORY ONLY)
  // -------------------------------------------------------------------------
  getActivePassSession(): CampusPassSessionInfo | null {
    if (!inMemoryPassToken || !inMemoryPassInfo) return null;
    if (new Date(inMemoryPassInfo.expiresAt).getTime() <= Date.now()) {
      inMemoryPassToken = null;
      inMemoryPassInfo = null;
      return null;
    }
    return inMemoryPassInfo;
  },

  clearActivePassSession(): void {
    inMemoryPassToken = null;
    inMemoryPassInfo = null;
  },

  async initPassChallenge(): Promise<{
    challengeId: string;
    serverNonce: string;
    expiresAt: string;
  }> {
    return campusApiPost('/api/campus/pass', { action: 'init_challenge' });
  },

  async mintMouseEntropyPass(input: {
    challengeId: string;
    motionDigestHex: string;
    sampleCount: number;
    pathLengthPx: number;
    directionChanges: number;
    durationMs: number;
    timingJitterMs: number;
  }): Promise<CampusPassSessionInfo> {
    const res = await campusApiPost<{
      success: true;
      sessionId: string;
      passCode: string;
      passToken: string;
      expiresAt: string;
      entropyBits: number;
    }>('/api/campus/pass', {
      action: 'mint_pass',
      ...input,
    });
    inMemoryPassToken = res.passToken;
    inMemoryPassInfo = {
      sessionId: res.sessionId,
      passCode: res.passCode,
      expiresAt: res.expiresAt,
      entropyBits: res.entropyBits,
    };
    return inMemoryPassInfo;
  },

  async revokeCommitteePass(): Promise<void> {
    const sid = inMemoryPassInfo?.sessionId;
    try {
      await campusApiPost('/api/campus/pass', {
        action: 'revoke_pass',
        ...(sid ? { sessionId: sid } : {}),
      });
    } finally {
      inMemoryPassToken = null;
      inMemoryPassInfo = null;
    }
  },

  // -------------------------------------------------------------------------
  // STATE SNAPSHOT & TARGETED STUDENT NOTICES
  // -------------------------------------------------------------------------
  async fetchCampusState(): Promise<CampusStateSnapshot> {
    const headers = await buildCampusHeaders();
    const res = await fetch('/api/campus/state', {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as CampusStateSnapshot & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Impossibile caricare il Polo Studentesco (${res.status})`);
    }
    if (!data.accessStatus?.passActive && inMemoryPassToken) {
      inMemoryPassToken = null;
      inMemoryPassInfo = null;
    }
    return data;
  },

  async fetchMyNotices(): Promise<SchoolStudentNotice[]> {
    const headers = await getFirebaseAuthHeaders();
    if (!headers.Authorization) return [];
    const res = await fetch('/api/campus/notices', {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json().catch(() => ({}))) as { notices?: SchoolStudentNotice[] };
    return Array.isArray(data.notices) ? data.notices : [];
  },

  async acknowledgeNotice(noticeId: string): Promise<void> {
    await campusApiPost('/api/campus/notices', {
      action: 'acknowledge',
      noticeId,
    });
    notifyNoticesUpdated();
  },

  async sendStudentNotice(input: {
    recipientIdentifier: string;
    category: CampusNoticeCategory;
    priority: CampusNoticePriority;
    title: string;
    message: string;
    actionTab?: AppTabId;
    relatedId?: string;
  }) {
    const res = await campusApiPost<{ success: true; notice: SchoolStudentNotice }>(
      '/api/campus/notices',
      {
        action: 'send_notice',
        ...input,
      }
    );
    notifyNoticesUpdated();
    return res;
  },

  async revokeSentNotice(noticeId: string): Promise<void> {
    await campusApiPost('/api/campus/notices', {
      action: 'revoke_notice',
      noticeId,
    });
    notifyNoticesUpdated();
  },

  // -------------------------------------------------------------------------
  // SOS VERIFICA & ABUSE REPORTS
  // -------------------------------------------------------------------------
  createPeerTutoringSession(input: {
    subject: string;
    availabilitySlot: string;
    mode: 'in_person_hub' | 'google_meet';
    meetUrl?: string;
    tutorLevel?: number;
    verifiedStemScore?: number;
  }) {
    return campusApiPost<{ success: true; session: PeerTutoringSession }>(
      '/api/campus/state',
      {
        action: 'create_tutoring',
        ...input,
        conductAccepted: true,
      }
    );
  },

  bookPeerTutoringSession(sessionId: string) {
    return campusApiPost<{ success: true }>('/api/campus/state', {
      action: 'book_tutoring',
      sessionId,
      conductAccepted: true,
    });
  },

  completePeerTutoringSession(sessionId: string) {
    return campusApiPost<{ success: true }>('/api/campus/state', {
      action: 'complete_tutoring',
      sessionId,
    });
  },

  deletePeerTutoringSession(sessionId: string) {
    return campusApiPost<{ success: true }>('/api/campus/state', {
      action: 'delete_tutoring',
      sessionId,
    });
  },

  submitAbuseReport(input: {
    reportedUid: string;
    context: 'peer_tutoring' | 'tournament' | 'chat';
    targetId?: string;
    reason: string;
  }) {
    return campusApiPost<{ success: true; report: AbuseReport }>('/api/campus/state', {
      action: 'submit_report',
      ...input,
    });
  },

  // -------------------------------------------------------------------------
  // TOURNAMENTS, TREASURY, QUANTALY DROP & COMMITTEE (/api/campus/*)
  // -------------------------------------------------------------------------
  async createTournament(input: {
    title: string;
    discipline: CampusDiscipline;
    maxPlayers: 8 | 16 | 32;
    entryFeeEur: number;
    wildcardCostQnt: number;
    eventDate: string;
    location: string;
  }) {
    const res = await campusApiPost<{ success: true; tournament: SchoolTournament }>(
      '/api/campus/tournaments',
      { action: 'create', ...input }
    );
    notifyNoticesUpdated();
    return res;
  },

  async joinTournament(input: {
    tournamentId: string;
    className?: string;
    useWildcardQnt: boolean;
  }) {
    const res = await campusApiPost<{
      success: true;
      newBalance?: number;
      transaction?: TokenTransaction;
    }>('/api/campus/tournaments', { action: 'join', ...input });
    if (input.useWildcardQnt) notifyNoticesUpdated();
    return res;
  },

  generateBracket(tournamentId: string) {
    return campusApiPost<{ success: true }>('/api/campus/tournaments', {
      action: 'generate_bracket',
      tournamentId,
    });
  },

  advanceMatch(input: {
    tournamentId: string;
    matchId: string;
    scoreA: number;
    scoreB: number;
    winnerUid: string;
  }) {
    return campusApiPost<{ success: true }>('/api/campus/tournaments', {
      action: 'advance_match',
      ...input,
    });
  },

  async confirmFee(tournamentId: string, participantUid: string) {
    const res = await campusApiPost<{ success: true }>('/api/campus/tournaments', {
      action: 'confirm_fee',
      tournamentId,
      participantUid,
    });
    notifyNoticesUpdated();
    return res;
  },

  async revokeFee(tournamentId: string, participantUid: string, reason?: string) {
    const res = await campusApiPost<{ success: true }>('/api/campus/tournaments', {
      action: 'revoke_fee',
      tournamentId,
      participantUid,
      ...(reason ? { reason } : {}),
    });
    notifyNoticesUpdated();
    return res;
  },

  async revokeTournament(tournamentId: string, reason: string) {
    const res = await campusApiPost<{
      success: true;
      refundedCount: number;
      totalRefundedQnt: number;
    }>('/api/campus/tournaments', {
      action: 'revoke_tournament',
      tournamentId,
      reason,
    });
    notifyNoticesUpdated();
    return res;
  },

  async restoreTournament(tournamentId: string) {
    const res = await campusApiPost<{ success: true }>('/api/campus/tournaments', {
      action: 'restore_tournament',
      tournamentId,
    });
    notifyNoticesUpdated();
    return res;
  },

  recordTreasuryEntry(input: {
    type: 'income' | 'expense';
    category: TreasuryEntryCategory;
    amountEur: number;
    description: string;
    receiptRef: string;
    tournamentId?: string;
  }) {
    return campusApiPost<{ success: true; entry: TreasuryLedgerEntry }>(
      '/api/campus/treasury',
      input
    );
  },

  redeemDropVoucher(partnerId: string) {
    return campusApiPost<{
      success: true;
      voucher: DropVoucher;
      newBalance: number;
      transaction: TokenTransaction;
    }>('/api/campus/drop/redeem', { action: 'redeem', partnerId });
  },

  async verifyDropVoucher(voucherCode: string, checkOnly = false) {
    const res = await campusApiPost<{
      success: true;
      valid: boolean;
      reason: string;
      voucher: DropVoucher;
      signatureValid: boolean;
    }>('/api/campus/drop/redeem', {
      action: 'verify_voucher',
      voucherCode,
      checkOnly,
    });
    if (!checkOnly && res.valid) notifyNoticesUpdated();
    return res;
  },

  addCommitteeMember(identifier: string, role: CampusCommitteeRole) {
    return campusApiPost<{ success: true; config: SchoolCampusConfig }>(
      '/api/campus/committee',
      { action: 'add_member', identifier, role }
    );
  },

  async removeCommitteeMember(targetUid: string) {
    const res = await campusApiPost<{ success: true; config: SchoolCampusConfig }>(
      '/api/campus/committee',
      { action: 'remove_member', targetUid }
    );
    notifyNoticesUpdated();
    return res;
  },

  async approveWaiver(identifier: string, approved = true) {
    const res = await campusApiPost<{ success: true; waiverApproved: boolean }>(
      '/api/campus/committee',
      { action: 'approve_waiver', identifier, approved }
    );
    notifyNoticesUpdated();
    return res;
  },

  logEquipmentCheckout(studentIdentifier: string, itemDescription: string) {
    return campusApiPost<{ success: true; logEntry: EquipmentLogEntry }>(
      '/api/campus/committee',
      { action: 'log_equipment', studentIdentifier, itemDescription }
    );
  },

  returnEquipment(logId: string, status: 'returned' | 'damaged' = 'returned') {
    return campusApiPost<{ success: true }>('/api/campus/committee', {
      action: 'return_equipment',
      logId,
      status,
    });
  },

  upsertDropPartner(input: {
    partnerId?: string;
    businessName: string;
    category: DropPartnerCategory;
    offerTitle: string;
    discountEur: number;
    requiredQnt: number;
    address: string;
    active: boolean;
  }) {
    return campusApiPost<{ success: true; partner: DropPartner }>(
      '/api/campus/committee',
      { action: 'upsert_partner', ...input }
    );
  },

  toggleDropPartner(partnerId: string, active: boolean) {
    return campusApiPost<{ success: true }>('/api/campus/committee', {
      action: 'toggle_partner',
      partnerId,
      active,
    });
  },

  revokeDropPartner(partnerId: string, deletePermanently = true) {
    return campusApiPost<{ success: true; deleted: boolean }>('/api/campus/committee', {
      action: 'revoke_partner',
      partnerId,
      deletePermanently,
    });
  },

  async banStudentFromCampus(identifier: string, reason: string) {
    const res = await campusApiPost<{ success: true; config: SchoolCampusConfig }>(
      '/api/campus/committee',
      { action: 'ban_student', identifier, reason }
    );
    notifyNoticesUpdated();
    return res;
  },

  async unbanStudentFromCampus(targetUid: string) {
    const res = await campusApiPost<{ success: true; config: SchoolCampusConfig }>(
      '/api/campus/committee',
      { action: 'unban_student', targetUid }
    );
    notifyNoticesUpdated();
    return res;
  },

  reviewAbuseReport(reportId: string) {
    return campusApiPost<{ success: true }>('/api/campus/committee', {
      action: 'review_report',
      reportId,
    });
  },
};
