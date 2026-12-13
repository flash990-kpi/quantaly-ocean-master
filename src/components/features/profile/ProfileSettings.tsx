'use client';

import React, { useState } from 'react';
import { Save, LogOut, Copy, Check, KeyRound } from 'lucide-react';
import { userService } from '@/services/userService';
import { useToast } from '@/context/ToastContext';
import type { UserProfile, UserRole } from '@/types';

interface ProfileSettingsProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
  onLogout: () => void;
}

export default function ProfileSettings({
  user,
  onUpdateUser,
  onLogout,
}: ProfileSettingsProps) {
  const { toast } = useToast();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [schoolName, setSchoolName] = useState(user.schoolName);
  const [role, setRole] = useState<UserRole>(user.role);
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
        title: 'Codice utente copiato',
        description: `Condividi ${user.userCode} per farti aggiungere nella Chat E2EE.`,
        variant: 'success',
      });
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated: UserProfile = {
        ...user,
        displayName: displayName.trim() || user.displayName,
        schoolName: schoolName.trim() || user.schoolName,
        role,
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
              {user.qntTokens.toLocaleString('it-IT')} $QNT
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

      {/* Permanent Immutable User Code Card */}
      <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ambient-copper">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1A120E] border border-[#FF6B2B]/35 flex items-center justify-center text-[#FF6B2B] shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#FF6B2B]">
              Codice Utente Permanente
            </p>
            <p className="font-mono text-xl font-bold text-white tracking-wider mt-0.5 select-all">
              {user.userCode}
            </p>
            <p className="text-xs text-[#9A9DA6] mt-1">
              Questo codice è assegnato alla tua iscrizione e resta sempre lo stesso. Condividilo
              per ricevere contatti nella Chat E2EE.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyCode()}
          className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors shrink-0 self-start sm:self-center"
        >
          {copiedCode ? (
            <Check className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>{copiedCode ? 'Copiato' : 'Copia codice'}</span>
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#CBD5E1]">Ruolo</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
            >
              <option value="student">Studente</option>
              <option value="teacher">Docente</option>
              <option value="headmaster">Dirigente</option>
            </select>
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
            className="px-5 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Salvataggio...' : 'Salva modifiche'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
