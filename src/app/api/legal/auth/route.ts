import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { checkRateLimit } from '@/lib/rateLimit';

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const bufA = sha256Buffer(a);
  const bufB = sha256Buffer(b);
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashWithScrypt(password: string, saltHex?: string): { saltHex: string; hashHex: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return {
    saltHex: salt,
    hashHex: derived.toString('hex'),
  };
}

function verifyScrypt(password: string, saltHex: string, expectedHashHex: string): boolean {
  if (!/^[a-f0-9]{32,64}$/i.test(saltHex) || !/^[a-f0-9]{128}$/i.test(expectedHashHex)) {
    return false;
  }
  const derived = crypto.scryptSync(password, saltHex, 64, { N: 16384, r: 8, p: 1 });
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Stateless, 100% serverless-safe admin password verification & scrypt hashing API.
 * - Priority 1: process.env.LEGAL_ADMIN_PASSWORD (ideal for Vercel / Cloud Run production).
 * - Priority 2: Firestore-persisted scrypt salt+hash created via first-run setup (zero local disk files).
 */
export async function GET() {
  const envConfigured = Boolean(
    process.env.LEGAL_ADMIN_PASSWORD && process.env.LEGAL_ADMIN_PASSWORD.trim().length > 0
  );
  return NextResponse.json({ envConfigured });
}

export async function POST(request: Request) {
  const rl = checkRateLimit({
    req: request,
    bucket: 'legal-auth',
    maxRequests: 10,
    windowMs: 5 * 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Troppi tentativi. Riprova tra ${rl.retryAfterSeconds} secondi.` },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const body = (await request.json()) as {
      action?: 'hash-setup' | 'verify';
      password?: unknown;
      saltHex?: unknown;
      hashHex?: unknown;
    };

    const action = body.action;
    const password = typeof body.password === 'string' ? body.password : '';

    if (action === 'hash-setup') {
      if (password.trim().length < 8 || password.length > 128) {
        return NextResponse.json(
          { ok: false, error: 'La password amministratore deve avere tra 8 e 128 caratteri.' },
          { status: 400 }
        );
      }

      const { saltHex, hashHex } = hashWithScrypt(password);
      return NextResponse.json({
        ok: true,
        algorithm: 'scrypt',
        saltHex,
        hashHex,
      });
    }

    if (action === 'verify') {
      if (!password) {
        return NextResponse.json(
          { ok: false, error: 'Inserisci la password amministratore.' },
          { status: 400 }
        );
      }

      const envPass = process.env.LEGAL_ADMIN_PASSWORD?.trim();
      if (envPass && envPass.length > 0) {
        const match = timingSafeCompareStrings(password, envPass);
        if (!match) {
          return NextResponse.json(
            { ok: false, error: 'Password amministratore non corretta.' },
            { status: 401 }
          );
        }
        return NextResponse.json({ ok: true, source: 'env' });
      }

      const saltHex = typeof body.saltHex === 'string' ? body.saltHex : '';
      const hashHex = typeof body.hashHex === 'string' ? body.hashHex : '';

      if (!saltHex || !hashHex) {
        return NextResponse.json(
          { ok: false, error: 'Nessuna password amministratore configurata. Completa il setup iniziale.' },
          { status: 400 }
        );
      }

      const valid = verifyScrypt(password, saltHex, hashHex);
      if (!valid) {
        return NextResponse.json(
          { ok: false, error: 'Password amministratore non corretta.' },
          { status: 401 }
        );
      }

      return NextResponse.json({ ok: true, source: 'firestore' });
    }

    return NextResponse.json({ ok: false, error: 'Azione non valida.' }, { status: 400 });
  } catch {
    return NextResponse.json({ ok: false, error: 'Richiesta non valida.' }, { status: 400 });
  }
}
