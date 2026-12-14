import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getAdminAuth,
  isAdminCredentialError,
  isAdminFirestoreConfigured,
  verifyFirebaseIdToken,
} from '@/lib/firebaseAdmin';
import { renderQuantalyAuthEmail, type AuthEmailKind } from '@/lib/authEmailTemplates';

export const runtime = 'nodejs';

const requestSchema = z.object({
  type: z.enum(['verifyEmail', 'resetPassword', 'changeEmail']),
  email: z.string().trim().email().max(254).optional(),
  newEmail: z.string().trim().email().max(254).optional(),
  displayName: z.string().trim().max(64).optional(),
});

// Simple sliding-window rate limiter per IP + action (max 5 requests / 15 min)
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entries = (rateBuckets.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (entries.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(key, entries);
    return true;
  }
  entries.push(now);
  rateBuckets.set(key, entries);
  return false;
}

function resolveSafeAppOrigin(request: Request): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(configured)) {
    return configured;
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || request.headers.get('host')?.trim() || '';
  const protoHeader = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const proto =
    protoHeader === 'http' || protoHeader === 'https'
      ? protoHeader
      : host.startsWith('localhost') || host.startsWith('127.0.0.1')
        ? 'http'
        : 'https';

  if (host && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(host)) {
    return `${proto}://${host}`;
  }

  return 'https://quantaly-official.vercel.app';
}

/**
 * Rewrites Firebase's generated action link (`https://<project>.firebaseapp.com/__/auth/action?...`)
 * so users land directly on Quantaly's own `/auth/action` page with the exact valid `oobCode`.
 */
function rewriteToQuantalyActionUrl(firebaseLink: string, appOrigin: string): string {
  const parsed = new URL(firebaseLink);
  const mode = parsed.searchParams.get('mode') || '';
  const oobCode = parsed.searchParams.get('oobCode') || '';
  if (!mode || !oobCode) {
    return firebaseLink;
  }
  const dest = new URL('/auth/action', appOrigin);
  dest.searchParams.set('mode', mode);
  dest.searchParams.set('oobCode', oobCode);
  return dest.toString();
}

interface EmailSenderConfig {
  provider: 'brevo' | 'resend';
  apiKey: string;
  fromEmail: string;
  fromName: string;
}

function getEmailProviderConfig(): EmailSenderConfig | null {
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const rawFrom = process.env.AUTH_EMAIL_FROM?.trim() || '';

  // Support either "Quantaly <email@domain.com>" or plain "email@domain.com"
  let fromName = 'Quantaly';
  let fromEmail = rawFrom;
  const match = rawFrom.match(/^(.+?)\s*<([^>]+)>$/);
  if (match) {
    fromName = match[1].trim() || 'Quantaly';
    fromEmail = match[2].trim();
  }

  if (brevoKey && fromEmail) {
    return { provider: 'brevo', apiKey: brevoKey, fromEmail, fromName };
  }
  if (resendKey) {
    return {
      provider: 'resend',
      apiKey: resendKey,
      fromEmail: fromEmail || 'onboarding@resend.dev',
      fromName,
    };
  }
  return null;
}

async function sendViaEmailProvider(
  cfg: EmailSenderConfig,
  payload: { toEmail: string; toName?: string; subject: string; html: string; text: string }
): Promise<{ ok: boolean; error?: string }> {
  if (cfg.provider === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': cfg.apiKey,
      },
      body: JSON.stringify({
        sender: { name: cfg.fromName, email: cfg.fromEmail },
        to: [{ email: payload.toEmail, ...(payload.toName ? { name: payload.toName } : {}) }],
        subject: payload.subject,
        htmlContent: payload.html,
        textContent: payload.text,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { ok: false, error: `Brevo ${res.status}: ${errText.slice(0, 180)}` };
    }
    return { ok: true };
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      from: `${cfg.fromName} <${cfg.fromEmail}>`,
      to: [payload.toEmail],
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return { ok: false, error: `Resend ${res.status}: ${errText.slice(0, 180)}` };
  }
  return { ok: true };
}

export async function GET() {
  const providerCfg = getEmailProviderConfig();
  const hasAdminCreds = isAdminFirestoreConfigured();
  const hasBrevoKey = Boolean(process.env.BREVO_API_KEY?.trim());
  const hasResendKey = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasFrom = Boolean(process.env.AUTH_EMAIL_FROM?.trim());

  const missing: string[] = [];
  if (!hasBrevoKey && !hasResendKey) missing.push('BREVO_API_KEY');
  if (hasBrevoKey && !hasFrom) missing.push('AUTH_EMAIL_FROM');
  if (!hasAdminCreds) missing.push('FIREBASE_SERVICE_ACCOUNT_KEY');

  return NextResponse.json(
    {
      configured: Boolean(providerCfg && hasAdminCreds),
      provider: providerCfg && hasAdminCreds ? providerCfg.provider : 'firebase-default',
      missing,
    },
    { status: 200 }
  );
}

