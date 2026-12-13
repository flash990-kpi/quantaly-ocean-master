'use client';

import React, { useState } from 'react';
import { Search, UserPlus, CheckCircle } from 'lucide-react';
import { userService, type PublicUserSummary } from '@/services/userService';

interface UserSearchModalProps {
  currentUserUid?: string;
  onClose: () => void;
  onSendInvite: (targetUidOrEmail: string, name: string) => void;
}

export default function UserSearchModal({
  currentUserUid,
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
      const users = await userService.listUsers(currentUserUid, 30);
      const filtered = users.filter(
        (u) => u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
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
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 max-w-lg w-full space-y-4 animate-in fade-in">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <Search className="w-4 h-4 text-cyan-400" /> Ricerca Utenti & Invio Inviti
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white text-xs font-bold"
          >
            ✕ Chiudi
          </button>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Cerca per nome o email utente..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-bold transition-all disabled:opacity-50"
          >
            Cerca
          </button>
        </form>

        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {loading ? (
            <p className="text-xs text-slate-400 text-center py-4">
              Ricerca in corso su Firestore...
            </p>
          ) : results.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">
              {hasSearched
                ? 'Nessun utente trovato con questo criterio.'
                : 'Inserisci un nome o un indirizzo email per cercare.'}
            </p>
          ) : (
            results.map((u) => (
              <div
                key={u.uid}
                className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between text-xs"
              >
                <div className="min-w-0 pr-2">
                  <p className="font-bold text-white truncate">{u.displayName}</p>
                  <p className="text-[10px] text-slate-400 truncate">{u.email}</p>
                </div>

                {sentMap[u.uid] ? (
                  <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1 flex-shrink-0">
                    <CheckCircle className="w-3.5 h-3.5" /> Invito Inviato
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleInvite(u)}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-[11px] transition-all flex items-center gap-1 flex-shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Connetti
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
