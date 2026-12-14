import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  COMMITTEE_PASS_HEADER,
  PASS_CHALLENGE_TTL_MS,
  PASS_SESSION_TTL_MS,
  generateCSPRNGCode,
  handleCampusApiError,
  hashPassToken,
  hashUserAgent,
  requireCommitteeAccess,
  resolveCampusContext,
  signCommitteePassToken,
  verifyCommitteePassHeader,
} from '@/lib/campusAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const initChallengeSchema = z.object({
  action: z.literal('init_challenge'),
});

const mintPassSchema = z.object({
  action: z.literal('mint_pass'),
  challengeId: z.string().trim().min(8).max(80),
  motionDigestHex: z.string().trim().regex(/^[a-f0-9]{64}$/i, 'Digest entropia non valido'),
  sampleCount: z.number().int().min(36).max(5000),
  pathLengthPx: z.number().min(280).max(500000),
  directionChanges: z.number().int().min(4).max(5000),
  durationMs: z.number().min(350).max(120000),
  timingJitterMs: z.number().min(0.4).max(10000),
});

const revokePassSchema = z.object({
  action: z.literal('revoke_pass'),
  sessionId: z.string().trim().max(80).optional(),
});

const passActionSchema = z.discriminatedUnion('action', [
  initChallengeSchema,
  mintPassSchema,
  revokePassSchema,
]);

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function deriveHumanPassFromEntropy(seedBuffer: Buffer): string {
  let raw = '';
  for (let i = 0; i < 12; i++) {
    raw += CODE_ALPHABET[seedBuffer[i % seedBuffer.length] % CODE_ALPHABET.length];
  }
  return `PASS-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

/**
 * POST /api/campus/pass
 * Zero-trust challenge-response Pass generator bound to:
 *   1. Verified Firebase Auth ID Token + Authoritative School Committee Whitelist
 *   2. Single-use server nonce (prevents replay / offline forging)
 *   3. Live human mouse/pointer kinetic entropy + server CSPRNG mixing
 *   4. Device User-Agent binding + 25-minute automatic expiration + instant server revocation
 */
export async function POST(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-pass',
    maxRequests: 25,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppi tentativi di sblocco. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const auth = await resolveCampusContext(req, rl.headers);
    if (!auth.ok) return auth.response;
    const { ctx } = auth;

    // Layer 1: Hard block ANY unauthorized user before even issuing a challenge
    const denied = requireCommitteeAccess(ctx, rl.headers);
    if (denied) return denied;

    const rawBody = await req.json().catch(() => null);
    const parsed = passActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            'Entropia movimento insufficiente o parametri non validi. Muovi il mouse in modo naturale sull’area dedicata.',
          details: parsed.error.flatten(),
        },
        { status: 400, headers: rl.headers }
      );
    }

    const adminDb = getAdminDb();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const uaHash = hashUserAgent(req);
    const data = parsed.data;

    // -----------------------------------------------------------------------
    // 1. INIT SINGLE-USE CHALLENGE (Server Nonce bound to UID + School + UA)
    // -----------------------------------------------------------------------
    if (data.action === 'init_challenge') {
      const challengeId = `chl-${nowMs}-${crypto.randomBytes(6).toString('hex')}`;
      const serverNonce = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(nowMs + PASS_CHALLENGE_TTL_MS).toISOString();

      await adminDb.collection('campus_pass_challenges').doc(challengeId).set({
        id: challengeId,
        uid: ctx.uid,
        miurCode: ctx.miurCode,
        serverNonce,
        uaHash,
        used: false,
        createdAt: nowIso,
        expiresAt,
      });

      return NextResponse.json(
        {
          success: true,
          challengeId,
          serverNonce,
          expiresAt,
        },
        { status: 201, headers: rl.headers }
      );
    }

    // -----------------------------------------------------------------------
    // 2. MINT EPHEMERAL COLLABORATOR PASS FROM MOUSE ENTROPY + SERVER CSPRNG
    // -----------------------------------------------------------------------
    if (data.action === 'mint_pass') {
      const challengeRef = adminDb.collection('campus_pass_challenges').doc(data.challengeId);
      const sessionId = `cps-${nowMs}-${crypto.randomBytes(5).toString('hex')}`;
      const sessionRef = adminDb.collection('campus_committee_sessions').doc(sessionId);
      const expiresAt = new Date(nowMs + PASS_SESSION_TTL_MS).toISOString();

      const minted = await adminDb.runTransaction(async (tx) => {
        const chSnap = await tx.get(challengeRef);
        if (!chSnap.exists) throw new Error('CHALLENGE_NOT_FOUND');

        const ch = chSnap.data() as {
          uid: string;
          miurCode: string;
          serverNonce: string;
          uaHash: string;
          used: boolean;
          expiresAt: string;
        };

        if (ch.used) throw new Error('CHALLENGE_ALREADY_USED');
        if (ch.uid !== ctx.uid || ch.miurCode !== ctx.miurCode) {
          throw new Error('CHALLENGE_MISMATCH');
        }
        if (ch.uaHash !== uaHash) throw new Error('CHALLENGE_UA_MISMATCH');
        if (new Date(ch.expiresAt).getTime() <= nowMs) {
          throw new Error('CHALLENGE_EXPIRED');
        }

        // Mix server CSPRNG + single-use serverNonce + client mouse motion SHA-256 + identity
        const serverEntropy = crypto.randomBytes(32);
        const mixedHash = crypto
          .createHash('sha512')
          .update(serverEntropy)
          .update(ch.serverNonce)
          .update(data.motionDigestHex.toLowerCase())
          .update(`${ctx.uid}|${ctx.miurCode}|${sessionId}|${data.sampleCount}|${Math.round(data.pathLengthPx)}`)
          .digest();

        const secretPart = mixedHash.subarray(0, 16).toString('hex');
        const passCode = deriveHumanPassFromEntropy(mixedHash.subarray(16, 48));
        const passCodeHint = `PASS-••••-${passCode.slice(-4)}`;

        const passToken = signCommitteePassToken({
          sessionId,
          uid: ctx.uid,
          miurCode: ctx.miurCode,
          expiresAt,
          secretPart,
        });

        const tokenHash = hashPassToken(passToken);
        const entropyBits = Math.min(
          512,
          256 + Math.min(128, Math.round(data.sampleCount * 1.4 + data.directionChanges * 3))
        );

        // Atomically burn challenge and persist hashed session
        tx.update(challengeRef, { used: true, consumedAt: nowIso });
        tx.set(sessionRef, {
          id: sessionId,
          uid: ctx.uid,
          miurCode: ctx.miurCode,
          tokenHash,
          passCodeHint,
          uaHash,
          entropyBits,
          revoked: false,
          createdAt: nowIso,
          expiresAt,
        });

        return {
          sessionId,
          passCode,
          passCodeHint,
          passToken,
          expiresAt,
          entropyBits,
        };
      });

      return NextResponse.json({ success: true, ...minted }, { status: 201, headers: rl.headers });
    }

    // -----------------------------------------------------------------------
    // 3. REVOKE ACTIVE PASS SESSION IMMEDIATELY
    // -----------------------------------------------------------------------
    const rawHeader = (req.headers.get(COMMITTEE_PASS_HEADER) || '').trim();
    const headerSessionId = rawHeader.split('.')[0] || '';
    const targetSessionId = data.sessionId || headerSessionId;

    if (targetSessionId && /^cps-[0-9a-zA-Z_-]{8,64}$/.test(targetSessionId)) {
      const ref = adminDb.collection('campus_committee_sessions').doc(targetSessionId);
      const snap = await ref.get();
      if (snap.exists) {
        const doc = snap.data() as { uid?: string; miurCode?: string };
        if (doc.uid === ctx.uid && doc.miurCode === ctx.miurCode) {
          await ref.update({ revoked: true, revokedAt: nowIso });
        }
      }
    }

    return NextResponse.json(
      { success: true, revoked: true, auditCode: generateCSPRNGCode('LOCK', 1) },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'CHALLENGE_NOT_FOUND' || msg === 'CHALLENGE_EXPIRED') {
      return NextResponse.json(
        { error: 'Sfida di sblocco scaduta. Riprova il movimento sul pad.' },
        { status: 400, headers: rl.headers }
      );
    }
    if (msg === 'CHALLENGE_ALREADY_USED') {
      return NextResponse.json(
        { error: 'Sfida già utilizzata (protezione anti-replay attiva). Avvia un nuovo sblocco.' },
        { status: 409, headers: rl.headers }
      );
    }
    if (msg === 'CHALLENGE_MISMATCH' || msg === 'CHALLENGE_UA_MISMATCH') {
      return NextResponse.json(
        { error: 'Verifica identità o dispositivo non corrispondente.' },
        { status: 403, headers: rl.headers }
      );
    }
    return handleCampusApiError(error, rl.headers);
  }
}

/**
 * GET /api/campus/pass
 * Checks if the caller currently holds a valid active collaborator Pass.
 */
export async function GET(req: NextRequest) {
  const rl = checkRateLimit({
    req,
    bucket: 'campus-pass-check',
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

    if (!ctx.isCommittee) {
      return NextResponse.json(
        { isCommittee: false, passActive: false },
        { headers: rl.headers }
      );
    }

    const verified = await verifyCommitteePassHeader(req, ctx);
    return NextResponse.json(
      {
        isCommittee: true,
        passActive: verified.valid,
        session: verified.valid ? verified.session : null,
      },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    return handleCampusApiError(error, rl.headers);
  }
}
