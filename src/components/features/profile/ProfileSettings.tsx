'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Save,
  LogOut,
  Copy,
  Check,
  KeyRound,
  Share2,
  Trash2,
  Shield,
  Smartphone,
  FileDown,
  Download,
  Cookie,
  Bell,
  BellRing,
  Volume2,
  VolumeX,
  Send,
  MailCheck,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { auth } from '@/lib/firebase';
import {
  sendQuantalyChangeEmail,
  sendQuantalyPasswordResetEmail,
  sendQuantalyVerificationEmail,
} from '@/services/authEmailService';
import { normalizeClientMiurCode, userService } from '@/services/userService';
import { legalService } from '@/services/legalService';
import {
  getNotificationPermission,
  isNotificationSoundEnabled,
  requestNotificationPermission,
  setNotificationSoundEnabled,
  type NotificationPermissionState,
} from '@/lib/notifications';
import { APP_LOGO_PATH } from '@/config/defaults';
import { useToast } from '@/context/ToastContext';
import { usePwa } from '@/hooks/usePwa';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import PwaInstallButton from '@/components/pwa/PwaInstallButton';
import type { UserProfile } from '@/types';

interface ProfileSettingsProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
  onLogout: () => void;
  onOpenLegal?: () => void;
  onSendTestNotification?: () => void;
}

