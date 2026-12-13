import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import {
  getAdminDb,
  isAdminCredentialError,
  isAdminFirestoreConfigured,
  verifyFirebaseIdToken,
} from '@/lib/firebaseAdmin';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Ephemeral per-process 256-bit fallback key if AWARDS_MATCH_SECRET is not set in env
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

function getMatchSecretKey(): Buffer {
  const envSecret = process.env.AWARDS_MATCH_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret, 'utf8').digest();
  }
  return EPHEMERAL_FALLBACK_KEY;
}

// Replay protection cache (prevents submitting the same signed matchToken twice)
const consumedMatchIds = new Map<string, number>();

function pruneConsumedMatches() {
  const cutoff = Date.now() - 10 * 60_000;
  for (const [id, ts] of consumedMatchIds.entries()) {
    if (ts < cutoff) consumedMatchIds.delete(id);
  }
}

interface SignedMatchPayload {
  matchId: string;
  uid: string;
  issuedAt: number;
  expectedAnswers: number[];
  questionIds: string[];
}

function sealMatchToken(payload: SignedMatchPayload): string {
  const key = getMatchSecretKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function openMatchToken(token: string): SignedMatchPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = crypto.createDecipheriv('aes-256-gcm', getMatchSecretKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted) as Partial<SignedMatchPayload>;
    if (
      typeof parsed.matchId !== 'string' ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.issuedAt !== 'number' ||
      !Array.isArray(parsed.expectedAnswers) ||
      !Array.isArray(parsed.questionIds)
    ) {
      return null;
    }
    return parsed as SignedMatchPayload;
  } catch {
    return null;
  }
}

const wallActionSchema = z.object({
  action: z.enum(['get_stem_pack', 'drop_the_wall']),
  squadId: z.string().max(128).optional(),
  displayName: z.string().max(120).optional(),
  schoolName: z.string().max(160).optional(),
  matchToken: z.string().max(2048).optional(),
  answers: z.array(z.number().int().min(-1).max(3)).max(10).optional(),
  violations: z.number().int().min(0).max(20).optional(),
});

interface InternalStemQuestion {
  id: string;
  category: string;
  question: string;
  options: string[];
  correctOption: number;
}

const STEM_QUESTIONS: InternalStemQuestion[] = [
  {
    id: 'stem-1',
    category: 'Elettronica',
    question:
      'In un circuito LC ideale con L = 2 mH e C = 5 uF, qual è la frequenza di risonanza f0 approssimata?',
    options: ['1591 Hz', '3183 Hz', '5000 Hz', '1000 Hz'],
    correctOption: 0,
  },
  {
    id: 'stem-2',
    category: 'Informatica',
    question:
      'Un algoritmo di ricerca binaria su un array ordinato di 1024 elementi esegue al massimo quanti confronti?',
    options: ['10 confronti', '1024 confronti', '512 confronti', '20 confronti'],
    correctOption: 0,
  },
  {
    id: 'stem-3',
    category: 'Fisica',
    question:
      'Qual è il modulo della forza di Lorentz agente su una carica q che si muove a velocità v perpendicolare a un campo magnetico B?',
    options: ['F = q * v * B', 'F = q * v / B', 'F = m * a^2', 'F = I * L'],
    correctOption: 0,
  },
  {
    id: 'stem-4',
    category: 'Matematica',
    question: 'Qual è la derivata prima della funzione f(x) = ln(3x^2 + 1)?',
    options: ['6x / (3x^2 + 1)', '1 / (3x^2 + 1)', '3x / (3x^2 + 1)', '6x * ln(3x^2 + 1)'],
    correctOption: 0,
  },
  {
    id: 'stem-5',
    category: 'Logica & Sistemi',
    question:
      'In algebra booleana, secondo le leggi di De Morgan, a cosa equivale NOT (A AND B)?',
    options: ['(NOT A) OR (NOT B)', '(NOT A) AND (NOT B)', 'A XOR B', 'A OR (NOT B)'],
    correctOption: 0,
  },
  {
    id: 'stem-6',
    category: 'Chimica',
    question:
      'Qual è il pH di una soluzione acquosa di acido cloridrico (acido forte) a concentrazione 0.001 M?',
    options: ['pH 3', 'pH 1', 'pH 11', 'pH 7'],
    correctOption: 0,
  },
  {
    id: 'stem-7',
    category: 'Algoritmi',
    question:
      'Qual è la complessità temporale nel caso peggiore dell’algoritmo Merge Sort su n elementi?',
    options: ['O(n log n)', 'O(n^2)', 'O(log n)', 'O(n)'],
    correctOption: 0,
  },
];

