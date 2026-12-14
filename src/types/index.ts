export type UserRole = 'student' | 'teacher' | 'headmaster';

export type ContrastMode =
  | 'glow-dark'
  | 'sepia'
  | 'high-contrast'
  | 'monochrome'
  | 'soft-cream';

export type AccessibleFontFamily =
  | 'default'
  | 'dyslexic'
  | 'lexend'
  | 'atkinson';

export type IrlenOverlayMode =
  | 'none'
  | 'warm-cream'
  | 'soft-yellow'
  | 'calm-blue'
  | 'mint-green';

export type AuroraPresetId =
  | 'obsidian-copper'
  | 'arctic-teal'
  | 'midnight-violet'
  | 'forest-calm'
  | 'custom';

export type NeutralVisualProfileId =
  | 'standard'
  | 'high-readability'
  | 'focus-assist'
  | 'high-contrast';

export type AuroraScope = 'cards' | 'full-site';

export type ThemeAppearance = 'dark' | 'daylight';

export interface NeuroSettings {
  /** Neutral technical UI preset identifier (no clinical diagnosis stored per Art. 9 GDPR & Art. 3 L. 170/2010) */
  visualProfileId?: NeutralVisualProfileId;
  dyslexicFont: boolean;
  fontFamily?: AccessibleFontFamily;
  contrastMode: ContrastMode;
  fontScale?: number; // 90 to 135 (%)
  letterSpacing: number; // em
  wordSpacing?: number; // em
  lineHeight: number;
  cognitiveFatigueDetection: boolean;
  audioSynthesis: boolean;
  ttsRate?: number; // 0.6 to 1.4
  ttsPitch?: number; // 0.8 to 1.2
  audioPauseDuration?: number;
  letterInversionHighlight?: boolean;
  bionicReading?: boolean;
  syllabification?: boolean; // Italian algorithmic alternating-syllable coloring
  readingLineMask?: boolean;
  colorOverlay?: IrlenOverlayMode;
  reducedMotion?: boolean;
  focusHighlight?: boolean;
  aiFontName?: string;
  // Customizable calm Aurora Borealis controls
  auroraEnabled?: boolean;
  auroraScope?: AuroraScope;
  auroraPreset?: AuroraPresetId;
  auroraPrimaryColor?: string;
  auroraSecondaryColor?: string;
  auroraScale?: number; // 60 to 160 (%)
  auroraIntensity?: number; // 10 to 100 (%)
}

export interface UserProfile {
  uid: string;
  userCode: string; // Permanent immutable user code (QNT-XXXX-XXXX CSPRNG or legacy QNT-XXXXXX)
  publicKeyJwk?: string; // ECDH P-256 public key for E2EE chat
  email: string;
  displayName: string;
  photoURL?: string;
  schoolName: string;
  schoolCode?: string; // Codice Meccanografico MIUR (e.g. MITF01000X)
  miurCode?: string; // Normalized multi-tenant isolation key (MIUR code or 'BETA-SANDBOX')
  className?: string; // Classe/sezione (e.g. '4B Inf')
  waiverApproved?: boolean; // Liberatoria assicurativa pomeridiana approvata in Vicepresidenza
  role: UserRole;
  qntTokens: number;
  level: number;
  badges: string[];
  status?: string;
  birthDate?: string;
  country?: string;
  language?: string;
  displayAge?: number;
  bio?: string;
  /** Art. 8 GDPR & Art. 2-quinquies D.Lgs. 196/2003 (14-year threshold in Italy) */
  ageBracket?: '14_plus' | 'under_14';
  parentalConsentDeclared?: boolean;
  ageVerifiedAt?: string;
  isDemoUser?: boolean;
  neuroSettings?: NeuroSettings;
}

export type AppTabId =
  | 'dashboard'
  | 'workspace'
  | 'meet'
  | 'calendar'
  | 'forms'
  | 'chat'
  | 'community'
  | 'accessibility'
  | 'marketplace'
  | 'quizzes'
  | 'awards'
  | 'campus'
  | 'profile'
  | 'pitch'
  | 'legal';

export interface LegalPolicySection {
  id: string;
  heading: string;
  body: string;
}

export interface CookieTableEntry {
  id: string;
  name: string;
  category: 'Essenziali' | 'Preferenze BES/DSA' | 'Workspace & Media';
  purpose: string;
  duration: string;
}

