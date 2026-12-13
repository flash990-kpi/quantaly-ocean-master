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
} from 'lucide-react';
import { normalizeClientMiurCode, userService } from '@/services/userService';
import { legalService } from '@/services/legalService';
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
}

export default function ProfileSettings({
  user,
  onUpdateUser,
  onLogout,
  onOpenLegal,
}: ProfileSettingsProps) {
  const { toast } = useToast();
  const { isOnline, isInstalled, clearOfflineCache, shareNative } = usePwa();
  const [clearingCache, setClearingCache] = useState(false);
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
        className="relative overflow-hidden rounded-3xl p-6 border border-white/[0.12] flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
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

      {/* PWA, Offline Cache & Privacy Controls */}
      <section className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2026]">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-4 h-4 text-[#FF6B2B]" />
            <div>
              <h3 className="font-display text-base font-bold text-white">
                App Mobile (PWA), Cache & Privacy
              </h3>
              <p className="text-xs text-[#9A9DA6]">
                Stato rete: <strong className="text-white">{isOnline ? 'Online' : 'Offline'}</strong> ·
                Modalità:{' '}
                <strong className="text-white">{isInstalled ? 'App installata' : 'Browser web'}</strong>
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
