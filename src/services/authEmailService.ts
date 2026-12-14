'use client';

import type { User } from 'firebase/auth';
import {
  auth,
  getAuthActionCodeSettings,
  getFirebaseAuthHeaders,
  sendEmailVerification,
  sendPasswordResetEmail,
  verifyBeforeUpdateEmail,
} from '@/lib/firebase';

interface AuthEmailApiResponse {
  ok?: boolean;
  fallbackToClient?: boolean;
  provider?: string;
  error?: string;
}

async function tryServerAuthEmail(
  payload: Record<string, unknown>,
  withBearer: boolean
): Promise<AuthEmailApiResponse> {
  try {
    const headers = withBearer
      ? await getFirebaseAuthHeaders()
      : { 'Content-Type': 'application/json' };
    const res = await fetch('/api/auth/email', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as AuthEmailApiResponse;
    if (!res.ok && !data.fallbackToClient) {
      throw new Error(data.error || 'Impossibile inviare l’email in questo momento.');
    }
    return data;
  } catch (err) {
    // Only rethrow explicit server validation/conflict/rate-limit errors
    if (err instanceof Error && err.message && !err.message.includes('Failed to fetch')) {
      throw err;
    }
    return { ok: false, fallbackToClient: true };
  }
}

export async function sendQuantalyVerificationEmail(
  fbUser: User,
  displayName?: string
): Promise<'custom-server' | 'firebase-default'> {
  const serverRes = await tryServerAuthEmail(
    { type: 'verifyEmail', displayName: displayName || fbUser.displayName || undefined },
    true
  );
  if (serverRes.ok) return 'custom-server';

  await sendEmailVerification(fbUser, getAuthActionCodeSettings('/'));
  return 'firebase-default';
}

export async function sendQuantalyPasswordResetEmail(
  email: string
): Promise<'custom-server' | 'firebase-default'> {
  const trimmed = email.trim();
  const serverRes = await tryServerAuthEmail({ type: 'resetPassword', email: trimmed }, false);
  if (serverRes.ok) return 'custom-server';

  await sendPasswordResetEmail(auth, trimmed, getAuthActionCodeSettings('/?auth=login'));
  return 'firebase-default';
}

export async function sendQuantalyChangeEmail(
  fbUser: User,
  newEmail: string,
  displayName?: string
): Promise<'custom-server' | 'firebase-default'> {
  const trimmed = newEmail.trim();
  const serverRes = await tryServerAuthEmail(
    {
      type: 'changeEmail',
      newEmail: trimmed,
      displayName: displayName || fbUser.displayName || undefined,
    },
    true
  );
  if (serverRes.ok) return 'custom-server';

  await verifyBeforeUpdateEmail(fbUser, trimmed, getAuthActionCodeSettings('/?auth=login'));
  return 'firebase-default';
}