export async function POST(request: Request) {
  const providerCfg = getEmailProviderConfig();

  // If custom server email provider or Firebase Admin credentials aren't configured yet,
  // instruct client to gracefully use Firebase's built-in sender (zero errors, zero downtime).
  if (!providerCfg || !isAdminFirestoreConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        fallbackToClient: true,
        reason: 'CUSTOM_EMAIL_PROVIDER_NOT_CONFIGURED',
      },
      { status: 200 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Richiesta JSON non valida.' }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Parametri email non validi.' },
      { status: 400 }
    );
  }

  const { type, email, newEmail, displayName } = parsed.data;
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    'unknown';

  if (isRateLimited(`${clientIp}:${type}`)) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Troppi invii ravvicinati. Attendi qualche minuto e riprova.',
      },
      { status: 429 }
    );
  }

  const appOrigin = resolveSafeAppOrigin(request);
  const adminAuth = getAdminAuth();

  try {
    let recipientEmail = '';
    let recipientName = displayName;
    let firebaseGeneratedLink = '';

    if (type === 'verifyEmail') {
      const authResult = await verifyFirebaseIdToken(request);
      if (!authResult.ok) return authResult.response;
      if (!authResult.user.email) {
        return NextResponse.json(
          { ok: false, error: 'Nessun indirizzo email collegato all’account.' },
          { status: 400 }
        );
      }
      recipientEmail = authResult.user.email;
      recipientName = recipientName || authResult.user.name;
      firebaseGeneratedLink = await adminAuth.generateEmailVerificationLink(recipientEmail, {
        url: `${appOrigin}/`,
      });
    } else if (type === 'changeEmail') {
      const authResult = await verifyFirebaseIdToken(request);
      if (!authResult.ok) return authResult.response;
      if (!authResult.user.email || !newEmail) {
        return NextResponse.json(
          { ok: false, error: 'Inserisci un nuovo indirizzo email valido.' },
          { status: 400 }
        );
      }
      if (newEmail.toLowerCase() === authResult.user.email.toLowerCase()) {
        return NextResponse.json(
          { ok: false, error: 'Il nuovo indirizzo email coincide con quello attuale.' },
          { status: 400 }
        );
      }
      recipientEmail = newEmail.toLowerCase();
      recipientName = recipientName || authResult.user.name;
      firebaseGeneratedLink = await adminAuth.generateVerifyAndChangeEmailLink(
        authResult.user.email,
        recipientEmail,
        { url: `${appOrigin}/?auth=login` }
      );
    } else {
      // resetPassword (public endpoint — anti-enumeration enforced)
      if (!email) {
        return NextResponse.json(
          { ok: false, error: 'Inserisci il tuo indirizzo email.' },
          { status: 400 }
        );
      }
      recipientEmail = email.toLowerCase();
      if (isRateLimited(`email:${recipientEmail}:reset`)) {
        return NextResponse.json(
          { ok: true, provider: providerCfg.provider },
          { status: 200 }
        );
      }
      try {
        firebaseGeneratedLink = await adminAuth.generatePasswordResetLink(recipientEmail, {
          url: `${appOrigin}/?auth=login`,
        });
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        // Prevent account enumeration: silently succeed if account does not exist
        if (code === 'auth/user-not-found') {
          return NextResponse.json(
            { ok: true, provider: providerCfg.provider },
            { status: 200 }
          );
        }
        throw err;
      }
    }

    const brandedActionUrl = rewriteToQuantalyActionUrl(firebaseGeneratedLink, appOrigin);
    const rendered = renderQuantalyAuthEmail({
      kind: type as AuthEmailKind,
      actionUrl: brandedActionUrl,
      displayName: recipientName,
      targetEmail: recipientEmail,
      appOrigin,
    });

    const delivery = await sendViaEmailProvider(providerCfg, {
      toEmail: recipientEmail,
      toName: recipientName,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    if (!delivery.ok) {
      console.warn('[Quantaly Auth Email] Provider delivery failed:', delivery.error);
      return NextResponse.json(
        { ok: false, fallbackToClient: true, reason: 'PROVIDER_DELIVERY_FAILED' },
        { status: 200 }
      );
    }

    return NextResponse.json({ ok: true, provider: providerCfg.provider }, { status: 200 });
  } catch (err: unknown) {
    if (isAdminCredentialError(err)) {
      return NextResponse.json(
        { ok: false, fallbackToClient: true, reason: 'ADMIN_CREDENTIALS_UNAVAILABLE' },
        { status: 200 }
      );
    }
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-exists') {
      return NextResponse.json(
        { ok: false, error: 'Questo indirizzo email è già collegato a un altro account.' },
        { status: 409 }
      );
    }
    console.warn('[Quantaly Auth Email] Falling back to client SDK:', err);
    return NextResponse.json(
      { ok: false, fallbackToClient: true, reason: 'SERVER_ACTION_LINK_ERROR' },
      { status: 200 }
    );
  }
}
