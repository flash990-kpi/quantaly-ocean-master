import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/lib/firebase';
import { DEFAULT_LEGAL_POLICY, PRIMARY_OWNER_EMAIL } from '@/config/defaults';
import type {
  CookieConsentPreferences,
  LegalAdminAuthConfig,
  LegalPolicyDocument,
} from '@/types';

const LEGAL_POLICY_COLLECTION = 'legal_documents';
const LEGAL_POLICY_DOC_ID = 'privacy_cookie_policy';
const LEGAL_CONFIG_COLLECTION = 'legal_config';
const LEGAL_ADMIN_AUTH_DOC_ID = 'admin_auth';
const COOKIE_CONSENT_STORAGE_KEY = 'quantaly_cookie_consent';

function normalizePolicy(data: Partial<LegalPolicyDocument> | undefined): LegalPolicyDocument {
  if (!data) return DEFAULT_LEGAL_POLICY;
  return {
    title: typeof data.title === 'string' && data.title.trim() ? data.title : DEFAULT_LEGAL_POLICY.title,
    version:
      typeof data.version === 'string' && data.version.trim()
        ? data.version
        : DEFAULT_LEGAL_POLICY.version,
    effectiveDate:
      typeof data.effectiveDate === 'string' && data.effectiveDate.trim()
        ? data.effectiveDate
        : DEFAULT_LEGAL_POLICY.effectiveDate,
    summary:
      typeof data.summary === 'string' && data.summary.trim()
        ? data.summary
        : DEFAULT_LEGAL_POLICY.summary,
    privacySections:
      Array.isArray(data.privacySections) && data.privacySections.length > 0
        ? data.privacySections
        : DEFAULT_LEGAL_POLICY.privacySections,
    cookieSections:
      Array.isArray(data.cookieSections) && data.cookieSections.length > 0
        ? data.cookieSections
        : DEFAULT_LEGAL_POLICY.cookieSections,
    cookieTable:
      Array.isArray(data.cookieTable) && data.cookieTable.length > 0
        ? data.cookieTable
        : DEFAULT_LEGAL_POLICY.cookieTable,
    updatedAt:
      typeof data.updatedAt === 'string' && data.updatedAt.trim()
        ? data.updatedAt
        : DEFAULT_LEGAL_POLICY.updatedAt,
    updatedBy:
      typeof data.updatedBy === 'string' && data.updatedBy.trim()
        ? data.updatedBy
        : DEFAULT_LEGAL_POLICY.updatedBy,
  };
}

export const legalService = {
  /**
   * Real-time subscription to the global Privacy & Cookie Policy.
   * Works for both unauthenticated visitors and signed-in users.
   */
  subscribeLegalPolicy(onUpdate: (policy: LegalPolicyDocument) => void): () => void {
    const ref = doc(db, LEGAL_POLICY_COLLECTION, LEGAL_POLICY_DOC_ID);
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          onUpdate(normalizePolicy(snap.data() as Partial<LegalPolicyDocument>));
        } else {
          onUpdate(DEFAULT_LEGAL_POLICY);
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, `${LEGAL_POLICY_COLLECTION}/${LEGAL_POLICY_DOC_ID}`);
        onUpdate(DEFAULT_LEGAL_POLICY);
      }
    );
  },

  async publishLegalPolicy(policy: LegalPolicyDocument): Promise<void> {
    const ref = doc(db, LEGAL_POLICY_COLLECTION, LEGAL_POLICY_DOC_ID);
    const payload: LegalPolicyDocument = {
      title: policy.title.trim().slice(0, 180),
      version: policy.version.trim().slice(0, 32),
      effectiveDate: policy.effectiveDate.trim().slice(0, 32),
      summary: policy.summary.trim().slice(0, 2000),
      privacySections: policy.privacySections.slice(0, 30).map((s, idx) => ({
        id: s.id || `p-${idx + 1}`,
        heading: s.heading.trim().slice(0, 180),
        body: s.body.trim().slice(0, 6000),
      })),
      cookieSections: policy.cookieSections.slice(0, 30).map((s, idx) => ({
        id: s.id || `c-${idx + 1}`,
        heading: s.heading.trim().slice(0, 180),
        body: s.body.trim().slice(0, 6000),
      })),
      cookieTable: policy.cookieTable.slice(0, 40).map((row, idx) => ({
        id: row.id || `row-${idx + 1}`,
        name: row.name.trim().slice(0, 120),
        category: row.category,
        purpose: row.purpose.trim().slice(0, 400),
        duration: row.duration.trim().slice(0, 120),
      })),
      updatedAt: new Date().toISOString(),
      updatedBy: policy.updatedBy || PRIMARY_OWNER_EMAIL,
    };

    try {
      await setDoc(ref, payload);
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, `${LEGAL_POLICY_COLLECTION}/${LEGAL_POLICY_DOC_ID}`);
      throw err;
    }
  },

  async getAdminAuthConfig(): Promise<LegalAdminAuthConfig | null> {
    const ref = doc(db, LEGAL_CONFIG_COLLECTION, LEGAL_ADMIN_AUTH_DOC_ID);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return null;
      return snap.data() as LegalAdminAuthConfig;
    } catch (err) {
      logFirestoreError(err, OperationType.GET, `${LEGAL_CONFIG_COLLECTION}/${LEGAL_ADMIN_AUTH_DOC_ID}`);
      return null;
    }
  },

  async saveAdminAuthConfig(config: LegalAdminAuthConfig): Promise<void> {
    const ref = doc(db, LEGAL_CONFIG_COLLECTION, LEGAL_ADMIN_AUTH_DOC_ID);
    const normalizedEmails = Array.from(
      new Set(
        [PRIMARY_OWNER_EMAIL, ...(config.authorizedEmails || [])]
          .map((e) => e.trim().toLowerCase())
          .filter((e) => e.includes('@') && e.length <= 120)
      )
    ).slice(0, 20);

    const payload: LegalAdminAuthConfig = {
      saltHex: config.saltHex,
      hashHex: config.hashHex,
      algorithm: 'scrypt',
      authorizedEmails: normalizedEmails,
      updatedAt: new Date().toISOString(),
      updatedBy: config.updatedBy || PRIMARY_OWNER_EMAIL,
    };

    try {
      await setDoc(ref, payload);
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, `${LEGAL_CONFIG_COLLECTION}/${LEGAL_ADMIN_AUTH_DOC_ID}`);
      throw err;
    }
  },

  loadCookieConsent(): CookieConsentPreferences | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<CookieConsentPreferences>;
      return {
        essential: true,
        preferences: Boolean(parsed.preferences),
        workspace: Boolean(parsed.workspace),
        consentedAt: parsed.consentedAt || new Date().toISOString(),
      };
    } catch {
      return null;
    }
  },

  saveCookieConsent(prefs: Omit<CookieConsentPreferences, 'essential' | 'consentedAt'>): CookieConsentPreferences {
    const next: CookieConsentPreferences = {
      essential: true,
      preferences: Boolean(prefs.preferences),
      workspace: Boolean(prefs.workspace),
      consentedAt: new Date().toISOString(),
    };
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    }
    return next;
  },
};
