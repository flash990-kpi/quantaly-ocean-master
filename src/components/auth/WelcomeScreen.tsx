'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { GoogleAuthProvider } from 'firebase/auth';
import {
  auth,
  signInWithGoogleWorkspace,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  getRedirectResult,
  setCachedAccessToken,
} from '@/lib/firebase';
import {
  sendQuantalyPasswordResetEmail,
  sendQuantalyVerificationEmail,
} from '@/services/authEmailService';
import { derivePermanentUserCode } from '@/lib/cryptoE2E';
import { normalizeClientMiurCode, userService } from '@/services/userService';
import { legalService } from '@/services/legalService';
import { APP_LOGO_PATH, DEFAULT_NEURO_SETTINGS, DEFAULT_SCHOOL_NAME } from '@/config/defaults';
import { OBSIDIAN_EASE, OBSIDIAN_FAST_TRANSITION } from '@/lib/motionConfig';
import PwaInstallButton from '@/components/pwa/PwaInstallButton';
import type { UserProfile, UserRole } from '@/types';
import {
  Mail,
  Lock,
  User,
  School,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  Building2,
} from 'lucide-react';

interface WelcomeScreenProps {
  onLoginSuccess: (user: UserProfile) => void;
  onBackToLanding?: () => void;
  initialMode?: 'login' | 'register';
}

function buildBaseProfile(
  fbUser: {
    uid: string;
    email?: string | null;
    displayName?: string | null;
    photoURL?: string | null;
  },
  fallbackEmail = '',
  overrides?: {
    displayName?: string;
    schoolName?: string;
    miurCode?: string;
    role?: UserRole;
    ageBracket?: '14_plus' | 'under_14';
    parentalConsentDeclared?: boolean;
  }
): UserProfile {
  const normalizedMiur = normalizeClientMiurCode(overrides?.miurCode);
  return {
    uid: fbUser.uid,
    userCode: derivePermanentUserCode(fbUser.uid),
    email: fbUser.email || fallbackEmail || 'utente@quantaly.edu',
    displayName:
      overrides?.displayName ||
      fbUser.displayName ||
      (fbUser.email ? fbUser.email.split('@')[0] : 'Utente Quantaly'),
    photoURL: fbUser.photoURL || undefined,
    schoolName: overrides?.schoolName || DEFAULT_SCHOOL_NAME,
    schoolCode: normalizedMiur,
    miurCode: normalizedMiur,
    role: overrides?.role || 'student',
    ageBracket: overrides?.ageBracket,
    parentalConsentDeclared: overrides?.parentalConsentDeclared,
    ageVerifiedAt: overrides?.ageBracket ? new Date().toISOString() : undefined,
    qntTokens: 250,
    level: 1,
    badges: ['Membro Quantaly'],
    neuroSettings: { ...DEFAULT_NEURO_SETTINGS },
  };
}

