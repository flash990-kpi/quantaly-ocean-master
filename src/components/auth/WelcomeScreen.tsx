'use client';

import React, { useState, useEffect } from 'react';
import { GoogleAuthProvider } from 'firebase/auth';
import {
  auth,
  signInWithGoogleWorkspace,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  getRedirectResult,
  setCachedAccessToken,
} from '@/lib/firebase';
import { derivePermanentUserCode } from '@/lib/cryptoE2E';
import { normalizeClientMiurCode, userService } from '@/services/userService';
import { legalService } from '@/services/legalService';
import Link from 'next/link';
import { APP_LOGO_PATH, DEFAULT_NEURO_SETTINGS, DEFAULT_SCHOOL_NAME } from '@/config/defaults';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import PwaInstallButton from '@/components/pwa/PwaInstallButton';
import type { UserProfile, UserRole } from '@/types';
import { Mail, Lock, User, School, AlertCircle, ArrowRight, ShieldCheck, Building2 } from 'lucide-react';

interface WelcomeScreenProps {
  onLoginSuccess: (user: UserProfile) => void;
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

export default function WelcomeScreen({ onLoginSuccess }: WelcomeScreenProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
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
    <div className="min-h-screen bg-[#000000] text-white grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand Editorial Panel */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden flex-col justify-between p-12 xl:p-16 border-r border-[#1E2026] bg-[#050506] ambient-copper">
        <AuroraBackdrop variant="hero" />
        <div className="relative z-10 flex items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5">
            <img
              src={APP_LOGO_PATH}
              alt="Quantaly"
              className="w-10 h-10 rounded-xl object-cover border border-[#222429]"
            />
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-white block leading-none">
                Quantaly
              </span>
              <span className="text-xs text-[#9A9DA6] mt-1 block">
                Piattaforma EdTech Adattiva
              </span>
            </div>
          </div>
          <PwaInstallButton />
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
            Ecosistema Google Workspace · Crittografia E2EE · Inclusione BES/DSA
          </p>
          <h1 className="font-display text-4xl xl:text-5xl font-bold leading-[1.08] tracking-tight text-white">
            Un unico ambiente ad alto contrasto per didattica, Google Workspace e chat crittografata.
          </h1>
          <p className="text-base text-[#9A9DA6] leading-relaxed">
            Gestisci Classroom, Calendar, Tasks, Google Meet e Drive da una console pulita. Comunica
            con crittografia end-to-end tramite il tuo codice utente permanente e personalizza
            l’interfaccia con gli strumenti compensativi digitali.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-6 border-t border-[#1E2026]">
            <div>
              <p className="font-display text-lg font-bold text-white">Google Suite</p>
              <p className="text-xs text-[#9A9DA6] mt-1 leading-relaxed">
                Classroom, Calendar, Tasks, Drive e Google Meet API collegati via OAuth.
              </p>
            </div>
            <div>
              <p className="font-display text-lg font-bold text-white">Chat E2EE</p>
              <p className="text-xs text-[#9A9DA6] mt-1 leading-relaxed">
                Codice personale permanente e messaggi cifrati AES-256-GCM sul dispositivo.
              </p>
            </div>
            <div>
              <p className="font-display text-lg font-bold text-white">BES / DSA</p>
              <p className="text-xs text-[#9A9DA6] mt-1 leading-relaxed">
                Font dedicati, righello di lettura, filtri Irlen e spaziatura adattiva.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-4 text-xs text-[#6B6E77]">
          <span>Quantaly EdTech v3.1 · Tutela Minori (Art. 8 GDPR) · Accessibilità L. 4/2004</span>
          <div className="flex items-center gap-4 shrink-0">
            <Link href="/docs" className="text-[#FF6B2B] hover:text-[#FF7E45] font-medium transition-colors whitespace-nowrap">
              Hub Documentazione
            </Link>
            <Link href="/privacy" className="text-[#9A9DA6] hover:text-white transition-colors whitespace-nowrap">
              Privacy & Cookie Policy
            </Link>
            <button
              type="button"
              onClick={() => legalService.openCookieConsentBanner()}
              className="text-[#9A9DA6] hover:text-white transition-colors whitespace-nowrap"
            >
              Rivedi scelte cookie
            </button>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center items-center px-5 py-8 sm:px-12 bg-[#000000]">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center justify-between gap-3 lg:hidden">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={APP_LOGO_PATH}
                alt="Quantaly"
                className="w-10 h-10 rounded-xl object-cover border border-[#222429] flex-shrink-0"
              />
              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold text-white leading-none truncate">
                  Quantaly
                </h1>
                <p className="text-xs text-[#9A9DA6] mt-1 truncate">Piattaforma EdTech Adattiva</p>
              </div>
            </div>
            <PwaInstallButton compact />
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-white">
              {authMode === 'login' ? 'Accedi al tuo spazio' : 'Crea un account scolastico'}
            </h2>
            <p className="text-sm text-[#9A9DA6]">
              {authMode === 'login'
                ? 'Usa Google Workspace per sincronizzare Classroom, Calendar, Tasks e Google Meet in sicurezza.'
                : 'Riceverai subito il tuo codice utente permanente per la Chat E2EE.'}
            </p>
          </div>

          {/* Mandatory Italian Minor Age Gate (Art. 8 GDPR & Art. 2-quinquies D.Lgs. 196/2003) */}
          <div className="p-3.5 rounded-xl bg-[#0D0E10] border border-[#222429] space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <ShieldCheck className="w-4 h-4 text-[#FF6B2B] flex-shrink-0" />
              <span>Tutela minori · Verifica età (Art. 2-quinquies Codice Privacy)</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAgeBracket('14_plus');
                  setErrorMsg(null);
                }}
                className={`px-3 py-2 rounded-lg border font-medium transition-colors text-center ${
                  ageBracket === '14_plus'
                    ? 'bg-[#1A120E] border-[#FF6B2B] text-white'
                    : 'bg-[#050506] border-[#222429] text-[#9A9DA6] hover:text-white'
                }`}
              >
                Ho 14 anni o più
              </button>
              <button
                type="button"
                onClick={() => {
                  setAgeBracket('under_14');
                  setErrorMsg(null);
                }}
                className={`px-3 py-2 rounded-lg border font-medium transition-colors text-center ${
                  ageBracket === 'under_14'
                    ? 'bg-[#1A120E] border-[#FF6B2B] text-white'
                    : 'bg-[#050506] border-[#222429] text-[#9A9DA6] hover:text-white'
                }`}
              >
                Ho meno di 14 anni
              </button>
            </div>
            {ageBracket === 'under_14' && (
              <label className="flex items-start gap-2.5 text-[11px] text-[#CBD5E1] leading-relaxed cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={parentalConsentDeclared}
                  onChange={(e) => setParentalConsentDeclared(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-[#FF6B2B] flex-shrink-0"
                />
                <span>
                  Confermo che un genitore o tutore legale ha letto l’
                  <Link href="/privacy" className="text-[#FF6B2B] underline">
                    informativa privacy
                  </Link>{' '}
                  e autorizzato il mio accesso a Quantaly (Art. 8 GDPR / Art. 2-quinquies D.Lgs. 196/2003).
                </span>
              </label>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {/* Primary Google Workspace Sign-In */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading || (ageBracket === 'under_14' && !parentalConsentDeclared)}
            suppressHydrationWarning
            className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] font-semibold text-sm flex items-center justify-center gap-3 transition-colors disabled:opacity-50"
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
            <div className="flex-grow border-t border-[#1E2026]" />
            <span className="px-3 text-xs text-[#6B6E77]">oppure con email</span>
            <div className="flex-grow border-t border-[#1E2026]" />
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-[#1E2026]">
            <button
              type="button"
              suppressHydrationWarning
              onClick={() => {
                setAuthMode('login');
                setErrorMsg(null);
              }}
              className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors ${
                authMode === 'login'
                  ? 'border-[#FF6B2B] text-white'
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
                  ? 'border-[#FF6B2B] text-white'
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
                      className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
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
                        className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#CBD5E1]">Ruolo</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      suppressHydrationWarning
                      className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                    >
                      <option value="student">Studente</option>
                      <option value="teacher">Docente</option>
                      <option value="headmaster">Dirigente</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">
                    Codice Meccanografico MIUR (opzionale · isolamento istituto)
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
                      className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl pl-10 pr-3.5 py-2.5 text-sm font-mono text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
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
                  className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">Password</label>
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
                  className="w-full bg-[#0D0E10] border border-[#222429] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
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
              className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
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

          <div className="pt-3 border-t border-[#1E2026] space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#6B6E77]">Vuoi esplorare senza account?</span>
              <button
                type="button"
                suppressHydrationWarning
                onClick={handleDemoAccess}
                className="text-[#FF6B2B] hover:text-[#FF7E45] font-semibold transition-colors"
              >
                Apri modalità ospite
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B6E77]">
              <span>Informativa chiara (Art. 12-13 GDPR)</span>
              <div className="flex items-center gap-3 shrink-0">
                <Link href="/docs" className="text-[#FF6B2B] hover:text-[#FF7E45] font-medium underline whitespace-nowrap">
                  Hub Documentazione
                </Link>
                <Link href="/privacy" className="text-[#9A9DA6] hover:text-white underline whitespace-nowrap">
                  Privacy & Cookie
                </Link>
                <button
                  type="button"
                  onClick={() => legalService.openCookieConsentBanner()}
                  className="text-[#9A9DA6] hover:text-white underline whitespace-nowrap"
                >
                  Scelte cookie
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