function shuffleOptions(q: InternalStemQuestion): InternalStemQuestion {
  const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctOption }));
  for (let i = indexed.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
  }
  return {
    ...q,
    options: indexed.map((item) => item.text),
    correctOption: indexed.findIndex((item) => item.isCorrect),
  };
}

/**
 * Authenticated GET /api/awards/wall — returns authoritative top-20 Awards leaderboard.
 */
export async function GET(req: NextRequest) {
  const authResult = await verifyFirebaseIdToken(req);
  if (!authResult.ok) return authResult.response;
  const { user: authUser } = authResult;

  const rl = checkRateLimit({
    req,
    bucket: 'awards-wall-read',
    maxRequests: 60,
    windowMs: 60_000,
    identity: authUser.uid,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste classifica. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  if (!isAdminFirestoreConfigured()) {
    return NextResponse.json(
      { leaderboard: [], serverVerified: true, adminConfigured: false },
      { headers: rl.headers }
    );
  }

  try {
    const snap = await getAdminDb()
      .collection('awards_leaderboard')
      .orderBy('totalAwardsQnt', 'desc')
      .limit(20)
      .get();
    const leaderboard = snap.docs.map((d) => d.data());
    return NextResponse.json(
      { leaderboard, serverVerified: true, adminConfigured: true },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    if (isAdminCredentialError(error)) {
      return NextResponse.json(
        { leaderboard: [], serverVerified: true, adminConfigured: false },
        { headers: rl.headers }
      );
    }
    const message = error instanceof Error ? error.message : 'Errore lettura classifica';
    return NextResponse.json({ error: message }, { status: 500, headers: rl.headers });
  }
}

/**
 * Authenticated POST /api/awards/wall (Quantaly v3.1 Server-Authoritative)
 * - Cryptographically verifies Firebase ID Token (Zero Trust on client UID).
 * - Seals matchToken with AES-256-GCM bound strictly to authUser.uid.
 * - On `drop_the_wall`, grades answers server-side and atomically persists:
 *   `users/{uid}/awards/{awardId}`, `users/{uid}.qntTokens`, `users/{uid}/transactions/{txId}`,
 *   and `awards_leaderboard/{uid}` (updating `bestScore` only if new score beats previous record).
 */
export async function POST(req: NextRequest) {
  const authResult = await verifyFirebaseIdToken(req);
  if (!authResult.ok) return authResult.response;
  const { user: authUser } = authResult;

  const rl = checkRateLimit({
    req,
    bucket: 'awards-wall',
    maxRequests: 30,
    windowMs: 5 * 60_000,
    identity: authUser.uid,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Troppe richieste Awards. Riprova tra ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const rawBody = await req.json();
    const parsed = wallActionSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Azione non valida', details: parsed.error.flatten() },
        { status: 400, headers: rl.headers }
      );
    }

    const { action, matchToken, answers, violations = 0, displayName, schoolName } = parsed.data;

    if (action === 'get_stem_pack') {
      const pool = [...STEM_QUESTIONS];
      for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = crypto.randomInt(0, i + 1);
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const shuffledPack = pool.slice(0, 5).map(shuffleOptions);
      const matchId = crypto.randomUUID();
      const sealedToken = sealMatchToken({
        matchId,
        uid: authUser.uid,
        issuedAt: Date.now(),
        expectedAnswers: shuffledPack.map((q) => q.correctOption),
        questionIds: shuffledPack.map((q) => q.id),
      });

      const publicQuestions = shuffledPack.map(({ id, category, question, options }) => ({
        id,
        category,
        question,
        options,
      }));

      return NextResponse.json(
        {
          matchId,
          matchToken: sealedToken,
          questions: publicQuestions,
          maxDurationSeconds: 90,
        },
        { headers: rl.headers }
      );
    }

    // action === 'drop_the_wall' (100% Server-Authoritative Grading + Anti-Replay + Admin SDK Persistence)
    if (!matchToken || !Array.isArray(answers)) {
      return NextResponse.json(
        { error: 'Sessione di sfida non valida o mancante (matchToken richiesto).' },
        { status: 400, headers: rl.headers }
      );
    }

    const match = openMatchToken(matchToken);
    if (!match) {
      return NextResponse.json(
        { error: 'Firma crittografica della sfida non valida o manomessa.' },
        { status: 403, headers: rl.headers }
      );
    }

    if (match.uid !== authUser.uid) {
      return NextResponse.json(
        { error: 'Questo matchToken appartiene a un altro account.' },
        { status: 403, headers: rl.headers }
      );
    }

    pruneConsumedMatches();
    if (consumedMatchIds.has(match.matchId)) {
      return NextResponse.json(
        { error: 'Questa sfida è già stata riscattata (protezione anti-replay attiva).' },
        { status: 409, headers: rl.headers }
      );
    }

    const elapsedMs = Date.now() - match.issuedAt;
    if (elapsedMs > 120_000) {
      return NextResponse.json(
        { error: 'Tempo massimo della sfida scaduto lato server (oltre 120s).' },
        { status: 408, headers: rl.headers }
      );
    }

    consumedMatchIds.set(match.matchId, Date.now());

    // Grade answers purely server-side
    let correctCount = 0;
    const totalQuestions = match.expectedAnswers.length;
    for (let i = 0; i < totalQuestions; i += 1) {
      if (answers[i] === match.expectedAnswers[i]) {
        correctCount += 1;
      }
    }

    const speedViolations = elapsedMs < 1500 && answers.length >= 5 ? 2 : 0;
    const effectiveViolations = violations + speedViolations;

    const sphereCount = Math.max(0, Math.min(5, correctCount));
    const slotMultipliers = [150, 300, 500, 300, 150];
    const penaltyFactor =
      effectiveViolations > 0 ? Math.max(0.35, 1 - effectiveViolations * 0.25) : 1;

    const spheres = Array.from({ length: sphereCount }, (_, i) => {
      const slot = crypto.randomInt(1, 6);
      const base = slotMultipliers[slot - 1];
      const multiplier = Math.round(base * penaltyFactor);
      return { id: i + 1, slot, multiplier };
    });

    const accuracy = Math.round((correctCount / Math.max(1, totalQuestions)) * 100);
    const totalBonusTokens = spheres.reduce((sum, s) => sum + s.multiplier, 0);
    const nowIso = new Date().toISOString();

    let persistedOnServer = false;
    let newBalance: number | undefined;
    let rewardTransaction: Record<string, unknown> | undefined;
    let leaderboardEntry: Record<string, unknown> | undefined;

    if (isAdminFirestoreConfigured()) {
      try {
        const adminDb = getAdminDb();
        const userRef = adminDb.collection('users').doc(authUser.uid);
        const awardId = `award-${match.matchId}`;
        const awardRef = userRef.collection('awards').doc(awardId);
        const txId = `tx-awd-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        const txRef = userRef.collection('transactions').doc(txId);
        const lbRef = adminDb.collection('awards_leaderboard').doc(authUser.uid);

        const persisted = await adminDb.runTransaction(async (tx) => {
          const [userSnap, existingAwardSnap, lbSnap] = await Promise.all([
            tx.get(userRef),
            tx.get(awardRef),
            tx.get(lbRef),
          ]);

          if (existingAwardSnap.exists) {
            throw new Error('AWARD_ALREADY_RECORDED');
          }

          const userData = userSnap.exists
            ? (userSnap.data() as {
                qntTokens?: number;
                displayName?: string;
                schoolName?: string;
              })
            : {};

          const prevBalance =
            typeof userData.qntTokens === 'number' && Number.isFinite(userData.qntTokens)
              ? userData.qntTokens
              : 250;
          const updatedBalance = prevBalance + totalBonusTokens;

          const resolvedName =
            userData.displayName || displayName || authUser.name || 'Studente Quantaly';
          const resolvedSchool = userData.schoolName || schoolName || 'Istituto Partner Quantaly';

          tx.set(awardRef, {
            matchId: match.matchId,
            spheres,
            totalBonusTokens,
            accuracy,
            correctCount,
            totalQuestions,
            violations: effectiveViolations,
            serverVerified: true,
            timestamp: nowIso,
          });

          let txPayload: Record<string, unknown> | undefined;
          if (totalBonusTokens > 0) {
            tx.set(userRef, { qntTokens: updatedBalance }, { merge: true });
            txPayload = {
              id: txId,
              type: 'credit',
              amount: totalBonusTokens,
              reason: `Quantaly Awards (${correctCount}/${totalQuestions} STEM verificati + The Wall)`,
              balanceAfter: updatedBalance,
              timestamp: nowIso,
              serverAuthoritative: true,
            };
            tx.set(txRef, txPayload);
          }

          const prevLb = lbSnap.exists
            ? (lbSnap.data() as {
                bestScore?: number;
                totalAwardsQnt?: number;
                accuracy?: number;
                matchesPlayed?: number;
                violations?: number;
              })
            : null;

          const prevBest = prevLb?.bestScore ?? 0;
          const isNewBest = totalBonusTokens > prevBest;
          const nextEntry = {
            uid: authUser.uid,
            displayName: resolvedName,
            schoolName: resolvedSchool,
            miurCode: authUser.miurCode,
            bestScore: isNewBest ? totalBonusTokens : prevBest,
            totalAwardsQnt: (prevLb?.totalAwardsQnt ?? 0) + totalBonusTokens,
            accuracy: isNewBest || !prevLb ? accuracy : (prevLb.accuracy ?? accuracy),
            matchesPlayed: (prevLb?.matchesPlayed ?? 0) + 1,
            violations: (prevLb?.violations ?? 0) + effectiveViolations,
            updatedAt: nowIso,
            serverAuthoritative: true,
          };

          // Update awards_leaderboard ONLY when record improves or first entry / totalAwardsQnt grows
          if (!prevLb || isNewBest || totalBonusTokens > 0) {
            tx.set(lbRef, nextEntry, { merge: true });
          }

          return {
            newBalance: updatedBalance,
            rewardTransaction: txPayload,
            leaderboardEntry: nextEntry,
          };
        });

        persistedOnServer = true;
        newBalance = persisted.newBalance;
        rewardTransaction = persisted.rewardTransaction;
        leaderboardEntry = persisted.leaderboardEntry;
      } catch (err) {
        if (err instanceof Error && err.message === 'AWARD_ALREADY_RECORDED') {
          return NextResponse.json(
            { error: 'Premio già accreditato per questa partita.' },
            { status: 409, headers: rl.headers }
          );
        }
        if (!isAdminCredentialError(err)) {
          throw err;
        }
      }
    }

    return NextResponse.json(
      {
        matchId: match.matchId,
        correctCount,
        totalQuestions,
        expectedAnswers: match.expectedAnswers,
        spheres,
        accuracy,
        totalBonusTokens,
        elapsedSeconds: Math.max(1, Math.round(elapsedMs / 1000)),
        serverVerified: true,
        persistedOnServer,
        ...(typeof newBalance === 'number' ? { newBalance } : {}),
        ...(rewardTransaction ? { rewardTransaction } : {}),
        ...(leaderboardEntry ? { leaderboardEntry } : {}),
        message:
          effectiveViolations > 0
            ? `The Wall verificato lato server con penalità anti-cheat (${effectiveViolations} segnalazioni).`
            : correctCount === 0
              ? 'Nessuna risposta corretta verificata dal server: 0 sfere sbloccate.'
              : persistedOnServer
                ? 'Risposte, premio $QNT e classifica certificati sul server Quantaly (Admin SDK).'
                : 'Risposte e The Wall verificati crittograficamente dal server Quantaly.',
      },
      { headers: rl.headers }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Errore calcolo The Wall';
    return NextResponse.json({ error: message }, { status: 500, headers: rl.headers });
  }
}
