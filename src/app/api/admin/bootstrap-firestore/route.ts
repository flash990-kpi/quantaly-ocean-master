import { NextRequest, NextResponse } from 'next/server';
import {
  getConfiguredDatabaseId,
  getConfiguredProjectId,
  isAdminCredentialError,
  isAdminFirestoreConfigured,
  isFirestoreDatabaseNotFoundError,
  verifyFirebaseIdToken,
} from '@/lib/firebaseAdmin';
import { ensureFirestoreInitialized } from '@/lib/firestoreBootstrap';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/bootstrap-firestore
 * Authenticated, idempotent database organizer for the connected Cloud Firestore database.
 * Creates initial collections (`legal_documents`, 60 curated `marketplace_items` + `marketplace_contents`
 * + `sales_shards`, and starter `global_quizzes`) only if absent. Never overwrites existing user data.
 */
export async function POST(req: NextRequest) {
  const authResult = await verifyFirebaseIdToken(req);
  if (!authResult.ok) return authResult.response;

  const rl = checkRateLimit({
    req,
    bucket: 'admin-bootstrap-firestore',
    maxRequests: 10,
    windowMs: 60_000,
    identity: authResult.user.uid,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste di inizializzazione. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  if (!isAdminFirestoreConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        code: 'ADMIN_SDK_UNCONFIGURED',
        projectId: getConfiguredProjectId(),
        databaseId: getConfiguredDatabaseId(),
        error:
          'Firebase Admin SDK non configurato sul server (imposta FIREBASE_SERVICE_ACCOUNT_KEY).',
      },
      { status: 503, headers: rl.headers }
    );
  }

  try {
    const report = await ensureFirestoreInitialized();
    return NextResponse.json({ ok: true, ...report }, { headers: rl.headers });
  } catch (error: unknown) {
    if (isAdminCredentialError(error)) {
      return NextResponse.json(
        {
          ok: false,
          code: 'ADMIN_SDK_UNCONFIGURED',
          error: 'Credenziali Firebase Admin SDK non autorizzate per questo progetto.',
        },
        { status: 503, headers: rl.headers }
      );
    }

    if (isFirestoreDatabaseNotFoundError(error)) {
      return NextResponse.json(
        {
          ok: false,
          code: 'FIRESTORE_DB_NOT_FOUND',
          error: `Database Cloud Firestore "${getConfiguredDatabaseId()}" non trovato nel progetto ${getConfiguredProjectId()}.`,
        },
        { status: 503, headers: rl.headers }
      );
    }

    const msg = error instanceof Error ? error.message : 'Errore inizializzazione Firestore';
    return NextResponse.json({ ok: false, error: msg }, { status: 500, headers: rl.headers });
  }
}
