'use client';

import React, { useState } from 'react';
import { Search, UserPlus, CheckCircle2, X } from 'lucide-react';
import { userService, type PublicUserSummary } from '@/services/userService';

interface UserSearchModalProps {
  currentUserUid?: string;
  currentUserMiurCode?: string;
  onClose: () => void;
  onSendInvite: (targetUidOrEmail: string, name: string) => void;
}

export default function UserSearchModal({
  currentUserUid,
  currentUserMiurCode,
  onClose,
  onSendInvite,
}: UserSearchModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<PublicUserSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [sentMap, setSentMap] = useState<Record<string, boolean>>({});

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;

    setLoading(true);
    setHasSearched(true);
    try {
      const users = await userService.listUsers(currentUserUid, 40, currentUserMiurCode);
      const filtered = users.filter(
        (u) =>
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.userCode.toLowerCase().includes(q)
      );
      setResults(filtered);
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = (user: PublicUserSummary) => {
    onSendInvite(user.uid, user.displayName);
    setSentMap((prev) => ({ ...prev, [user.uid]: true }));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#1E2026]">
          <h3 className="font-display text-base font-bold text-white">
            Cerca utenti nella scuola
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[#9A9DA6] hover:text-white p-1 rounded-md transition-colors"
            aria-label="Chiudi ricerca"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6B6E77] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cerca per nome, email o codice QNT-..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#050506] border border-[#222429] rounded-xl pl-9 pr-3 py-2 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors disabled:opacity-50"
          >
            Cerca
          </button>
        </form>

        <div className="max-h-72 overflow-y-auto divide-y divide-[#1E2026]">
          {loading ? (
            <p className="text-xs text-[#9A9DA6] text-center py-8">Ricerca su Firestore...</p>
          ) : results.length === 0 ? (
            <p className="text-xs text-[#6B6E77] text-center py-8">
              {hasSearched
                ? 'Nessun utente trovato con questo criterio.'
                : 'Inserisci un nome, email o codice QNT-XXXXXX per cercare.'}
            </p>
          ) : (
            results.map((u) => (
              <div
                key={u.uid}
                className="py-3 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{u.displayName}</p>
                  <p className="text-xs text-[#6B6E77] truncate">
                    {u.email} · <span className="font-mono text-[#FF6B2B]">{u.userCode}</span>
                  </p>
                </div>

                {sentMap[u.uid] ? (
                  <span className="text-xs text-emerald-400 font-medium flex items-center gap-1.5 flex-shrink-0">
                    <CheckCircle2 className="w-4 h-4" /> Invitato
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleInvite(u)}
                    className="px-3 py-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white text-xs font-medium flex items-center gap-1.5 transition-colors flex-shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#FF6B2B]" /> Connetti
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