export default function ProfileSettings({
  user,
  onUpdateUser,
  onLogout,
  onOpenLegal,
  onSendTestNotification,
}: ProfileSettingsProps) {
  const { toast } = useToast();
  const { isOnline, isInstalled, platformLabel, clearOfflineCache, shareNative } = usePwa();
  const [clearingCache, setClearingCache] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isNotificationSoundEnabled());
  const [displayName, setDisplayName] = useState(user.displayName);
  const [schoolName, setSchoolName] = useState(user.schoolName);
  const [schoolCode, setSchoolCode] = useState(user.schoolCode || user.miurCode || '');
  const [status, setStatus] = useState(user.status || '');
  const [bio, setBio] = useState(user.bio || '');
  const [birthDate, setBirthDate] = useState(user.birthDate || '');
  const [country, setCountry] = useState(user.country || 'Italia');
  const [language, setLanguage] = useState(user.language || 'Italiano');
  const [saving, setSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [emailVerified, setEmailVerified] = useState<boolean>(
    () => Boolean(auth.currentUser?.emailVerified)
  );
  const [sendingVerify, setSendingVerify] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState('');
  const [changingEmail, setChangingEmail] = useState(false);
  const [reloadingAuth, setReloadingAuth] = useState(false);

  const handleSendEmailVerification = async () => {
    const fbUser = auth.currentUser;
    if (!fbUser || user.isDemoUser) return;
    setSendingVerify(true);
    try {
      await sendQuantalyVerificationEmail(fbUser, user.displayName);
      toast({
        title: 'Email di verifica inviata',
        description: `Controlla la casella ${fbUser.email || user.email} e clicca il link di conferma.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      toast({
        title: 'Impossibile inviare la verifica',
        description:
          fbErr.code === 'auth/too-many-requests'
            ? 'Hai già richiesto una verifica da poco. Attendi qualche minuto.'
            : fbErr.message || 'Riprova tra poco.',
        variant: 'error',
      });
    } finally {
      setSendingVerify(false);
    }
  };

  const handleRefreshEmailStatus = async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    setReloadingAuth(true);
    try {
      await fbUser.reload();
      setEmailVerified(Boolean(fbUser.emailVerified));
      toast({
        title: fbUser.emailVerified ? 'Email verificata' : 'Verifica ancora in attesa',
        description: fbUser.emailVerified
          ? 'Il tuo indirizzo email risulta confermato.'
          : 'Apri il link ricevuto via email e poi premi di nuovo aggiorna.',
        variant: fbUser.emailVerified ? 'success' : 'info',
      });
    } finally {
      setReloadingAuth(false);
    }
  };

  const handleSendPasswordReset = async () => {
    const targetEmail = auth.currentUser?.email || user.email;
    if (!targetEmail || user.isDemoUser) return;
    setSendingReset(true);
    try {
      await sendQuantalyPasswordResetEmail(targetEmail);
      toast({
        title: 'Email di reimpostazione inviata',
        description: `Abbiamo inviato il link per cambiare password a ${targetEmail}.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      toast({
        title: 'Errore invio reimpostazione',
        description:
          fbErr.code === 'auth/too-many-requests'
            ? 'Troppi tentativi ravvicinati. Attendi qualche minuto.'
            : fbErr.message || 'Riprova tra poco.',
        variant: 'error',
      });
    } finally {
      setSendingReset(false);
    }
  };

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const fbUser = auth.currentUser;
    const nextEmail = newEmailInput.trim();
    if (!fbUser || user.isDemoUser || !nextEmail || !nextEmail.includes('@')) return;
    setChangingEmail(true);
    try {
      await sendQuantalyChangeEmail(fbUser, nextEmail, user.displayName);
      setNewEmailInput('');
      toast({
        title: 'Conferma inviata alla nuova email',
        description: `Apri il link inviato a ${nextEmail} per completare il cambio indirizzo.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      toast({
        title: 'Cambio email non completato',
        description:
          fbErr.code === 'auth/requires-recent-login'
            ? 'Per sicurezza, esci e rientra nel tuo account prima di modificare l’indirizzo email.'
            : fbErr.code === 'auth/email-already-in-use'
              ? 'Questo indirizzo email è già collegato a un altro account.'
              : fbErr.message || 'Verifica l’indirizzo inserito e riprova.',
        variant: 'error',
      });
    } finally {
      setChangingEmail(false);
    }
  };

  const handleEnableNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      onSendTestNotification?.();
    } else if (res === 'denied') {
      toast({
        title: 'Notifiche bloccate dal browser',
        description:
          'Puoi riabilitarle dalle impostazioni del sito nel browser. Gli avvisi in-app restano comunque attivi.',
        variant: 'warning',
      });
    }
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setNotificationSoundEnabled(next);
    toast({
      title: next ? 'Suono notifiche attivo' : 'Suono notifiche disattivato',
      description: next
        ? 'Sentirai un breve segnale sonoro per messaggi, quiz e inviti.'
        : 'Le notifiche arriveranno in modalità silenziosa.',
      variant: 'info',
      iconSrc: APP_LOGO_PATH,
    });
  };

  const computeAge = (isoDate: string): number | undefined => {
    if (!isoDate) return user.displayAge;
    const birth = new Date(isoDate);
    if (Number.isNaN(birth.getTime())) return user.displayAge;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age -= 1;
    return age > 0 && age < 120 ? age : undefined;
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(user.userCode);
      setCopiedCode(true);
      toast({
        title: 'Codice Quantaly copiato',
        description: `Condividi ${user.userCode} per chattare in Messaggi Protetti senza dare il numero di telefono.`,
        variant: 'success',
      });
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleShareCode = async () => {
    const shared = await shareNative({
      title: 'Il mio Codice Quantaly',
      text: `Aggiungimi su Quantaly Messaggi Protetti con il mio Codice Quantaly: ${user.userCode}`,
    });
    if (!shared) {
      await handleCopyCode();
    }
  };

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      await clearOfflineCache();
      toast({
        title: 'Cache offline svuotata',
        description: 'Le risorse memorizzate in locale sono state azzerate.',
        variant: 'success',
      });
    } finally {
      setClearingCache(false);
    }
  };

  const handleExportPersonalData = () => {
    try {
      const cookiePrefs = legalService.loadCookieConsent();
      const localVaultMetaRaw =
        typeof window !== 'undefined'
          ? window.localStorage.getItem(`quantaly_marketplace_vault_meta_v3_${user.uid || 'guest'}`)
          : null;
      const exportPayload = {
        schemaVersion: 'quantaly-gdpr-export-v3.1',
        legalBasis: ['Art. 20 GDPR (Portabilità dati)', 'Art. 1 CAD (D.Lgs. 82/2005)', 'ACN All. 3 IP.PO-01'],
        exportedAt: new Date().toISOString(),
        profile: {
          uid: user.uid,
          userCode: user.userCode,
          email: user.email,
          displayName: user.displayName,
          schoolName: user.schoolName,
          miurCode: user.miurCode || normalizeClientMiurCode(user.schoolCode),
          role: user.role,
          ageBracket: user.ageBracket || 'unspecified',
          parentalConsentDeclared: user.parentalConsentDeclared ?? null,
          qntTokens: user.qntTokens,
          level: user.level,
          badges: user.badges,
          country: user.country,
          language: user.language,
          status: user.status,
          bio: user.bio,
        },
        accessibilityVisualPreferences: user.neuroSettings || {},
        cookieConsent: cookiePrefs,
        localVaultMetadata: localVaultMetaRaw ? JSON.parse(localVaultMetaRaw) : {},
      };

      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Quantaly_Portabilita_Dati_${user.userCode}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: 'Export JSON completato (Art. 20 GDPR)',
        description: 'Tutti i tuoi dati strutturati in formato aperto sono stati scaricati.',
        variant: 'success',
      });
    } catch {
      toast({
        title: 'Errore export dati',
        description: 'Impossibile generare il file JSON in questo momento.',
        variant: 'error',
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const normalizedMiur = normalizeClientMiurCode(schoolCode);
      const updated: UserProfile = {
        ...user,
        displayName: displayName.trim() || user.displayName,
        schoolName: schoolName.trim() || user.schoolName,
        schoolCode: normalizedMiur,
        miurCode: normalizedMiur,
        status: status.trim(),
        bio: bio.trim(),
        birthDate,
        displayAge: computeAge(birthDate),
        country: country.trim() || 'Italia',
        language: language.trim() || 'Italiano',
      };
      const ok = await userService.updateProfile(updated);
      onUpdateUser(updated);
      toast({
        title: ok ? 'Profilo aggiornato' : 'Aggiornato in sessione locale',
        description: 'Le modifiche sono ora visibili in tutta l’app.',
        variant: 'success',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#1E2026]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Profilo & Account</h2>
          <p className="text-sm text-[#9A9DA6] mt-1">
            {user.email} · Saldo attuale{' '}
            <strong className="text-[#FF6B2B] tabular-nums">
              {user.qntTokens.toLocaleString('it-IT')} Crediti QNT
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 rounded-xl bg-[#141518] hover:bg-rose-950/60 border border-[#262930] text-xs font-medium text-rose-300 flex items-center gap-2 transition-colors self-start sm:self-auto"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Disconnetti</span>
        </button>
      </div>

      {/* Metallic Dark Digital Pass: Codice Quantaly */}
      <div
        className="q-preserve-dark relative overflow-hidden rounded-3xl p-6 border border-white/[0.12] flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-[0_24px_64px_rgba(0,0,0,0.45)]"
        style={{
          background:
            'linear-gradient(135deg, #16181D 0%, #0A0B0D 52%, #1A1410 100%)',
        }}
      >
        <AuroraBackdrop variant="header" />
        <div className="relative z-10 flex items-start gap-4">
          <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center text-[#FF6B2B] shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
              Pass Digitale · Codice Quantaly
            </p>
            <p className="font-mono text-2xl font-bold text-[#F5F5F7] tracking-[0.1em] select-all tabular-nums">
              {user.userCode}
            </p>
            <p className="text-xs text-[#9A9DA6] max-w-md leading-relaxed">
              Condividilo coi compagni per chattare in Messaggi Protetti senza scambiare il numero
              di telefono.
            </p>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 shrink-0 self-start sm:self-center flex-wrap">
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="min-h-[42px] px-4 py-2 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors"
          >
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedCode ? 'Copiato' : 'Copia codice'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShareCode()}
            className="min-h-[42px] px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-medium text-[#F5F5F7] flex items-center gap-1.5 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5 text-[#FF6B2B]" />
            <span>Condividi</span>
          </button>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Nome e Cognome</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Istituto scolastico</label>
            <input
              type="text"
              required
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">
              Codice Meccanografico MIUR
            </label>
            <input
              type="text"
              value={schoolCode}
              onChange={(e) => setSchoolCode(e.target.value.toUpperCase())}
              placeholder="Es. MITF01000X"
              maxLength={16}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] uppercase tracking-wider focus:outline-none focus:border-[#FF6B2B]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">
              Ruolo (protetto lato server)
            </label>
            <input
              type="text"
              readOnly
              value={
                user.role === 'teacher'
                  ? 'Docente'
                  : user.role === 'headmaster'
                    ? 'Dirigente'
                    : 'Studente'
              }
              className="w-full bg-[#050506]/60 border border-[#1E2026] rounded-xl px-3.5 py-2.5 text-sm text-[#9A9DA6] cursor-not-allowed"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Data di nascita</label>
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Paese</label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Lingua</label>
            <input
              type="text"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Stato breve</label>
            <input
              type="text"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              placeholder="Es. Ripasso Fisica per la verifica"
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#CBD5E1]">Biografia pubblica</label>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Materie preferite, interessi di studio o progetti..."
            className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] resize-none"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Salvataggio...' : 'Salva modifiche'}</span>
          </button>
        </div>
      </form>

      {/* Firebase Account Security: Email Verification, Password Reset & Email Change */}
      {!user.isDemoUser && (
        <section className="q-card-elevated rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E2026]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#FF6B2B]/12 border border-[#FF6B2B]/25 text-[#FF6B2B] flex items-center justify-center shrink-0">
                <MailCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                  Sicurezza Account, Verifica Email &amp; Password
                </h3>
                <p className="text-xs text-[#C7C7CC] mt-0.5 truncate">
                  Email attiva: <strong className="text-[#F5F5F7]">{user.email}</strong> ·{' '}
                  {emailVerified ? (
                    <strong className="text-emerald-400">Verificata</strong>
                  ) : (
                    <strong className="text-amber-400">In attesa di verifica</strong>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!emailVerified && (
                <>
                  <button
                    type="button"
                    disabled={sendingVerify}
                    onClick={() => void handleSendEmailVerification()}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{sendingVerify ? 'Invio...' : 'Invia email di verifica'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={reloadingAuth}
                    onClick={() => void handleRefreshEmailStatus()}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${reloadingAuth ? 'animate-spin' : ''}`} />
                    <span>Aggiorna</span>
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={sendingReset}
                onClick={() => void handleSendPasswordReset()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#FF6B2B]" />
                <span>{sendingReset ? 'Invio...' : 'Reimposta password via email'}</span>
              </button>
            </div>
          </div>

          <form
            onSubmit={handleRequestEmailChange}
            className="flex flex-col sm:flex-row sm:items-end gap-3"
          >
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-medium text-[#C7C7CC]">
                Modifica indirizzo email (invia link di conferma al nuovo indirizzo)
              </label>
              <input
                type="email"
                required
                value={newEmailInput}
                onChange={(e) => setNewEmailInput(e.target.value)}
                placeholder="nuova.email@scuola.it"
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
            </div>
            <button
              type="submit"
              disabled={changingEmail || !newEmailInput.trim()}
              className="min-h-[42px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{changingEmail ? 'Invio conferma...' : 'Aggiorna email'}</span>
            </button>
          </form>
        </section>
      )}

      {/* Real-time Notifications Controls */}
      <section className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2026]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#050506] border border-[#222429] p-1.5 flex items-center justify-center flex-shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={APP_LOGO_PATH}
                alt="Quantaly"
                className="w-full h-full object-contain rounded-md"
              />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#FF6B2B]" />
                <span>Notifiche in tempo reale</span>
              </h3>
              <p className="text-xs text-[#9A9DA6]">
                Avvisi con logo Quantaly per accesso, nuovi messaggi, quiz, inviti e riunioni Meet ·
                Stato dispositivo:{' '}
                <strong className="text-white">
                  {notifPerm === 'granted'
                    ? 'Attive'
                    : notifPerm === 'denied'
                      ? 'Bloccate nel browser'
                      : notifPerm === 'default'
                        ? 'Da attivare'
                        : 'Solo in-app'}
                </strong>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void handleEnableNotifications()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center gap-2 transition-colors"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Attiva notifiche sul dispositivo</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleSound}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[#FF6B2B]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#9A9DA6]" />
            )}
            <span>{soundEnabled ? 'Suono notifiche: Attivo' : 'Suono notifiche: Disattivo'}</span>
          </button>

          {onSendTestNotification && (
            <button
              type="button"
              onClick={onSendTestNotification}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors"
            >
              <Send className="w-3.5 h-3.5 text-[#FF6B2B]" />
              <span>Invia notifica di prova</span>
            </button>
          )}
        </div>
      </section>

      {/* PWA, Offline Cache & Privacy Controls */}
      <section className="q-card-elevated rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1E2026]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#050506] border border-white/[0.1] p-1.5 shrink-0 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={APP_LOGO_PATH}
                alt="Quantaly App"
                className="w-full h-full rounded-xl object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#FF6B2B] shrink-0" />
                <h3 className="font-display text-base font-bold text-[#F5F5F7] truncate">
                  App Quantaly (PWA), Cache &amp; Privacy
                </h3>
              </div>
              <p className="text-xs text-[#C7C7CC] mt-0.5">
                Rete: <strong className="text-[#F5F5F7]">{isOnline ? 'Online' : 'Offline'}</strong> ·{' '}
                {isInstalled ? (
                  <strong className="text-emerald-400">Installata come App nativa</strong>
                ) : (
                  <>
                    Pronta per l’installazione su{' '}
                    <strong className="text-[#F5F5F7]">{platformLabel}</strong>
                  </>
                )}
              </p>
            </div>
          </div>
          <PwaInstallButton />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleClearCache()}
            disabled={clearingCache}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#CBD5E1] flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5 text-[#FF6B2B]" />
            <span>{clearingCache ? 'Pulizia in corso...' : 'Svuota cache offline'}</span>
          </button>

          {onOpenLegal ? (
            <button
              type="button"
              onClick={onOpenLegal}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors"
            >
              <Shield className="w-3.5 h-3.5 text-[#FF6B2B]" />
              <span>Privacy & Cookie Policy</span>
            </button>
          ) : (
            <Link
              href="/privacy"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors"
            >
              <Shield className="w-3.5 h-3.5 text-[#FF6B2B]" />
              <span>Privacy & Cookie Policy</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleExportPersonalData}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#FF6B2B]" />
            <span>Esporta i miei dati (JSON · Art. 20 GDPR)</span>
          </button>

          <button
            type="button"
            onClick={() => legalService.openCookieConsentBanner()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors"
          >
            <Cookie className="w-3.5 h-3.5 text-[#FF6B2B]" />
            <span>Rivedi scelte cookie</span>
          </button>

          <a
            href={`/api/compliance/dpia?schoolName=${encodeURIComponent(
              schoolName || user.schoolName
            )}&schoolCode=${encodeURIComponent(schoolCode || user.miurCode || user.schoolCode || 'BETA-SANDBOX')}&dpoEmail=${encodeURIComponent(user.email)}`}
            download
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors"
          >
            <FileDown className="w-3.5 h-3.5 text-[#FF6B2B]" />
            <span>Scarica DPIA &amp; Registro GDPR (PDF)</span>
          </a>
        </div>
      </section>
    </div>
  );
}