export interface LegalPolicyDocument {
  title: string;
  version: string;
  effectiveDate: string;
  summary: string;
  privacySections: LegalPolicySection[];
  cookieSections: LegalPolicySection[];
  cookieTable: CookieTableEntry[];
  updatedAt: string;
  updatedBy: string;
}

export interface LegalAdminAuthConfig {
  saltHex: string;
  hashHex: string;
  algorithm: 'scrypt';
  authorizedEmails: string[];
  updatedAt: string;
  updatedBy: string;
}

export interface CookieConsentPreferences {
  essential: true;
  preferences: boolean;
  workspace: boolean;
  consentedAt: string;
}

export interface EncryptedContact {
  uid: string;
  userCode: string;
  displayName: string;
  schoolName: string;
  role: UserRole;
  photoURL?: string;
  publicKeyJwk?: string;
  addedAt: string;
}

export interface EncryptedDirectMessage {
  id: string;
  pairId: string;
  senderUid: string;
  recipientUid: string;
  ciphertextB64: string;
  ivB64: string;
  senderPublicKeyJwk?: string;
  ephemeralPublicKeyJwk?: string; // Per-message ECDH ephemeral key for Forward Secrecy (v3)
  protocolVersion?: 'v1' | 'v3-ephemeral';
  algorithm: 'ECDH-P256-AES-256-GCM';
  createdAtMs: number;
  timestamp: string;
  decryptedText?: string;
  decryptionError?: boolean;
}

export type MarketplaceItemType =
  | 'notes'
  | 'mindmap'
  | 'summary'
  | 'cheat_sheet'
  | 'contrast_theme'
  | 'tutoring_slot';

export interface MarketplaceItem {
  id: string;
  title: string;
  author: string;
  authorUid: string;
  school: string;
  subject: string;
  priceQnt: number;
  rating: number;
  reviewsCount: number;
  salesCount?: number;
  description: string;
  type: MarketplaceItemType;
  previewText: string;
  fileUrl?: string;
  driveFileUrl?: string;
  pdfDataUrl?: string;
  pdfFileName?: string;
  pdfFileSize?: string;
  extractedText?: string;
  contentHash?: string; // SHA-256 content fingerprint preventing duplicate upload farming
  hasPrivateContent?: boolean; // True when PDF/full text is paywall-gated in marketplace_contents/{id}
  purchasedAt?: string;
  createdAt?: string;
  verifiedByPeer: boolean;
}

export interface VaultItemRecord {
  itemId: string;
  title: string;
  subject?: string;
  type?: MarketplaceItemType;
  author?: string;
  priceQnt?: number;
  purchasedAt: string;
  extractedText?: string;
  convertedAt?: string;
  convertedProfileSummary?: string;
  convertedPdfFileName?: string;
  convertedPdfDataUrl?: string;
  convertedPageCount?: number;
  convertedSettings?: Partial<NeuroSettings>;
}

export type NewMarketplaceItemInput = Omit<
  MarketplaceItem,
  'id' | 'rating' | 'reviewsCount' | 'verifiedByPeer'
>;

export interface TokenTransaction {
  id: string;
  type: 'credit' | 'debit';
  amount: number;
  reason: string;
  balanceAfter: number;
  itemId?: string;
  counterparty?: string;
  timestamp: string;
}

export interface MeetRoom {
  code: string;
  title: string;
  hostUid: string;
  hostName: string;
  miurCode?: string;
  meetUri: string;
  syncedWithGoogleMeet: boolean;
  status: 'live' | 'ended';
  createdAt: string;
}

export interface MeetRoomMessage {
  id: string;
  roomCode: string;
  senderUid: string;
  senderName: string;
  senderRole?: UserRole;
  miurCode?: string;
  text: string;
  timestamp: string;
  createdAtMs: number;
  flagged?: boolean;
}

export interface AwardsLeaderboardEntry {
  uid: string;
  displayName: string;
  schoolName: string;
  bestScore: number;
  totalAwardsQnt: number;
  accuracy: number;
  matchesPlayed: number;
  violations: number;
  updatedAt: string;
}

export interface AwardsRoom {
  code: string;
  hostUid: string;
  hostName: string;
  members: Array<{ uid: string; name: string; ready: boolean }>;
  status: 'waiting' | 'in_progress' | 'completed';
  createdAt: string;
}

