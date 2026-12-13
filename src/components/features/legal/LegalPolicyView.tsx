'use client';

import React, { useEffect, useState } from 'react';
import {
  Shield,
  Cookie,
  Lock,
  Unlock,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  UserPlus,
  X,
  FileDown,
} from 'lucide-react';
import { auth } from '@/lib/firebase';
import { legalService } from '@/services/legalService';
import { DEFAULT_LEGAL_POLICY, PRIMARY_OWNER_EMAIL } from '@/config/defaults';
import { useToast } from '@/context/ToastContext';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import type {
  CookieConsentPreferences,
  CookieTableEntry,
  LegalAdminAuthConfig,
  LegalPolicyDocument,
  LegalPolicySection,
  UserProfile,
} from '@/types';

interface LegalPolicyViewProps {
  /** Signed-in user profile if opened inside AppShell, or undefined on public /privacy route */
  user?: UserProfile | null;
}

type LegalTab = 'privacy' | 'cookies' | 'preferences';

export default function LegalPolicyView({ user }: LegalPolicyViewProps) {
  const { toast } = useToast();
  const [policy, setPolicy] = useState<LegalPolicyDocument>(DEFAULT_LEGAL_POLICY);
  const [activeSubTab, setActiveSubTab] = useState<LegalTab>('privacy');
  const [consent, setConsent] = useState<CookieConsentPreferences>({
    essential: true,
    preferences: false,
    workspace: false,
    consentedAt: '',
  });

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const saved = legalService.loadCookieConsent();
    if (saved) {
      setConsent(saved);
    }
  }, []);

  // Admin panel state (verified session kept strictly in React memory, never persisted in localStorage)
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [adminAuthConfig, setAdminAuthConfig] = useState<LegalAdminAuthConfig | null>(null);
  const [checkingAuthConfig, setCheckingAuthConfig] = useState(false);

  // Admin auth forms
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Admin editor draft
  const [draft, setDraft] = useState<LegalPolicyDocument>(DEFAULT_LEGAL_POLICY);
  const [authorizedEmails, setAuthorizedEmails] = useState<string[]>([PRIMARY_OWNER_EMAIL]);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newPasswordChange, setNewPasswordChange] = useState('');
  const [savingPolicy, setSavingPolicy] = useState(false);

  useEffect(() => {
    if (adminUnlocked) {
      const unsubscribe = legalService.subscribeLegalPolicy((liveDoc) => {
        setPolicy(liveDoc);
      });
      return () => unsubscribe();
    }

    let active = true;
    void legalService.fetchLegalPolicy().then((docData) => {
      if (active) {
        setPolicy(docData);
        setDraft(docData);
      }
    });
    return () => {
      active = false;
    };
  }, [adminUnlocked]);

  const currentSignedInEmail = user?.email || auth.currentUser?.email || null;

  const openAdminGate = async () => {
    setAuthError(null);
    setPasswordInput('');
    setConfirmPasswordInput('');
    setShowAdminModal(true);
    setCheckingAuthConfig(true);
    try {
      const [statusRes, fsConfig] = await Promise.all([
        fetch('/api/legal/auth')
          .then((r) => r.json() as Promise<{ envConfigured?: boolean }>)
          .catch(() => ({ envConfigured: false })),
        legalService.getAdminAuthConfig(),
      ]);
      setEnvConfigured(Boolean(statusRes.envConfigured));
      setAdminAuthConfig(fsConfig);
      if (fsConfig?.authorizedEmails?.length) {
        setAuthorizedEmails(fsConfig.authorizedEmails);
      }
    } finally {
      setCheckingAuthConfig(false);
    }
  };

  const needsFirstRunSetup = !envConfigured && !adminAuthConfig;

  const handleFirstRunSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!currentSignedInEmail || user?.isDemoUser) {
      setAuthError(
        'Accedi con il tuo account Google/Firebase amministratore prima di configurare la password.'
      );
      return;
    }

    if (passwordInput.trim().length < 8) {
      setAuthError('La password deve avere almeno 8 caratteri.');
      return;
    }

    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Le due password non coincidono.');
      return;
    }

    setAuthBusy(true);
    try {
      const res = await fetch('/api/legal/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'hash-setup', password: passwordInput }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        saltHex?: string;
        hashHex?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.saltHex || !data.hashHex) {
        throw new Error(data.error || 'Impossibile generare l’hash sicuro.');
      }

      const nextConfig: LegalAdminAuthConfig = {
        saltHex: data.saltHex,
        hashHex: data.hashHex,
        algorithm: 'scrypt',
        authorizedEmails: Array.from(
          new Set([PRIMARY_OWNER_EMAIL, currentSignedInEmail.toLowerCase()])
        ),
        updatedAt: new Date().toISOString(),
        updatedBy: currentSignedInEmail,
      };

      await legalService.saveAdminAuthConfig(nextConfig);
      setAdminAuthConfig(nextConfig);
      setAuthorizedEmails(nextConfig.authorizedEmails);
      setDraft(policy);
      setAdminUnlocked(true);
      setShowAdminModal(false);
      setPasswordInput('');
      setConfirmPasswordInput('');
      toast({
        title: 'Password amministratore configurata',
        description: 'Hash scrypt salvato su Firestore in modalità serverless-safe.',
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Errore durante il salvataggio. Verifica di aver effettuato l’accesso con un account verificato.';
      setAuthError(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (!currentSignedInEmail || user?.isDemoUser) {
      setAuthError(
        'Effettua prima l’accesso con il tuo account Google/Firebase autorizzato per salvare su Firestore.'
      );
      return;
    }

    setAuthBusy(true);
    try {
      const res = await fetch('/api/legal/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          password: passwordInput,
          saltHex: adminAuthConfig?.saltHex,
          hashHex: adminAuthConfig?.hashHex,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        source?: 'env' | 'firestore';
        error?: string;
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Password non corretta.');
      }

      // If env password verified on a brand-new DB, bootstrap allowlist with the signed-in admin email
      if (data.source === 'env' && !adminAuthConfig && currentSignedInEmail) {
        try {
          const bootstrapConfig: LegalAdminAuthConfig = {
            saltHex: '',
            hashHex: '',
            algorithm: 'scrypt',
            authorizedEmails: Array.from(
              new Set([PRIMARY_OWNER_EMAIL, currentSignedInEmail.toLowerCase()])
            ),
            updatedAt: new Date().toISOString(),
            updatedBy: currentSignedInEmail,
          };
          await legalService.saveAdminAuthConfig(bootstrapConfig);
          setAdminAuthConfig(bootstrapConfig);
          setAuthorizedEmails(bootstrapConfig.authorizedEmails);
        } catch {
          // Existing allowlist still governs Firestore rules
        }
      }

      setDraft(policy);
      setAdminUnlocked(true);
      setShowAdminModal(false);
      setPasswordInput('');
      toast({
        title: 'Modalità Amministratore attiva',
        description: 'Ora puoi modificare Privacy e Cookie Policy per tutti gli utenti.',
        variant: 'success',
      });
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Verifica fallita.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePublishPolicy = async () => {
    setSavingPolicy(true);
    try {
      await legalService.publishLegalPolicy({
        ...draft,
        updatedBy: currentSignedInEmail || PRIMARY_OWNER_EMAIL,
      });
      toast({
        title: 'Informativa pubblicata globalmente',
        description: 'Tutti gli utenti vedranno immediatamente la versione aggiornata.',
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Permessi insufficienti per pubblicare.';
      toast({
        title: 'Pubblicazione non riuscita',
        description: `${msg} Verifica che il tuo account (${currentSignedInEmail || 'non connesso'}) sia tra le email amministratore autorizzate.`,
        variant: 'error',
      });
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleAddAuthorizedEmail = async () => {
    const cleaned = newAdminEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) return;

    const updatedList = Array.from(new Set([PRIMARY_OWNER_EMAIL, ...authorizedEmails, cleaned]));
    try {
      const baseConfig: LegalAdminAuthConfig = adminAuthConfig || {
        saltHex: '',
        hashHex: '',
        algorithm: 'scrypt',
        authorizedEmails: updatedList,
        updatedAt: new Date().toISOString(),
        updatedBy: currentSignedInEmail || PRIMARY_OWNER_EMAIL,
      };
      const nextConfig: LegalAdminAuthConfig = {
        ...baseConfig,
        authorizedEmails: updatedList,
        updatedAt: new Date().toISOString(),
        updatedBy: currentSignedInEmail || PRIMARY_OWNER_EMAIL,
      };
      await legalService.saveAdminAuthConfig(nextConfig);
      setAdminAuthConfig(nextConfig);
      setAuthorizedEmails(updatedList);
      setNewAdminEmail('');
      toast({
        title: 'Email amministratore aggiunta',
        description: `${cleaned} può ora pubblicare aggiornamenti alle policy su Firestore.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      toast({
        title: 'Errore salvataggio email',
        description: err instanceof Error ? err.message : 'Permessi Firestore insufficienti.',
        variant: 'error',
      });
    }
  };

  const handleRemoveAuthorizedEmail = async (emailToRemove: string) => {
    if (emailToRemove.toLowerCase() === PRIMARY_OWNER_EMAIL.toLowerCase()) return;
    const updatedList = authorizedEmails.filter((e) => e !== emailToRemove);
    try {
      const nextConfig: LegalAdminAuthConfig = {
        saltHex: adminAuthConfig?.saltHex || '',
        hashHex: adminAuthConfig?.hashHex || '',
        algorithm: 'scrypt',
        authorizedEmails: updatedList,
        updatedAt: new Date().toISOString(),
        updatedBy: currentSignedInEmail || PRIMARY_OWNER_EMAIL,
      };
      await legalService.saveAdminAuthConfig(nextConfig);
      setAdminAuthConfig(nextConfig);
      setAuthorizedEmails(updatedList);
    } catch (err: unknown) {
      toast({
        title: 'Errore rimozione email',
        description: err instanceof Error ? err.message : 'Operazione non riuscita.',
        variant: 'error',
      });
    }
  };

  const handleRotatePassword = async () => {
    if (newPasswordChange.trim().length < 8) {
      toast({
        title: 'Password troppo corta',
        description: 'Usa almeno 8 caratteri per la nuova password amministratore.',
        variant: 'warning',
      });
      return;
    }
    try {
      const res = await fetch('/api/legal/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'hash-setup', password: newPasswordChange }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        saltHex?: string;
        hashHex?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.saltHex || !data.hashHex) {
        throw new Error(data.error || 'Errore generazione hash.');
      }
      const nextConfig: LegalAdminAuthConfig = {
        saltHex: data.saltHex,
        hashHex: data.hashHex,
        algorithm: 'scrypt',
        authorizedEmails,
        updatedAt: new Date().toISOString(),
        updatedBy: currentSignedInEmail || PRIMARY_OWNER_EMAIL,
      };
      await legalService.saveAdminAuthConfig(nextConfig);
      setAdminAuthConfig(nextConfig);
      setNewPasswordChange('');
      toast({
        title: 'Password amministratore aggiornata',
        description: 'Il nuovo hash scrypt è stato salvato su Firestore.',
        variant: 'success',
      });
    } catch (err: unknown) {
      toast({
        title: 'Aggiornamento fallito',
        description: err instanceof Error ? err.message : 'Riprova tra qualche istante.',
        variant: 'error',
      });
    }
  };

  const handleSaveUserConsent = (next: { preferences: boolean; workspace: boolean }) => {
    const saved = legalService.saveCookieConsent(next);
    setConsent(saved);
    toast({
      title: 'Preferenze cookie salvate',
      description: 'Le tue scelte sono state applicate su questo dispositivo.',
      variant: 'success',
    });
  };

  const updateSection = (
    key: 'privacySections' | 'cookieSections',
    index: number,
    patch: Partial<LegalPolicySection>
  ) => {
    setDraft((prev) => ({
      ...prev,
      [key]: prev[key].map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }));
  };

  const addSection = (key: 'privacySections' | 'cookieSections') => {
    setDraft((prev) => ({
      ...prev,
      [key]: [
        ...prev[key],
        {
          id: `${key}-${Date.now()}`,
          heading: 'Nuova sezione',
          body: 'Inserisci qui il testo informativo per tutti gli utenti.',
        },
      ],
    }));
  };

  const removeSection = (key: 'privacySections' | 'cookieSections', index: number) => {
    setDraft((prev) => ({
      ...prev,
      [key]: prev[key].filter((_, idx) => idx !== index),
    }));
  };

  const updateCookieRow = (index: number, patch: Partial<CookieTableEntry>) => {
    setDraft((prev) => ({
      ...prev,
      cookieTable: prev.cookieTable.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    }));
  };

  const addCookieRow = () => {
    setDraft((prev) => ({
      ...prev,
      cookieTable: [
        ...prev.cookieTable,
        {
          id: `cookie-${Date.now()}`,
          name: 'nuovo_cookie',
          category: 'Essenziali',
          purpose: 'Finalità tecnica del cookie',
          duration: 'Sessione',
        },
      ],
    }));
  };

  const removeCookieRow = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      cookieTable: prev.cookieTable.filter((_, idx) => idx !== index),
    }));
  };

  return (
    <div className="space-y-6">
      {/* Focal Legal Header with Localized Aurora */}
      <div className="relative overflow-hidden bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <AuroraBackdrop variant="header" />

        <div className="relative z-10 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
            <Shield className="w-3.5 h-3.5" />
            <span>Trasparenza GDPR · Versione {policy.version}</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">{policy.title}</h2>
          <p className="text-xs sm:text-sm text-[#9A9DA6] max-w-2xl leading-relaxed">
            {policy.summary}
          </p>
          <p className="text-[11px] text-[#6B6E77] tabular-nums pt-0.5">
            In vigore dal {policy.effectiveDate}
            {mounted && policy.updatedAt
              ? ` · Ultimo aggiornamento: ${new Date(policy.updatedAt).toLocaleString('it-IT', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Europe/Rome',
                })}`
              : ''}
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2 flex-shrink-0">
          <a
            href={`/api/compliance/dpia?schoolName=${encodeURIComponent(
              user?.schoolName || 'Istituto Scolastico Partner Quantaly'
            )}&schoolCode=${encodeURIComponent(user?.schoolCode || '')}&dpoEmail=${encodeURIComponent(
              user?.email || 'dpo@istituto.edu.it'
            )}`}
            download
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            <span>Scarica DPIA GDPR (PDF)</span>
          </a>

          {adminUnlocked ? (
            <button
              type="button"
              onClick={() => setAdminUnlocked(false)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1A120E] border border-[#FF6B2B]/50 text-[#FF6B2B] text-xs font-semibold flex items-center gap-2 transition-colors"
            >
              <Unlock className="w-4 h-4" />
              <span>Blocca editor admin</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void openAdminGate()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white text-xs font-semibold flex items-center gap-2 transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-[#FF6B2B]" />
              <span>Modifica Admin</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-5 border-b border-[#1E2026] overflow-x-auto no-scrollbar whitespace-nowrap">
        {[
          { id: 'privacy', label: 'Informativa Privacy', icon: Shield },
          { id: 'cookies', label: 'Cookie Policy & Tabella', icon: Cookie },
          { id: 'preferences', label: 'Le tue preferenze Cookie', icon: CheckCircle2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id as LegalTab)}
              className={`pb-3 text-sm font-semibold border-b-2 flex items-center gap-2 transition-colors flex-shrink-0 ${
                active
                  ? 'border-[#FF6B2B] text-white'
                  : 'border-transparent text-[#6B6E77] hover:text-[#CBD5E1]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ADMIN LIVE EDITOR PANEL (Strictly unlocked after server password verification) */}
      {adminUnlocked && (
        <section className="bg-[#0D0E10] border border-[#FF6B2B]/40 rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E2026]">
            <div>
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#FF6B2B]" />
                <span>Editor Globale Privacy & Cookie Policy</span>
              </h3>
              <p className="text-xs text-[#9A9DA6] mt-0.5">
                Ogni modifica pubblicata qui si aggiorna in tempo reale per tutti gli utenti
                (connessi e visitatori su /privacy).
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handlePublishPolicy()}
              disabled={savingPolicy}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50 self-start sm:self-auto"
            >
              <Save className="w-4 h-4" />
              <span>{savingPolicy ? 'Pubblicazione...' : 'Pubblica per tutti gli utenti'}</span>
            </button>
          </div>

          {/* Core metadata */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">Titolo documento</label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">Versione</label>
              <input
                type="text"
                value={draft.version}
                onChange={(e) => setDraft((p) => ({ ...p, version: e.target.value }))}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#CBD5E1]">Data efficacia</label>
              <input
                type="date"
                value={draft.effectiveDate}
                onChange={(e) => setDraft((p) => ({ ...p, effectiveDate: e.target.value }))}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Sintesi introduttiva</label>
            <textarea
              rows={2}
              value={draft.summary}
              onChange={(e) => setDraft((p) => ({ ...p, summary: e.target.value }))}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
            />
          </div>

          {/* Privacy Sections Editor */}
          <div className="space-y-3 pt-2 border-t border-[#1E2026]">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-white">
                Sezioni Informativa Privacy ({draft.privacySections.length})
              </h4>
              <button
                type="button"
                onClick={() => addSection('privacySections')}
                className="px-3 py-1.5 rounded-lg bg-[#141518] border border-[#262930] text-xs font-medium text-[#FF6B2B] flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Aggiungi sezione
              </button>
            </div>
            <div className="space-y-3">
              {draft.privacySections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="bg-[#050506] border border-[#1E2026] rounded-xl p-4 space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={sec.heading}
                      onChange={(e) =>
                        updateSection('privacySections', idx, { heading: e.target.value })
                      }
                      className="flex-1 bg-[#0D0E10] border border-[#222429] rounded-lg px-3 py-1.5 text-sm font-semibold text-white focus:outline-none focus:border-[#FF6B2B]"
                    />
                    {draft.privacySections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSection('privacySections', idx)}
                        className="p-2 text-[#6B6E77] hover:text-rose-400"
                        aria-label="Rimuovi sezione"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={sec.body}
                    onChange={(e) =>
                      updateSection('privacySections', idx, { body: e.target.value })
                    }
                    className="w-full bg-[#0D0E10] border border-[#222429] rounded-lg px-3 py-2 text-xs text-[#E5E7EB] leading-relaxed focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Cookie Sections Editor */}
          <div className="space-y-3 pt-2 border-t border-[#1E2026]">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-white">
                Sezioni Cookie Policy ({draft.cookieSections.length})
              </h4>
              <button
                type="button"
                onClick={() => addSection('cookieSections')}
                className="px-3 py-1.5 rounded-lg bg-[#141518] border border-[#262930] text-xs font-medium text-[#FF6B2B] flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Aggiungi sezione
              </button>
            </div>
            <div className="space-y-3">
              {draft.cookieSections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="bg-[#050506] border border-[#1E2026] rounded-xl p-4 space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={sec.heading}
                      onChange={(e) =>
                        updateSection('cookieSections', idx, { heading: e.target.value })
                      }
                      className="flex-1 bg-[#0D0E10] border border-[#222429] rounded-lg px-3 py-1.5 text-sm font-semibold text-white focus:outline-none focus:border-[#FF6B2B]"
                    />
                    {draft.cookieSections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSection('cookieSections', idx)}
                        className="p-2 text-[#6B6E77] hover:text-rose-400"
                        aria-label="Rimuovi sezione"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={sec.body}
                    onChange={(e) => updateSection('cookieSections', idx, { body: e.target.value })}
                    className="w-full bg-[#0D0E10] border border-[#222429] rounded-lg px-3 py-2 text-xs text-[#E5E7EB] leading-relaxed focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Cookie Table Editor */}
          <div className="space-y-3 pt-2 border-t border-[#1E2026]">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-white">
                Tabella Cookie & Storage ({draft.cookieTable.length})
              </h4>
              <button
                type="button"
                onClick={addCookieRow}
                className="px-3 py-1.5 rounded-lg bg-[#141518] border border-[#262930] text-xs font-medium text-[#FF6B2B] flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Aggiungi voce
              </button>
            </div>
            <div className="space-y-2.5">
              {draft.cookieTable.map((row, idx) => (
                <div
                  key={row.id}
                  className="bg-[#050506] border border-[#1E2026] rounded-xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) => updateCookieRow(idx, { name: e.target.value })}
                    placeholder="Nome"
                    className="sm:col-span-3 bg-[#0D0E10] border border-[#222429] rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <select
                    value={row.category}
                    onChange={(e) =>
                      updateCookieRow(idx, {
                        category: e.target.value as CookieTableEntry['category'],
                      })
                    }
                    className="sm:col-span-2 bg-[#0D0E10] border border-[#222429] rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    <option value="Essenziali">Essenziali</option>
                    <option value="Preferenze BES/DSA">Preferenze BES/DSA</option>
                    <option value="Workspace & Media">Workspace & Media</option>
                  </select>
                  <input
                    type="text"
                    value={row.purpose}
                    onChange={(e) => updateCookieRow(idx, { purpose: e.target.value })}
                    placeholder="Finalità"
                    className="sm:col-span-4 bg-[#0D0E10] border border-[#222429] rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={row.duration}
                    onChange={(e) => updateCookieRow(idx, { duration: e.target.value })}
                    placeholder="Durata"
                    className="sm:col-span-2 bg-[#0D0E10] border border-[#222429] rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => removeCookieRow(idx)}
                    className="sm:col-span-1 p-1.5 text-[#6B6E77] hover:text-rose-400 justify-self-end"
                    aria-label="Rimuovi cookie"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Admin Security & Authorized Emails Allowlist */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-[#1E2026]">
            <div className="bg-[#050506] border border-[#1E2026] rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#FF6B2B]" />
                <h4 className="font-display text-sm font-bold text-white">
                  Account Admin autorizzati su Firestore
                </h4>
              </div>
              <p className="text-xs text-[#9A9DA6]">
                Aggiungi eventuali altri tuoi account Google/email per poter pubblicare le policy
                senza blocchi dalle Firestore Rules.
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  placeholder="altra-email@esempio.it"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  className="flex-1 bg-[#0D0E10] border border-[#222429] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                />
                <button
                  type="button"
                  onClick={() => void handleAddAuthorizedEmail()}
                  className="px-3 py-1.5 rounded-lg bg-white text-[#050506] text-xs font-semibold"
                >
                  Aggiungi
                </button>
              </div>
              <div className="space-y-1.5">
                {authorizedEmails.map((em) => (
                  <div
                    key={em}
                    className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[#0D0E10] border border-[#1E2026]"
                  >
                    <span className="text-[#CBD5E1] truncate">{em}</span>
                    {em.toLowerCase() !== PRIMARY_OWNER_EMAIL.toLowerCase() && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveAuthorizedEmail(em)}
                        className="text-[#6B6E77] hover:text-rose-400 ml-2"
                        aria-label={`Rimuovi ${em}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#050506] border border-[#1E2026] rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#FF6B2B]" />
                <h4 className="font-display text-sm font-bold text-white">
                  Sicurezza Password Admin (Serverless-safe)
                </h4>
              </div>
              {envConfigured ? (
                <p className="text-xs text-emerald-400 leading-relaxed">
                  Variabile d’ambiente <code className="font-mono">LEGAL_ADMIN_PASSWORD</code>{' '}
                  attiva sul server: la verifica usa questa variabile prioritaria su Vercel/Cloud.
                </p>
              ) : (
                <>
                  <p className="text-xs text-[#9A9DA6] leading-relaxed">
                    L’hash crittografico <code className="text-white">scrypt</code> è salvato su
                    Firestore (nessun file su disco). Puoi ruotare la password qui sotto o impostare{' '}
                    <code className="text-white">LEGAL_ADMIN_PASSWORD</code> nelle variabili
                    d’ambiente in produzione.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      placeholder="Nuova password (min. 8 caratteri)"
                      value={newPasswordChange}
                      onChange={(e) => setNewPasswordChange(e.target.value)}
                      className="flex-1 bg-[#0D0E10] border border-[#222429] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRotatePassword()}
                      className="px-3 py-1.5 rounded-lg bg-[#141518] border border-[#262930] text-white text-xs font-semibold hover:bg-[#1C1E24]"
                    >
                      Aggiorna
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {/* PUBLIC READER VIEWS (Zero raw HTML injection — pure structured React typography) */}
      {activeSubTab === 'privacy' && (
        <div className="space-y-4">
          {policy.privacySections.map((section) => (
            <article
              key={section.id}
              className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6 space-y-2.5"
            >
              <h3 className="font-display text-base sm:text-lg font-bold text-white">
                {section.heading}
              </h3>
              <p className="text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
                {section.body}
              </p>
            </article>
          ))}
        </div>
      )}

      {activeSubTab === 'cookies' && (
        <div className="space-y-5">
          <div className="space-y-4">
            {policy.cookieSections.map((section) => (
              <article
                key={section.id}
                className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6 space-y-2"
              >
                <h3 className="font-display text-base sm:text-lg font-bold text-white">
                  {section.heading}
                </h3>
                <p className="text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
                  {section.body}
                </p>
              </article>
            ))}
          </div>

          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1E2026]">
              <h3 className="font-display text-base font-bold text-white">
                Registro Cookie e Archiviazione Locale
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E2026] text-[#6B6E77]">
                    <th className="py-3 px-5 font-medium">Nome / Tecnologia</th>
                    <th className="py-3 px-4 font-medium">Categoria</th>
                    <th className="py-3 px-4 font-medium">Finalità</th>
                    <th className="py-3 px-5 font-medium">Durata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2026]">
                  {policy.cookieTable.map((row) => (
                    <tr key={row.id} className="hover:bg-[#141518]/50">
                      <td className="py-3 px-5 font-medium text-white">{row.name}</td>
                      <td className="py-3 px-4 text-[#FF6B2B] font-medium">{row.category}</td>
                      <td className="py-3 px-4 text-[#CBD5E1]">{row.purpose}</td>
                      <td className="py-3 px-5 text-[#9A9DA6]">{row.duration}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'preferences' && (
        <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6 space-y-5 max-w-2xl">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Gestisci il tuo consenso Cookie
            </h3>
            <p className="text-xs text-[#9A9DA6] mt-1">
              Le preferenze si applicano immediatamente su questo browser e possono essere modificate
              in qualsiasi momento.
            </p>
          </div>

          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-[#050506] border border-[#1E2026] flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white">Cookie tecnici essenziali & PWA</p>
                <p className="text-xs text-[#9A9DA6] mt-0.5">
                  Necessari per autenticazione Firebase, sicurezza sessione e modalità offline.
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-400 flex-shrink-0">
                Sempre attivi
              </span>
            </div>

            <label className="p-4 rounded-xl bg-[#050506] border border-[#1E2026] flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-white">
                  Preferenze BES/DSA & Aurora Boreale
                </p>
                <p className="text-xs text-[#9A9DA6] mt-0.5">
                  Salva font accessibili, scala caratteri, filtri Irlen e colori Aurora in locale.
                </p>
              </div>
              <input
                type="checkbox"
                checked={consent.preferences}
                onChange={(e) =>
                  setConsent((prev) => ({ ...prev, preferences: e.target.checked }))
                }
                className="w-5 h-5 accent-[#FF6B2B] flex-shrink-0"
              />
            </label>

            <label className="p-4 rounded-xl bg-[#050506] border border-[#1E2026] flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-white">
                  Sessione Google Workspace & Media
                </p>
                <p className="text-xs text-[#9A9DA6] mt-0.5">
                  Consente la connessione a Google Classroom, Calendar, Tasks, Drive e Meet.
                </p>
              </div>
              <input
                type="checkbox"
                checked={consent.workspace}
                onChange={(e) => setConsent((prev) => ({ ...prev, workspace: e.target.checked }))}
                className="w-5 h-5 accent-[#FF6B2B] flex-shrink-0"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => handleSaveUserConsent({ preferences: false, workspace: false })}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors"
            >
              Solo essenziali
            </button>
            <button
              type="button"
              onClick={() => handleSaveUserConsent({ preferences: true, workspace: true })}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors"
            >
              Accetta tutti
            </button>
            <button
              type="button"
              onClick={() =>
                handleSaveUserConsent({
                  preferences: consent.preferences,
                  workspace: consent.workspace,
                })
              }
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white text-xs font-semibold transition-colors"
            >
              Salva preferenze selezionate
            </button>
          </div>
        </div>
      )}

      {/* ADMIN PASSWORD GATE MODAL */}
      {showAdminModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Autenticazione Amministratore Policy"
        >
          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E2026]">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#FF6B2B]" />
                <h3 className="font-display text-base font-bold text-white">
                  {needsFirstRunSetup
                    ? 'Setup Password Amministratore'
                    : 'Sblocca Editor Globale Policy'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="p-1.5 text-[#9A9DA6] hover:text-white"
                aria-label="Chiudi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checkingAuthConfig ? (
              <p className="text-xs text-[#9A9DA6] py-4 text-center">
                Verifica configurazione sicurezza in corso...
              </p>
            ) : needsFirstRunSetup ? (
              <form onSubmit={handleFirstRunSetup} className="space-y-4">
                <p className="text-xs text-[#9A9DA6] leading-relaxed">
                  Primo accesso amministratore: imposta una password dedicata (min. 8 caratteri).
                  Verrà salvato solo un hash crittografico <strong className="text-white">scrypt</strong>{' '}
                  su Firestore (persistente anche su serverless/Vercel).
                </p>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">Nuova Password Admin</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Almeno 8 caratteri..."
                    className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">Conferma Password</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Ripeti password..."
                    className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>

                {authError && (
                  <p className="text-xs text-rose-400 flex items-start gap-1.5">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {authBusy ? 'Salvataggio sicuro...' : 'Imposta password e apri editor'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyAdminPassword} className="space-y-4">
                <p className="text-xs text-[#9A9DA6] leading-relaxed">
                  Inserisci la password amministratore per modificare Privacy e Cookie Policy per
                  tutti gli utenti. Account attivo:{' '}
                  <strong className="text-white">{currentSignedInEmail || 'Non connesso'}</strong>.
                </p>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">Password Admin</label>
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Inserisci password amministratore..."
                    className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>

                {authError && (
                  <p className="text-xs text-rose-400 flex items-start gap-1.5">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {authBusy ? 'Verifica in corso...' : 'Sblocca Editor Globale'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
