export type UserRole = 'student' | 'teacher' | 'headmaster';

export type ContrastMode = 'glow-dark' | 'sepia' | 'high-contrast' | 'monochrome';

export interface NeuroSettings {
  dyslexicFont: boolean;
  contrastMode: ContrastMode;
  letterSpacing: number; // px
  lineHeight: number; // ratio
  cognitiveFatigueDetection: boolean;
  audioSynthesis: boolean;
  audioPauseDuration?: number; // seconds, e.g. 30
  letterInversionHighlight?: boolean;
  readingLineMask?: boolean;
  aiFontName?: string;
}

export interface UserProfile {
  uid: string;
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
  | 'community'
  | 'accessibility'
  | 'marketplace'
  | 'quizzes'
  | 'awards'
  | 'profile';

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
  description: string;
  type: MarketplaceItemType;
  previewText: string;
  fileUrl?: string;
  driveFileUrl?: string;
  pdfDataUrl?: string;
  pdfFileName?: string;
  pdfFileSize?: string;
  purchasedAt?: string;
  verifiedByPeer: boolean;
}

export type NewMarketplaceItemInput = Omit<
  MarketplaceItem,
  'id' | 'rating' | 'reviewsCount' | 'verifiedByPeer'
>;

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
  questionsCount: number;
  tokenReward: number;
  hitlStatus: 'pending' | 'approved';
  status?: 'published' | 'draft';
  createdAt?: string;
  questions: QuizQuestion[];
}

export interface StemQuestion {
  id: string;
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
}

export interface WorkspaceCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  hangoutLink?: string;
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
}

export interface WorkspaceDriveFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
}