export default function WelcomeScreen({
  onLoginSuccess,
  onBackToLanding,
  initialMode = 'login',
}: WelcomeScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [schoolName, setSchoolName] = useState(DEFAULT_SCHOOL_NAME);
  const [miurCode, setMiurCode] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  // Art. 8 GDPR & Art. 2-quinquies D.Lgs. 196/2003 (14-year Italian digital age of consent)
  const [ageBracket, setAgeBracket] = useState<'14_plus' | 'under_14'>('14_plus');
  const [parentalConsentDeclared, setParentalConsentDeclared] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    getRedirectResult(auth)
      .then((result) => {
        if (result && active) {
          const credential = GoogleAuthProvider.credentialFromResult(result);
          if (credential?.accessToken) {
            setCachedAccessToken(credential.accessToken);
          }
        }
      })
      .catch((err) => {
        console.warn('[Quantaly Auth] Redirect check:', err?.message);
      });

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || !active) return;
      setLoading(true);
      try {
        const profile = await userService.syncProfile(buildBaseProfile(fbUser));
        if (active) onLoginSuccess(profile);
      } catch (err: unknown) {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Errore sincronizzazione profilo';
          setErrorMsg(msg);
          setLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [onLoginSuccess]);

  const validateAgeGate = (): boolean => {
    if (ageBracket === 'under_14' && !parentalConsentDeclared) {
      setErrorMsg(
        'Per utenti con meno di 14 anni è obbligatoria l’autorizzazione di un genitore o tutore legale (Art. 8 GDPR e Art. 2-quinquies D.Lgs. 196/2003).'
      );
      return false;
    }
    return true;
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (authMode === 'register' && !validateAgeGate()) {
      return;
    }

    setLoading(true);

    try {
      if (authMode === 'register') {
        if (!displayName.trim()) {
          throw new Error('Inserisci il tuo nome e cognome.');
        }
        const userCred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        // Set Firebase Auth displayName so %DISPLAY_NAME% in verification emails is populated
        await updateProfile(userCred.user, { displayName: displayName.trim() }).catch(
          () => undefined
        );
        // Trigger Quantaly branded verification email (falls back to Firebase default if Brevo/Resend not configured)
        await sendQuantalyVerificationEmail(userCred.user, displayName.trim()).catch(
          () => undefined
        );
        const profile = await userService.syncProfile(
          buildBaseProfile(userCred.user, email.trim(), {
            displayName: displayName.trim(),
            schoolName: schoolName.trim() || DEFAULT_SCHOOL_NAME,
            miurCode: miurCode.trim() || 'BETA-SANDBOX',
            role,
            ageBracket,
            parentalConsentDeclared: ageBracket === 'under_14' ? parentalConsentDeclared : true,
          })
        );
        onLoginSuccess(profile);
      } else {
        const userCred = await signInWithEmailAndPassword(auth, email.trim(), password);
        const profile = await userService.syncProfile(
          buildBaseProfile(userCred.user, email.trim())
        );
        onLoginSuccess(profile);
      }
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      if (firebaseErr.code === 'auth/email-already-in-use') {
        setErrorMsg('Questa email è già registrata. Usa la scheda Accedi.');
      } else if (
        firebaseErr.code === 'auth/invalid-credential' ||
        firebaseErr.code === 'auth/wrong-password'
      ) {
        setErrorMsg('Credenziali non valide. Controlla email e password.');
      } else if (firebaseErr.code === 'auth/weak-password') {
        setErrorMsg('La password deve avere almeno 6 caratteri.');
      } else {
        setErrorMsg(firebaseErr.message || 'Accesso non riuscito.');
      }
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setErrorMsg('Inserisci prima il tuo indirizzo email nel campo qui sotto per reimpostare la password.');
      return;
    }
    setResettingPassword(true);
    try {
      await sendQuantalyPasswordResetEmail(trimmed);
      setInfoMsg(
        `Email di reimpostazione inviata a ${trimmed}. Controlla la posta (o la cartella Spam) e segui il link.`
      );
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      if (firebaseErr.code === 'auth/invalid-email') {
        setErrorMsg('Indirizzo email non valido.');
      } else if (firebaseErr.code === 'auth/too-many-requests') {
        setErrorMsg('Troppi tentativi ravvicinati. Attendi qualche minuto e riprova.');
      } else {
        setErrorMsg(firebaseErr.message || 'Impossibile inviare l’email di reimpostazione.');
      }
    } finally {
      setResettingPassword(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!validateAgeGate()) {
      return;
    }
    setLoading(true);
    try {
      const { user: fbUser } = await signInWithGoogleWorkspace();
      if (fbUser) {
        const profile = await userService.syncProfile(
          buildBaseProfile(fbUser, '', {
            miurCode: miurCode.trim() || 'BETA-SANDBOX',
            ageBracket,
            parentalConsentDeclared: ageBracket === 'under_14' ? parentalConsentDeclared : true,
          })
        );
        onLoginSuccess(profile);
      }
    } catch (err: unknown) {
      const firebaseErr = err as { code?: string; message?: string };
      if (firebaseErr.code === 'auth/popup-closed-by-user') {
        setErrorMsg('Accesso Google annullato prima del completamento.');
      } else if (firebaseErr.code === 'auth/unauthorized-domain') {
        setErrorMsg(
          'Dominio non autorizzato su Firebase Auth. Aggiungi questo dominio tra i domini autorizzati del progetto.'
        );
      } else {
        setErrorMsg(firebaseErr.message || 'Errore durante l’accesso con Google Workspace.');
      }
      setLoading(false);
    }
  };

  const handleDemoAccess = () => {
    setCachedAccessToken(null);
    const demoUid = `demo-${Date.now()}`;
    onLoginSuccess({
      uid: demoUid,
      userCode: derivePermanentUserCode(demoUid),
      email: 'ospite@quantaly.edu',
      displayName: 'Studente Ospite',
      schoolName: DEFAULT_SCHOOL_NAME,
      schoolCode: 'BETA-SANDBOX',
      miurCode: 'BETA-SANDBOX',
      role: 'student',
      ageBracket: '14_plus',
      qntTokens: 1250,
      level: 3,
      badges: ['Accesso Rapido'],
      status: 'Sessione di prova locale',
      isDemoUser: true,
      neuroSettings: { ...DEFAULT_NEURO_SETTINGS },
    });
  };

  return (
    <div className="min-h-screen bg-[#000000] text-[#F5F5F7] flex flex-col justify-between px-5 py-6 sm:px-8">
      {/* Minimal Top Bar */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBackToLanding ? (
            <button
              type="button"
              onClick={onBackToLanding}
              className="min-h-[40px] px-3 py-1.5 rounded-full text-xs font-medium text-[#8E8E93] hover:text-[#F5F5F7] hover:bg-white/[0.06] flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Torna alla home</span>
            </button>
          ) : (
            <Link
              href="/"
              className="flex items-center gap-2.5 text-[#F5F5F7] hover:opacity-90 transition-opacity"
            >
              <img
                src={APP_LOGO_PATH}
                alt="Quantaly"
                className="w-8 h-8 rounded-lg object-cover border border-white/[0.08]"
              />
              <span className="font-display text-base font-bold tracking-tight">Quantaly</span>
            </Link>
          )}
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/trust"
            className="text-xs font-medium text-[#8E8E93] hover:text-[#F5F5F7] transition-colors hidden sm:inline"
          >
            Trust Center
          </Link>
          <PwaInstallButton compact />
        </div>
      </header>

      {/* Centered Obsidian Auth Surface */}
      <main className="w-full max-w-md mx-auto my-8">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : OBSIDIAN_FAST_TRANSITION}
          className="bg-[#0D0E10] border border-white/[0.08] rounded-3xl p-6 sm:p-8 space-y-6 shadow-[0_32px_96px_rgba(0,0,0,0.7)]"
        >
          <div className="text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl overflow-hidden border border-white/[0.1] mx-auto mb-3">
              <img src={APP_LOGO_PATH} alt="Quantaly" className="w-full h-full object-cover" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7] tracking-tight text-balance">
              {authMode === 'login' ? 'Accedi a Quantaly' : 'Crea il tuo spazio'}
            </h1>
            <p className="text-sm text-[#8E8E93]">
              {authMode === 'login'
                ? 'Sincronizza Google Workspace, Lettura Chiara e Messaggi Protetti.'
                : 'Riceverai subito il tuo Codice Quantaly personale.'}
            </p>
          </div>

          {/* Mandatory Italian Minor Age Gate (Art. 8 GDPR & Art. 2-quinquies D.Lgs. 196/2003) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#CBD5E1]">
              <ShieldCheck className="w-4 h-4 text-[#FF6B2B] flex-shrink-0" />
              <span>Verifica età · Tutela minori (Art. 2-quinquies Codice Privacy)</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setAgeBracket('14_plus');
                  setErrorMsg(null);
                }}
                className={`min-h-[56px] px-3 py-2.5 rounded-2xl border text-xs font-semibold transition-all text-center flex flex-col items-center justify-center ${
                  ageBracket === '14_plus'
                    ? 'bg-[#171210] border-[#FF6B2B] text-[#F5F5F7]'
                    : 'bg-[#050506] border-white/[0.08] text-[#8E8E93] hover:text-[#F5F5F7] hover:border-white/[0.16]'
                }`}
              >
                <span>Ho 14 anni o più</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAgeBracket('under_14');
                  setErrorMsg(null);
                }}
                className={`min-h-[56px] px-3 py-2.5 rounded-2xl border text-xs font-semibold transition-all text-center flex flex-col items-center justify-center ${
                  ageBracket === 'under_14'
                    ? 'bg-[#171210] border-[#FF6B2B] text-[#F5F5F7]'
                    : 'bg-[#050506] border-white/[0.08] text-[#8E8E93] hover:text-[#F5F5F7] hover:border-white/[0.16]'
                }`}
              >
                <span>Ho meno di 14 anni</span>
              </button>
            </div>

            <AnimatePresence initial={false}>
              {ageBracket === 'under_14' && (
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.25, ease: OBSIDIAN_EASE }}
                  className="overflow-hidden"
                >
                  <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#050506] border border-[#FF6B2B]/30 text-xs text-[#CBD5E1] leading-relaxed cursor-pointer">
                    <input
                      type="checkbox"
                      checked={parentalConsentDeclared}
                      onChange={(e) => setParentalConsentDeclared(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-[#FF6B2B] flex-shrink-0"
                    />
                    <span>
                      Confermo che un genitore o tutore legale ha letto l’
                      <Link href="/privacy" className="text-[#FF6B2B] underline underline-offset-2">
                        informativa privacy
                      </Link>{' '}
                      e autorizzato il mio accesso a Quantaly (Art. 8 GDPR / Art. 2-quinquies D.Lgs. 196/2003).
                    </span>
                  </label>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/35 text-rose-200 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/35 text-emerald-200 text-xs flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span className="leading-relaxed">{infoMsg}</span>
            </div>
          )}

          {/* Primary Google Workspace Sign-In */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading || (ageBracket === 'under_14' && !parentalConsentDeclared)}
            suppressHydrationWarning
            className="w-full min-h-[48px] py-3 px-4 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] font-semibold text-sm flex items-center justify-center gap-3 transition-colors disabled:opacity-45"
          >
            <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>{loading ? 'Connessione in corso...' : 'Continua con Google Workspace'}</span>
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-white/[0.08]" />
            <span className="px-3 text-xs text-[#6B6E77]">oppure con email</span>
            <div className="flex-grow border-t border-white/[0.08]" />
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-white/[0.08]">
            <button
              type="button"
              suppressHydrationWarning
              onClick={() => {
                setAuthMode('login');
                setErrorMsg(null);
              }}
              className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors ${
                authMode === 'login'
                  ? 'border-[#FF6B2B] text-[#F5F5F7]'
                  : 'border-transparent text-[#6B6E77] hover:text-[#CBD5E1]'
              }`}
            >
              Accedi
            </button>
            <button
              type="button"
              suppressHydrationWarning
              onClick={() => {
                setAuthMode('register');
                setErrorMsg(null);
              }}
              className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors ${
                authMode === 'register'
                  ? 'border-[#FF6B2B] text-[#F5F5F7]'
                  : 'border-transparent text-[#6B6E77] hover:text-[#CBD5E1]'
              }`}
            >
              Registrati
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4" suppressHydrationWarning>
            {authMode === 'register' && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">Nome e Cognome</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#6B6E77] absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Es. Marco Rossi"
                      suppressHydrationWarning
                      className="w-full bg-[#050506] border border-white/[0.1] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-[#F5F5F7] placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#CBD5E1]">Istituto</label>
                    <div className="relative">
                      <School className="w-4 h-4 text-[#6B6E77] absolute left-3.5 top-3" />
                      <input
                        type="text"
                        required
                        value={schoolName}
                        onChange={(e) => setSchoolName(e.target.value)}
                        suppressHydrationWarning
                        className="w-full bg-[#050506] border border-white/[0.1] rounded-xl pl-9 pr-3 py-2.5 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#FF6B2B]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#CBD5E1]">Ruolo</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      suppressHydrationWarning
                      className="w-full bg-[#050506] border border-white/[0.1] rounded-xl px-3 py-2.5 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#FF6B2B]"
                    >
                      <option value="student">Studente</option>
                      <option value="teacher">Docente</option>
                      <option value="headmaster">Dirigente</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">
                    Codice Meccanografico MIUR (opzionale)
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-[#6B6E77] absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={miurCode}
                      onChange={(e) => setMiurCode(e.target.value.toUpperCase())}
                      placeholder="Es. RMPS01000A (vuoto = BETA-SANDBOX)"
                      maxLength={16}
                      suppressHydrationWarning
                      className="w-full bg-[#050506] border border-white/[0.1] rounded-xl pl-10 pr-3.5 py-2.5 text-sm font-mono text-[#F5F5F7] placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6B6E77] absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="studente@scuola.it"
                  suppressHydrationWarning
                  className="w-full bg-[#050506] border border-white/[0.1] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-[#F5F5F7] placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#CBD5E1]">Password</label>
                {authMode === 'login' && (
                  <button
                    type="button"
                    disabled={resettingPassword}
                    onClick={() => void handlePasswordReset()}
                    className="text-[11px] font-medium text-[#FF6B2B] hover:text-[#FF7E45] transition-colors disabled:opacity-50"
                  >
                    {resettingPassword ? 'Invio email...' : 'Password dimenticata?'}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B6E77] absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Almeno 6 caratteri"
                  suppressHydrationWarning
                  className="w-full bg-[#050506] border border-white/[0.1] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-[#F5F5F7] placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={
                loading ||
                (authMode === 'register' && ageBracket === 'under_14' && !parentalConsentDeclared)
              }
              suppressHydrationWarning
              className="w-full min-h-[48px] py-3 px-4 rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-45"
            >
              <span>
                {loading
                  ? 'Accesso in corso...'
                  : authMode === 'login'
                    ? 'Accedi con email'
                    : 'Crea account'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Guest mode & single minimalist trust line */}
          <div className="pt-4 border-t border-white/[0.08] space-y-3 text-center">
            <button
              type="button"
              suppressHydrationWarning
              onClick={handleDemoAccess}
              className="text-xs font-semibold text-[#FF6B2B] hover:text-[#FF7E45] transition-colors"
            >
              Oppure esplora in modalità ospite senza account
            </button>

            <p className="text-[11px] text-[#8E8E93]">
              Zero pubblicità · Messaggi cifrati · Isolamento per istituto ·{' '}
              <Link href="/trust" className="text-[#CBD5E1] hover:text-white underline underline-offset-2">
                Trust Center
              </Link>
            </p>
          </div>
        </motion.div>
      </main>

      {/* Compliant Legal Footer */}
      <footer className="w-full max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6B6E77] pt-4 border-t border-white/[0.06]">
        <span>Quantaly v3.1 · Tutela Minori (Art. 8 GDPR) · Accessibilità L. 4/2004</span>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/docs" className="hover:text-[#F5F5F7] transition-colors">
            Hub Documentazione
          </Link>
          <Link href="/privacy" className="hover:text-[#F5F5F7] transition-colors">
            Privacy &amp; Cookie
          </Link>
          <button
            type="button"
            onClick={() => legalService.openCookieConsentBanner()}
            className="hover:text-[#F5F5F7] transition-colors"
          >
            Rivedi scelte cookie
          </button>
        </div>
      </footer>
    </div>
  );
}
