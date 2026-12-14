'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  MailCheck,
  ShieldAlert,
} from 'lucide-react';
import {
  auth,
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from '@/lib/firebase';
import { sendQuantalyPasswordResetEmail } from '@/services/authEmailService';
import { APP_LOGO_PATH } from '@/config/defaults';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';

type ActionStatus =
  | 'loading'
  | 'verify-success'
  | 'email-changed'
  | 'recover-success'
  | 'reset-form'
  | 'reset-success'
  | 'error';

function AuthActionContent() {
  const searchParams = useSearchParams();
  const mode = searchParams.get('mode') || '';
  const oobCode = searchParams.get('oobCode') || '';

  const [status, setStatus] = useState<ActionStatus>('loading');
  const [targetEmail, setTargetEmail] = useState<string>('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetSentAfterRecover, setResetSentAfterRecover] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    let active = true;

    async function processAction() {
      if (!mode || !oobCode) {
        if (active) {
          setErrorMsg('Link di verifica non valido o incompleto.');
          setStatus('error');
        }
        return;
      }

      try {
        if (mode === 'verifyEmail') {
          await applyActionCode(auth, oobCode);
          if (auth.currentUser) {
            await auth.currentUser.reload().catch(() => undefined);
          }
          if (active) setStatus('verify-success');
          return;
        }

        if (mode === 'verifyAndChangeEmail') {
          const info = await checkActionCode(auth, oobCode).catch(() => null);
          await applyActionCode(auth, oobCode);
          if (auth.currentUser) {
            await auth.currentUser.reload().catch(() => undefined);
          }
          if (active) {
            setTargetEmail(info?.data?.email || '');
            setStatus('email-changed');
          }
          return;
        }

        if (mode === 'recoverEmail') {
          const info = await checkActionCode(auth, oobCode);
          const restoredEmail = info.data.email || '';
          await applyActionCode(auth, oobCode);
          if (active) {
            setTargetEmail(restoredEmail);
            setStatus('recover-success');
          }
          return;
        }

        if (mode === 'resetPassword') {
          const emailForReset = await verifyPasswordResetCode(auth, oobCode);
          if (active) {
            setTargetEmail(emailForReset);
            setStatus('reset-form');
          }
          return;
        }

        if (active) {
          setErrorMsg('Azione di sicurezza non riconosciuta.');
          setStatus('error');
        }
      } catch (err: unknown) {
        const fbErr = err as { code?: string; message?: string };
        if (!active) return;
        if (fbErr.code === 'auth/expired-action-code') {
          setErrorMsg('Questo link è scaduto. Richiedi una nuova email da Quantaly.');
        } else if (fbErr.code === 'auth/invalid-action-code') {
          setErrorMsg(
            'Questo link non è valido oppure è già stato utilizzato in precedenza.'
          );
        } else {
          setErrorMsg(fbErr.message || 'Impossibile completare la verifica richiesta.');
        }
        setStatus('error');
      }
    }

    void processAction();
    return () => {
      active = false;
    };
  }, [mode, oobCode]);

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (newPassword.length < 6) {
      setErrorMsg('La nuova password deve contenere almeno 6 caratteri.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Le due password non coincidono.');
      return;
    }

    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);
      setStatus('reset-success');
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      if (fbErr.code === 'auth/weak-password') {
        setErrorMsg('Scegli una password più sicura (almeno 6 caratteri).');
      } else if (fbErr.code === 'auth/expired-action-code') {
        setErrorMsg('Il link di reimpostazione è scaduto. Richiedine uno nuovo.');
      } else {
        setErrorMsg(fbErr.message || 'Errore durante l’aggiornamento della password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetAfterRecover = async () => {
    if (!targetEmail) return;
    setSubmitting(true);
    try {
      await sendQuantalyPasswordResetEmail(targetEmail);
      setResetSentAfterRecover(true);
    } catch {
      setErrorMsg('Impossibile inviare il link di sicurezza in questo momento.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="q-shell-canvas min-h-screen bg-[#000000] text-[#F5F5F7] flex flex-col items-center justify-center p-5">
      <div className="q-card-elevated relative overflow-hidden w-full max-w-md rounded-3xl p-6 sm:p-8 space-y-6">
        <AuroraBackdrop variant="header" />

        {/* Brand Header */}
        <div className="relative z-10 flex flex-col items-center text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl overflow-hidden border border-white/[0.12] bg-[#050506] p-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={APP_LOGO_PATH}
              alt="Quantaly"
              className="w-full h-full rounded-xl object-cover"
            />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
            Sicurezza Account Quantaly
          </span>
        </div>

        {/* Dynamic Status Content */}
        <div className="relative z-10 space-y-5">
          {status === 'loading' && (
            <div className="py-6 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-[#FF6B2B] animate-spin mx-auto" />
              <p className="text-sm text-[#C7C7CC]">Verifica del link di sicurezza in corso...</p>
            </div>
          )}

          {status === 'verify-success' && (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 mx-auto flex items-center justify-center">
                <MailCheck className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">
                  Email verificata
                </h1>
                <p className="text-sm text-[#C7C7CC] leading-relaxed">
                  Il tuo indirizzo email è stato confermato con successo. Ora puoi tornare su
                  Quantaly con il tuo account protetto.
                </p>
              </div>
              <Link
                href="/"
                className="w-full min-h-[46px] rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Vai a Quantaly</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}

          {status === 'email-changed' && (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">
                  Indirizzo email aggiornato
                </h1>
                <p className="text-sm text-[#C7C7CC] leading-relaxed">
                  {targetEmail ? (
                    <>
                      La tua nuova email{' '}
                      <strong className="text-[#F5F5F7]">{targetEmail}</strong> è ora attiva sul
                      tuo profilo Quantaly.
                    </>
                  ) : (
                    'Il tuo nuovo indirizzo email è ora verificato e attivo.'
                  )}
                </p>
              </div>
              <Link
                href="/?auth=login"
                className="w-full min-h-[46px] rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Accedi con la nuova email</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}

          {status === 'recover-success' && (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-400 mx-auto flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">
                  Email ripristinata
                </h1>
                <p className="text-sm text-[#C7C7CC] leading-relaxed">
                  Abbiamo ripristinato l’indirizzo{' '}
                  <strong className="text-[#F5F5F7]">{targetEmail}</strong>. Se non sei stato tu a
                  modificarlo, ti consigliamo di reimpostare subito la password.
                </p>
              </div>
              {resetSentAfterRecover ? (
                <p className="text-xs text-emerald-400 bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3">
                  Ti abbiamo inviato un’email per scegliere una nuova password sicura.
                </p>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSendResetAfterRecover()}
                  className="w-full min-h-[46px] rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Reimposta anche la password</span>
                </button>
              )}
              <Link
                href="/?auth=login"
                className="block text-xs font-medium text-[#9A9DA6] hover:text-[#F5F5F7] transition-colors"
              >
                Torna all’accesso
              </Link>
            </div>
          )}

          {status === 'reset-form' && (
            <form onSubmit={handleConfirmPasswordReset} className="space-y-4">
              <div className="text-center space-y-1">
                <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">
                  Scegli una nuova password
                </h1>
                <p className="text-xs text-[#9A9DA6]">
                  Account: <strong className="text-[#F5F5F7]">{targetEmail}</strong>
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/35 text-rose-200 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C7C7CC]">Nuova password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B6E77] absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Almeno 6 caratteri"
                    className="w-full bg-[#050506] border border-white/[0.1] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-[#F5F5F7] placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C7C7CC]">Conferma password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B6E77] absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ripeti la nuova password"
                    className="w-full bg-[#050506] border border-white/[0.1] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-[#F5F5F7] placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <span>{submitting ? 'Salvataggio...' : 'Salva nuova password'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {status === 'reset-success' && (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">
                  Password aggiornata
                </h1>
                <p className="text-sm text-[#C7C7CC] leading-relaxed">
                  La tua nuova password è attiva. Ora puoi accedere a Quantaly con le tue nuove
                  credenziali.
                </p>
              </div>
              <Link
                href="/?auth=login"
                className="w-full min-h-[46px] rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Accedi a Quantaly</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}

          {status === 'error' && (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 mx-auto flex items-center justify-center">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">
                  Link non valido o scaduto
                </h1>
                <p className="text-sm text-[#C7C7CC] leading-relaxed">{errorMsg}</p>
              </div>
              <Link
                href="/?auth=login"
                className="w-full min-h-[46px] rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Torna a Quantaly</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AuthActionPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#000000] flex items-center justify-center">
          <Loader2 className="w-7 h-7 text-[#FF6B2B] animate-spin" />
        </div>
      }
    >
      <AuthActionContent />
    </Suspense>
  );
}
