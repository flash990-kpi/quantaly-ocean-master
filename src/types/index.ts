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

export interface NeuroSettings {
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
  readingLineMask?: boolean;
  colorOverlay?: IrlenOverlayMode;
  reducedMotion?: boolean;
  focusHighlight?: boolean;
  aiFontName?: string;
  // Customizable calm Aurora Borealis controls
  auroraEnabled?: boolean;
  auroraPreset?: AuroraPresetId;
  auroraPrimaryColor?: string;
  auroraSecondaryColor?: string;
  auroraScale?: number; // 60 to 160 (%)
  auroraIntensity?: number; // 10 to 100 (%)
}

export interface UserProfile {
  uid: string;
  userCode: string; // Permanent immutable user code (e.g. QNT-7K4M92)
  publicKeyJwk?: string; // ECDH P-256 public key for E2EE chat
  email: string;
  displayName: string;
  photoURL?: string;
  schoolName: string;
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
  | 'profile'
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
  purchasedAt?: string;
  createdAt?: string;
  verifiedByPeer: boolean;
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
  correctOption: number;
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
}
