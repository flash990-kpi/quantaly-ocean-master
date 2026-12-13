import { NextResponse } from 'next/server';
import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import firebaseConfigJson from '../../firebase-applet-config.json';

interface AppletFirebaseConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const firebaseConfig = firebaseConfigJson as AppletFirebaseConfig;

export const DEFAULT_BETA_MIUR_CODE = 'BETA-SANDBOX';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  miurCode: string;
  name?: string;
}

export type VerifyTokenResult =
  | { ok: true; user: VerifiedFirebaseUser }
  | { ok: false; response: NextResponse };

let cachedApp: App | null = null;
let cachedServiceAccountConfigured = false;
let initAttempted = false;

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ServiceAccount & {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
    if (parsed.private_key && typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    if (!parsed.project_id && !parsed.projectId) return null;
    if (!parsed.client_email && !parsed.clientEmail) return null;
    if (!parsed.private_key && !parsed.privateKey) return null;
    return parsed;
  } catch (err) {
    console.warn('[Quantaly Admin SDK] Invalid FIREBASE_SERVICE_ACCOUNT_KEY JSON:', err);
    return null;
  }
}

function getOrCreateAdminApp(): App {
  if (cachedApp) return cachedApp;

  if (getApps().length > 0) {
    cachedApp = getApp();
    if (!initAttempted) {
      cachedServiceAccountConfigured = Boolean(
        parseServiceAccountFromEnv() || process.env.GOOGLE_APPLICATION_CREDENTIALS
      );
      initAttempted = true;
    }
    return cachedApp;
  }

  initAttempted = true;
  const serviceAccount = parseServiceAccountFromEnv();

  if (serviceAccount) {
    cachedServiceAccountConfigured = true;
    cachedApp = initializeApp({
      credential: cert(serviceAccount),
      projectId:
        (serviceAccount as { project_id?: string }).project_id ||
        serviceAccount.projectId ||
        firebaseConfig.projectId,
    });
    return cachedApp;
  }

  // Serverless-safe fallback: initialize with projectId only.
  // Note: adminAuth.verifyIdToken(token) works cryptographically against Google public certs
  // WITHOUT IAM credentials on every project (including preview/Starter Tier).
  cachedServiceAccountConfigured = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS);
  cachedApp = initializeApp({
    projectId: firebaseConfig.projectId,
  });
  return cachedApp;
}

/**
 * Returns true when server-side Firestore Admin credentials (FIREBASE_SERVICE_ACCOUNT_KEY
 * or GOOGLE_APPLICATION_CREDENTIALS) are explicitly configured.
 */
export function isAdminFirestoreConfigured(): boolean {
  getOrCreateAdminApp();
  return cachedServiceAccountConfigured;
}

export function getAdminAuth(): Auth {
  return getAuth(getOrCreateAdminApp());
}

export function getConfiguredProjectId(): string {
  const serviceAccount = parseServiceAccountFromEnv();
  return (
    (serviceAccount as { project_id?: string } | null)?.project_id ||
    serviceAccount?.projectId ||
    firebaseConfig.projectId
  );
}

export function getConfiguredDatabaseId(): string {
  const databaseId = (
    process.env.FIREBASE_DATABASE_ID ||
    firebaseConfig.firestoreDatabaseId ||
    ''
  ).trim();
  return databaseId || '(default)';
}

export function getAdminDb(): Firestore {
  const app = getOrCreateAdminApp();
  const databaseId = getConfiguredDatabaseId();
  if (databaseId && databaseId !== '(default)') {
    return getFirestore(app, databaseId);
  }
  return getFirestore(app);
}

/**
 * Normalizes a MIUR school code; defaults to 'BETA-SANDBOX' so testers without a real
 * institutional code stay strictly isolated from real MIUR schools.
 */
export function normalizeMiurCode(raw?: string | null): string {
  const cleaned = (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
  return cleaned.length >= 4 ? cleaned : DEFAULT_BETA_MIUR_CODE;
}

/**
 * Extracts and cryptographically verifies `Authorization: Bearer <Firebase ID Token>`.
 * Never trusts client-supplied UIDs or unverified JWT payloads.
 */
export async function verifyFirebaseIdToken(request: Request): Promise<VerifyTokenResult> {
  const authHeader =
    request.headers.get('authorization') || request.headers.get('Authorization') || '';

  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: 'Autenticazione obbligatoria: header Authorization Bearer mancante.',
          code: 'AUTH_REQUIRED',
        },
        { status: 401 }
      ),
    };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length < 20 || token.length > 8192) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Token di sessione Firebase non valido.', code: 'INVALID_TOKEN' },
        { status: 401 }
      ),
    };
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    let miurCode = normalizeMiurCode(
      typeof decoded.miurCode === 'string' ? decoded.miurCode : undefined
    );

    // Enrich miurCode from authoritative users/{uid} document when Admin Firestore is active
    if (miurCode === DEFAULT_BETA_MIUR_CODE && isAdminFirestoreConfigured()) {
      try {
        const userSnap = await getAdminDb().collection('users').doc(decoded.uid).get();
        if (userSnap.exists) {
          const data = userSnap.data() as { miurCode?: string; schoolCode?: string } | undefined;
          miurCode = normalizeMiurCode(data?.miurCode || data?.schoolCode);
        }
      } catch {
        // Keep BETA-SANDBOX fallback if Firestore IAM is unavailable in local preview
      }
    }

    return {
      ok: true,
      user: {
        uid: decoded.uid,
        email: typeof decoded.email === 'string' ? decoded.email.toLowerCase() : '',
        emailVerified: Boolean(decoded.email_verified),
        miurCode,
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
      },
    };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: 'Token Firebase scaduto o non valido. Effettua nuovamente l’accesso.',
          code: 'TOKEN_VERIFICATION_FAILED',
        },
        { status: 401 }
      ),
    };
  }
}

/**
 * Helper to detect missing IAM / service account errors cleanly in API routes.
 */
export function isAdminCredentialError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('Could not load the default credentials') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('UNAUTHENTICATED') ||
    msg.includes('default credentials')
  );
}

/**
 * Detects gRPC `5 NOT_FOUND` returned by Cloud Firestore when the `(default)` (or configured)
 * Firestore database has not been created yet in the connected Firebase project.
 */
export function isFirestoreDatabaseNotFoundError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 5 ||
    code === 'not-found' ||
    msg.includes('5 NOT_FOUND') ||
    msg.includes('NOT_FOUND:') ||
    msg.includes('does not exist for project')
  );
}