export interface UserInvite {
  id: string;
  fromUid: string;
  fromName: string;
  fromEmail: string;
  toUid: string;
  status: 'pending' | 'accepted' | 'rejected';
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  recipientUid: string;
  miurCode?: string;
  text: string;
  encryptedPayload: string;
  timestamp: string;
  rawTimestamp?: string;
  status?: 'published' | 'pending_hitl_moderator';
}

export type NotificationType =
  | 'invite'
  | 'message'
  | 'call'
  | 'quiz'
  | 'login'
  | 'reward'
  | 'calendar'
  | 'task';

export interface QuantalyNotification {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  timestamp: string;
  read: boolean;
  icon?: string;
  targetTab?: AppTabId;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswer: number;
}

export interface QuizItem {
  id: string;
  title: string;
  subject: string;
  author: string;
  authorUid?: string;
  questionsCount: number;
  tokenReward: number;
  hitlStatus: 'pending' | 'approved';
  status?: 'published' | 'draft';
  createdAt?: string;
  questions: QuizQuestion[];
}

export interface StemQuestion {
  id: string;
  category?: string;
  question: string;
  options: string[];
  /** Never transmitted by server in v3.0 server-authoritative Awards; populated only in post-match review */
  correctOption?: number;
}

export interface WallSphere {
  id: number;
  slot: number;
  multiplier: number;
}

export interface WorkspaceCourse {
  id: string;
  name: string;
  section?: string;
  room?: string;
  enrollmentCode?: string;
  alternateLink?: string;
}

export interface WorkspaceCourseWork {
  id: string;
  courseId: string;
  courseName?: string;
  title: string;
  description?: string;
  alternateLink?: string;
  maxPoints?: number;
  dueDate?: { year: number; month: number; day: number };
}

export interface WorkspaceCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  hangoutLink?: string;
  htmlLink?: string;
  conferenceData?: {
    entryPoints?: Array<{ uri?: string }>;
  };
  isRecovery?: boolean;
}

export interface WorkspaceTask {
  id: string;
  title: string;
  notes?: string;
  status?: string;
  due?: string;
}

export interface WorkspaceDriveFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
  iconSrc?: string;
  actionLabel?: string;
  onClick?: () => void;
}

// =========================================================================
// POLO STUDENTESCO POMERIDIANO (Tornei, SOS Verifica, Quantaly Drop, Cassa)
// =========================================================================

export type CampusCommitteeRole = 'coordinator' | 'treasurer' | 'referee' | 'logistics';

export type CampusDiscipline =
  | 'tennistavolo'
  | 'freccette_soft'
  | 'biliardo'
  | 'docenti_vs_studenti';

export type CampusTournamentStatus = 'open' | 'ongoing' | 'completed' | 'revoked';

export interface CampusBannedMember {
  uid: string;
  displayName: string;
  userCode: string;
  email?: string;
  reason: string;
  bannedAt: string;
  bannedByUid: string;
  bannedByName: string;
}

export interface SchoolCampusConfig {
  miurCode: string;
  schoolName: string;
  committeeUids: string[];
  committeeRoles: Record<string, CampusCommitteeRole>;
  committeeMembers?: Array<{
    uid: string;
    displayName: string;
    userCode: string;
    email?: string;
    role: CampusCommitteeRole;
  }>;
  adminEmails?: string[];
  approvedWaiverUids?: string[];
  bannedUids?: string[];
  bannedMembers?: CampusBannedMember[];
  scheduleInfo: string;
  updatedAt: string;
}

export interface TournamentParticipant {
  uid: string;
  displayName: string;
  className: string;
  userCode: string;
  feePaid: boolean;
  paymentStatus: 'pending_cash' | 'paid_cash' | 'wildcard_qnt';
  wildcardQntSpent?: number;
  seeded?: boolean;
  waiverApproved?: boolean;
  joinedAt: string;
}

export interface BracketPlayerSlot {
  uid: string;
  displayName: string;
  userCode: string;
  isBye?: boolean;
}

export interface BracketMatch {
  id: string;
  round: number; // 1 = first round, up to totalRounds (final)
  matchIndex: number;
  playerA: BracketPlayerSlot | null;
  playerB: BracketPlayerSlot | null;
  scoreA?: number | null;
  scoreB?: number | null;
  winnerUid?: string | null;
  status: 'pending' | 'ready' | 'completed';
}

