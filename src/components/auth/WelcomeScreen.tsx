'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleAuthProvider } from 'firebase/auth';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  setCachedAccessToken,
} from '@/lib/firebase';
import { dispatchNativeNotification } from '@/lib/notifications';
import { userService } from '@/services/userService';
import { APP_LOGO_PATH, APP_VERSION, DEFAULT_SCHOOL_NAME } from '@/config/defaults';
import type { UserProfile, UserRole } from '@/types';
import {
  ShieldCheck,
  KeyRound,
  Mail,
  Bell,
  Lock,
  ArrowRight,
  ShieldAlert,
  Key,
  Sparkles,
  Copy,
  Check,
} from 'lucide-react';

interface WelcomeScreenProps {
  onLoginSuccess: (user: UserProfile) => void;
}

function generateRandomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
  const bytes = new Uint8Array(8);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function isMobileOrPWA(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobileUA = /iPhone|iPad|iPod|Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
  return isMobileUA || isStandalone || window.innerWidth < 768;
}

export default function WelcomeScreen({ onLoginSuccess }: WelcomeScreenProps) {
  const [isRegister, setIsRegister] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [age, setAge] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [school, setSchool] = useState(DEFAULT_SCHOOL_NAME);
  const [role, setRole] = useState<UserRole>('student');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // Client-side verification challenge state
  const [pendingUser, setPendingUser] = useState<UserProfile | null>(null);
  const [securityCode, setSecurityCode] = useState('');
  const [inputCode, setInputCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [pushDelivered, setPushDelivered] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Ref prevents double 2FA trigger when both button handler & onAuthStateChanged fire
  const authFlowStartedRef = useRef(false);

  const sendCodeNotification = useCallback(async (code: string) => {
    const sent = await dispatchNativeNotification({
      title: '🔐 Codice Verifica Accesso',
      body: `Il tuo codice di verifica è: ${code}`,
      tag: `quantaly-code-${Date.now()}`,
    });
    setPushDelivered(sent);
  }, []);

  const startVerificationFlow = useCallback(
    (user: UserProfile) => {
      if (authFlowStartedRef.current) return;
      authFlowStartedRef.current = true;

      const code = generateRandomCode();
      setSecurityCode(code);
      setPendingUser(user);
      setInputCode('');
      setCodeError('');

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const dateStr = now.toLocaleDateString('it-IT');
      const device =
        typeof window !== 'undefined'
          ? /iPhone|iPad|iPod/.test(navigator.userAgent)
            ? 'Safari su iOS'
            : /Android/.test(navigator.userAgent)
              ? 'Chrome su Android'
              : 'Dispositivo Web'
          : 'Dispositivo Verificato';

      void dispatchNativeNotification({
        title: '🔑 Accesso Registrato',
        body: `Accesso registrato alle ${timeStr} del ${dateStr} da ${device}`,
        tag: `quantaly-access-${Date.now()}`,
      });

      setTimeout(() => {
        void sendCodeNotification(code);
      }, 250);
    },
    [sendCodeNotification]
  );

  // Process Redirect Auth & active Firebase sessions cleanly
  useEffect(() => {
    let isMounted = true;

    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user && isMounted && !authFlowStartedRef.current) {
          const credential = GoogleAuthProvider.credentialFromResult(result);
          if (credential?.accessToken) {
            setCachedAccessToken(credential.accessToken);
          }

          const userEmail = result.user.email || 'utente@quantaly.it';
          const userDisplayName =
            result.user.displayName || userEmail.split('@')[0] || 'Studente Quantaly';

          const syncedUser = await userService.syncProfile({
            uid: result.user.uid,
            email: userEmail,
            displayName: userDisplayName,
            photoURL: result.user.photoURL || undefined,
            schoolName: DEFAULT_SCHOOL_NAME,
            role: 'student',
            qntTokens: 250,
            level: 1,
            badges: ['Google Auth Verified', 'PWA Redirect Auth'],
          });

          if (isMounted) startVerificationFlow(syncedUser);
        }
      })
      .catch((err) => {
        console.warn('Redirect Google Auth notice:', err?.message);
      });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser && isMounted && !authFlowStartedRef.current) {
        const userEmail = firebaseUser.email || 'utente@quantaly.it';
        const userDisplayName =
          firebaseUser.displayName || userEmail.split('@')[0] || 'Studente Quantaly';

        const synced = await userService.syncProfile({
          uid: firebaseUser.uid,
          email: userEmail,
          displayName: userDisplayName,
          photoURL: firebaseUser.photoURL || undefined,
          schoolName: DEFAULT_SCHOOL_NAME,
          role: 'student',
          qntTokens: 250,
          level: 1,
          badges: ['Sessione Verificata'],
        });

        if (isMounted) {
          startVerificationFlow(synced);
          setLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [startVerificationFlow]);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const fullName =
        `${firstName.trim()} ${lastName.trim()}`.trim() ||
        email.split('@')[0] ||
        'Studente Quantaly';
      const parsedAge = age ? parseInt(age, 10) : undefined;

      if (isRegister) {
        const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const syncedUser = await userService.syncProfile({
          uid: res.user.uid,
          email: res.user.email || email.trim(),
          displayName: fullName,
          displayAge: parsedAge,
          schoolName: school.trim() || DEFAULT_SCHOOL_NAME,
          role,
          qntTokens: 100,
          level: 1,
          badges: ['Nuovo Accreditato'],
        });
        startVerificationFlow(syncedUser);
      } else {
        const res = await signInWithEmailAndPassword(auth, email.trim(), password);
        const syncedUser = await userService.syncProfile({
          uid: res.user.uid,
          email: res.user.email || email.trim(),
          displayName: res.user.displayName || fullName,
          displayAge: parsedAge,
          schoolName: school.trim() || DEFAULT_SCHOOL_NAME,
          role: 'student',
          qntTokens: 250,
          level: 1,
          badges: ['Membro Verificato'],
        });
        startVerificationFlow(syncedUser);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setErrorMsg('Email o password non corretti. Verifica le credenziali o usa la Modalità Demo.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('Questa email è già registrata. Passa alla scheda Accedi.');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('La password deve contenere almeno 6 caratteri.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Accesso Email/Password non abilitato su Firebase Console. Usa Google oppure la Modalità Demo.'
        );
      } else {
        setErrorMsg(
          'Autenticazione Firebase non riuscita. Puoi accedere con Google oppure provare la Modalità Demo.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setLoading(true);

    if (isMobileOrPWA()) {
      try {
        await signInWithRedirect(auth, googleProvider);
      } catch (err: unknown) {
        console.warn('Google Auth redirect notice:', err);
        setErrorMsg('Reindirizzamento Google non disponibile in questo browser. Usa la Modalità Demo.');
        setLoading(false);
      }
      return;
    }

    try {
      const res = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(res);
      if (credential?.accessToken) {
        setCachedAccessToken(credential.accessToken);
      }

      const userEmail = res.user.email || 'utente@quantaly.it';
      const userDisplayName =
        res.user.displayName || userEmail.split('@')[0] || 'Studente Quantaly';

      const syncedUser = await userService.syncProfile({
        uid: res.user.uid,
        email: userEmail,
        displayName: userDisplayName,
        photoURL: res.user.photoURL || undefined,
        schoolName: DEFAULT_SCHOOL_NAME,
        role: 'student',
        qntTokens: 250,
        level: 1,
        badges: ['Google Auth Verified'],
      });

      startVerificationFlow(syncedUser);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Finestra di accesso Google chiusa prima del completamento.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          'Dominio corrente non autorizzato in Firebase Auth. Usa la Modalità Demo per esplorare la piattaforma.'
        );
      } else {
        setErrorMsg('Accesso Google bloccato o non disponibile. Puoi entrare in Modalità Demo.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemoAccess = () => {
    setErrorMsg('');
    const demoUser: UserProfile = {
      uid: 'demo-student-quantaly',
      email: email.trim() || 'demo@quantaly.edu',
      displayName: `${firstName.trim()} ${lastName.trim()}`.trim() || 'Studente Demo',
      schoolName: school.trim() || DEFAULT_SCHOOL_NAME,
      role,
      qntTokens: 250,
      level: 2,
      badges: ['Modalità Demo', 'Accesso Rapido'],
      status: '🚀 Esplorazione piattaforma Quantaly',
      country: 'Italia',
      language: 'Italiano',
      displayAge: 16,
      isDemoUser: true,
    };
    onLoginSuccess(demoUser);
  };

  const handleVerifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError('');

    if (inputCode.trim() === securityCode && pendingUser) {
      onLoginSuccess(pendingUser);
    } else {
      setCodeError('Codice errato! Controlla il codice e riprova.');
    }
  };

  const handleCancel2FA = () => {
    authFlowStartedRef.current = false;
    setPendingUser(null);
    setSecurityCode('');
    setInputCode('');
    setCodeError('');
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(securityCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setInputCode(securityCode);
    }
  };

  if (pendingUser) {
    return (
      <div className="min-h-screen bg-[#050710] text-slate-100 flex flex-col justify-between p-4 md:p-8 relative overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[45vw] h-[45vw] bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[45vw] h-[45vw] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />

        <header className="max-w-md mx-auto w-full flex items-center justify-between py-4 z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500 via-purple-600 to-emerald-500 p-[2px]">
              <div className="w-full h-full bg-[#090d1a] rounded-[14px] flex items-center justify-center overflow-hidden">
                <img
                  src={APP_LOGO_PATH}
                  alt="Quantaly Logo"
                  className="w-full h-full object-cover rounded-[14px]"
                />
              </div>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Quantaly
                <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800">
                  {APP_VERSION}
                </span>
              </h1>
              <p className="text-xs text-slate-400">Verifica Accesso Sessione</p>
            </div>
          </div>
        </header>

        <main className="max-w-md mx-auto w-full my-auto py-6 z-10">
          <div className="p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-2xl relative bg-[#080c18] space-y-6">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 rounded-3xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 flex items-center justify-center mx-auto shadow-lg shadow-cyan-500/10">
                <Lock className="w-8 h-8" />
              </div>
              <h2 className="text-lg font-black text-white">Conferma Codice di Sessione</h2>
              <p className="text-xs text-slate-400">
                Account: <strong className="text-cyan-300">{pendingUser.email}</strong>
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-cyan-950/40 border border-cyan-500/40 text-xs text-cyan-200 space-y-2">
              <div className="flex items-center gap-2 font-bold text-cyan-300">
                <Bell className="w-4 h-4 text-cyan-400" />
                <span>
                  {pushDelivered
                    ? 'Notifica inviata al dispositivo!'
                    : 'Notifiche browser non attive: codice mostrato qui'}
                </span>
              </div>

              {!pushDelivered && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950 border border-cyan-500/30">
                  <code className="font-mono text-sm font-black tracking-wider text-cyan-300">
                    {securityCode}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 text-[11px] font-bold flex items-center gap-1"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCode ? 'Copiato' : 'Copia'}
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Inserisci Codice di Verifica
                </label>
                <div className="relative">
                  <Key className="w-4 h-4 text-slate-500 absolute left-3 top-3.5" />
                  <input
                    type="text"
                    required
                    placeholder="Inserisci qui il codice"
                    value={inputCode}
                    onChange={(e) => setInputCode(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-3 text-sm font-mono text-cyan-300 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {codeError && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/50 text-red-300 text-xs flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-400 flex-shrink-0" />
                  <span>{codeError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-black font-extrabold text-xs shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-2"
              >
                <span>Verifica Codice & Entra</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => void sendCodeNotification(securityCode)}
                  className="text-slate-400 hover:text-cyan-400 font-medium underline"
                >
                  Reinvia Notifica
                </button>
                <button
                  type="button"
                  onClick={handleCancel2FA}
                  className="text-slate-500 hover:text-slate-300"
                >
                  Annulla
                </button>
              </div>
            </form>
          </div>
        </main>

        <footer className="max-w-md mx-auto w-full py-4 text-center text-xs text-slate-500 z-10 border-t border-slate-900 flex items-center justify-between gap-2">
          <p>© 2026 Quantaly EdTech</p>
          <p className="text-emerald-400 font-mono text-[10px] flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Sessione Protetta
          </p>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050710] text-slate-100 flex flex-col justify-between p-4 md:p-8 relative overflow-hidden">
      <div className="absolute top-[-10%] left-[-10%] w-[45vw] h-[45vw] bg-cyan-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[45vw] h-[45vw] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />

      <header className="max-w-md mx-auto w-full flex items-center justify-between py-4 z-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500 via-purple-600 to-emerald-500 p-[2px]">
            <div className="w-full h-full bg-[#090d1a] rounded-[14px] flex items-center justify-center overflow-hidden">
              <img
                src={APP_LOGO_PATH}
                alt="Quantaly Logo"
                className="w-full h-full object-cover rounded-[14px]"
              />
            </div>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              Quantaly
              <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800">
                {APP_VERSION}
              </span>
            </h1>
            <p className="text-xs text-slate-400">L'Architettura dell'Apprendimento Adattivo</p>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto w-full my-auto py-6 z-10">
        <div className="p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-2xl relative bg-[#080c18]">
          <div className="flex items-center justify-between mb-6 pb-3 border-b border-slate-800">
            <button
              type="button"
              onClick={() => {
                setIsRegister(false);
                setErrorMsg('');
              }}
              className={`pb-1 text-sm font-bold transition-all ${
                !isRegister
                  ? 'text-cyan-400 border-b-2 border-cyan-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Accedi
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRegister(true);
                setErrorMsg('');
              }}
              className={`pb-1 text-sm font-bold transition-all ${
                isRegister
                  ? 'text-cyan-400 border-b-2 border-cyan-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Registrati
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            {isRegister && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Nome</label>
                    <input
                      type="text"
                      required
                      placeholder="es. Mario"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Cognome</label>
                    <input
                      type="text"
                      required
                      placeholder="es. Rossi"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Età</label>
                    <input
                      type="number"
                      required
                      min={6}
                      max={120}
                      placeholder="es. 16"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Ruolo</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
                    >
                      <option value="student">Studente</option>
                      <option value="teacher">Docente</option>
                      <option value="headmaster">Dirigente</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Istituto Scolastico
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="es. ITT Informatico Marconi"
                    value={school}
                    onChange={(e) => setSchool(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Email Istituzionale o Personale
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  placeholder="studente@scuola.it"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-300 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 text-white font-bold text-sm shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading
                ? 'Elaborazione...'
                : isRegister
                  ? 'Crea Account Quantaly'
                  : 'Accedi con Email'}
            </button>

            <div className="relative my-4 flex items-center justify-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-800" />
              </div>
              <span className="relative bg-[#080c18] px-3 text-[11px] text-slate-500 uppercase">
                oppure
              </span>
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 font-semibold text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.2 9 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 12.3 0 15s.7 5.3 1.9 7.7l3.7-2.9c-.3-.8-.5-1.7-.5-2.6z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.2-6.4-5.2L1.9 16c1.8 3.7 5.6 7 10.1 7z"
                />
              </svg>
              <span>Accedi con Google Workspace</span>
            </button>

            <button
              type="button"
              onClick={handleDemoAccess}
              className="w-full py-2.5 px-4 rounded-xl bg-cyan-950/40 border border-cyan-500/30 hover:bg-cyan-950/70 text-cyan-300 font-semibold text-xs transition-all flex items-center justify-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Esplora in Modalità Demo (senza account)</span>
            </button>
          </form>
        </div>
      </main>

      <footer className="max-w-md mx-auto w-full py-4 text-center text-xs text-slate-500 z-10 border-t border-slate-900 flex items-center justify-between gap-2">
        <p>© 2026 Quantaly EdTech</p>
        <p className="text-emerald-400 font-mono text-[10px] flex items-center gap-1">
          <ShieldCheck className="w-3 h-3" /> Firebase Auth
        </p>
      </footer>
    </div>
  );
}