export interface SchoolTournament {
  id: string;
  miurCode: string;
  title: string;
  discipline: CampusDiscipline;
  status: CampusTournamentStatus;
  maxPlayers: 8 | 16 | 32;
  entryFeeEur: number;
  wildcardCostQnt: number;
  eventDate: string;
  location: string;
  participants: TournamentParticipant[];
  bracketMatches: BracketMatch[];
  podium?: {
    firstUid?: string;
    firstName?: string;
    secondUid?: string;
    secondName?: string;
    thirdUid?: string;
    thirdName?: string;
  };
  createdBy: string;
  createdAt: string;
  revokedAt?: string;
  revokedReason?: string;
  revokedByUid?: string;
  revokedByName?: string;
}

export type TreasuryEntryCategory =
  | 'quota_torneo'
  | 'premio'
  | 'attrezzatura_inventario'
  | 'altro';

export interface TreasuryLedgerEntry {
  id: string;
  miurCode: string;
  type: 'income' | 'expense';
  category: TreasuryEntryCategory;
  amountEur: number;
  description: string;
  receiptRef: string;
  tournamentId?: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt: string;
}

export interface EquipmentLogEntry {
  id: string;
  miurCode: string;
  studentUid: string;
  studentName: string;
  studentCode: string;
  itemDescription: string;
  status: 'checked_out' | 'returned' | 'damaged';
  checkedOutAt: string;
  returnedAt?: string;
  operatorUid: string;
}

export interface PeerTutoringSession {
  id: string;
  miurCode: string;
  tutorUid: string;
  tutorName: string;
  tutorCode: string;
  tutorLevel?: number;
  verifiedStemScore?: number;
  subject: string;
  availabilitySlot: string;
  mode: 'in_person_hub' | 'google_meet';
  meetUrl?: string;
  status: 'open' | 'booked' | 'completed';
  bookedByUid?: string;
  bookedByName?: string;
  conductAccepted: true;
  createdAt: string;
}

export type DropPartnerCategory = 'punto_ristoro' | 'copisteria' | 'libreria';

export interface DropPartner {
  id: string;
  miurCode: string;
  businessName: string;
  category: DropPartnerCategory;
  offerTitle: string;
  discountEur: number;
  requiredQnt: number;
  address: string;
  active: boolean;
  createdAt?: string;
}

export interface DropVoucher {
  id: string;
  voucherCode: string;
  miurCode: string;
  uid: string;
  displayName: string;
  userCode: string;
  partnerId: string;
  partnerName: string;
  offerTitle?: string;
  discountEur?: number;
  qntSpent: number;
  signatureHash?: string;
  status: 'active' | 'redeemed' | 'expired';
  issuedAt: string;
  expiresAt: string;
  redeemedAt?: string;
  redeemedByUid?: string;
}

export interface AbuseReport {
  id: string;
  miurCode: string;
  reporterUid: string;
  reportedUid: string;
  context: 'peer_tutoring' | 'tournament' | 'chat';
  targetId?: string;
  reason: string;
  createdAt: string;
  status: 'open' | 'reviewed';
}

export type CampusNoticeCategory =
  | 'tournament_published'
  | 'tournament_revoked'
  | 'fee_accepted'
  | 'fee_revoked'
  | 'voucher_redeemed'
  | 'waiver_approved'
  | 'waiver_missing'
  | 'collaborator_revoked'
  | 'access_banned'
  | 'access_restored'
  | 'committee_message';

export type CampusNoticePriority = 'info' | 'action_required' | 'urgent';

export interface SchoolStudentNotice {
  id: string;
  miurCode: string;
  /** 'ALL' for school-wide tournament announcements, or the exact recipient student UID */
  recipientUid: string;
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
  createdAt: string;
  readAt?: string | null;
  dismissedByUids?: string[];
}

export interface CampusPassSessionInfo {
  sessionId: string;
  passCode: string;
  expiresAt: string;
  entropyBits: number;
}

export interface SchoolStudentSummary {
  uid: string;
  displayName: string;
  userCode: string;
  className?: string;
  waiverApproved?: boolean;
  isBanned?: boolean;
}


