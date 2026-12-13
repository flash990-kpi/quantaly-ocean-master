'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  MessageSquare,
  ShieldCheck,
  UserPlus,
  PhoneCall,
  Video,
  Lock,
  Send,
  AlertCircle,
  Eye,
} from 'lucide-react';
import type { ChatMessage, UserProfile } from '@/types';
import PublicProfileModal from '@/components/modals/PublicProfileModal';
import { contactsService } from '@/lib/workspaceService';
import { userService, type PublicUserSummary } from '@/services/userService';
import { communityService } from '@/services/communityService';
import { useToast } from '@/context/ToastContext';

interface CommunityViewProps {
  user: UserProfile;
  onRewardTokens: (amount: number, reason: string) => void;
}

export default function CommunityView({ user }: CommunityViewProps) {
  const { toast } = useToast();
  const [contactsCount, setContactsCount] = useState(0);
  const [firestoreUsers, setFirestoreUsers] = useState<PublicUserSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChatUser, setActiveChatUser] = useState<PublicUserSummary | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [moderationNotice, setModerationNotice] = useState<string | null>(null);
  const [selectedProfileUser, setSelectedProfileUser] = useState<UserProfile | null>(null);

  const loadDirectory = useCallback(async () => {
    const [peopleRes, usersList] = await Promise.all([
      contactsService.listContacts(10).catch(() => null),
      userService.listUsers(user.uid, 25),
    ]);

    if (Array.isArray(peopleRes?.connections)) {
      setContactsCount(peopleRes.connections.length);
    }
    setFirestoreUsers(usersList);
  }, [user.uid]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (!activeChatUser || user.isDemoUser) {
      setChatMessages([]);
      return;
    }

    const unsubscribe = communityService.subscribeToConversation(
      user.uid,
      activeChatUser.uid,
      (msgs) => setChatMessages(msgs)
    );
    return () => unsubscribe();
  }, [activeChatUser, user.uid, user.isDemoUser]);

  const handleSendInvite = async (target: Pick<UserProfile, 'uid' | 'displayName'>) => {
    await communityService.sendInvite(user, target.uid);
    toast({
      title: 'Invito inviato',
      description: `Richiesta di connessione inviata a ${target.displayName}.`,
      variant: 'success',
    });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || !activeChatUser || isSending) return;

    setIsSending(true);
    setModerationNotice(null);

    try {
      const result = await communityService.sendModeratedMessage(
        user.uid,
        activeChatUser.uid,
        trimmed,
        user.isDemoUser
      );

      if (user.isDemoUser) {
        setChatMessages((prev) => [...prev, result.message]);
      }

      if (result.isToxic) {
        setModerationNotice(
          `⚠️ Protocollo HITL Moderazione: ${result.flaggedReason || 'Il messaggio richiede verifica dal moderatore.'}`
        );
      }

      setInputText('');
    } catch {
      toast({
        title: 'Invio non riuscito',
        description: 'Impossibile inviare il messaggio in questo momento.',
        variant: 'error',
      });
    } finally {
      setIsSending(false);
    }
  };

  const filteredUsers = firestoreUsers.filter(
    (u) =>
      u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" /> Rubrica & Social Network Scolastico
          </h2>
          <p className="text-xs text-slate-400">
            Directory utenti Firestore{contactsCount > 0 ? ` (${contactsCount} contatti Google)` : ''}{' '}
            e messaggistica con filtro di moderazione HITL.
          </p>
        </div>

        <span className="text-[11px] font-mono px-3 py-1.5 rounded-xl bg-cyan-950 text-cyan-300 border border-cyan-800 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-cyan-400" /> Moderazione HITL Attiva
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-4">
          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-white">Cerca Utenti</span>
              <span className="text-[10px] text-slate-400 font-mono">
                {firestoreUsers.length} Registrati
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Cerca per nome o email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {filteredUsers.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Nessun altro utente trovato su Firestore.
                </p>
              ) : (
                filteredUsers.map((u) => (
                  <div
                    key={u.uid}
                    className="p-3 rounded-2xl bg-slate-950 border border-slate-800/80 flex items-center justify-between text-xs hover:border-cyan-500/40 transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedProfileUser(u)}
                      className="text-left flex-1 group min-w-0 pr-2"
                    >
                      <p className="font-bold text-white group-hover:text-cyan-400 transition-colors flex items-center gap-1.5 truncate">
                        {u.displayName}
                        <Eye className="w-3 h-3 text-slate-500 group-hover:text-cyan-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">{u.email}</p>
                    </button>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveChatUser(u)}
                        className="px-2.5 py-1.5 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold text-[10px]"
                      >
                        Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSendInvite(u)}
                        className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
                        title="Invia Invito"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2">
          {activeChatUser ? (
            <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col justify-between h-[520px]">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-purple-600 flex items-center justify-center text-white font-bold text-xs">
                    {activeChatUser.displayName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-bold text-xs text-white">{activeChatUser.displayName}</h3>
                    <p className="text-[10px] text-emerald-400 flex items-center gap-1 font-mono">
                      <Lock className="w-3 h-3" /> Filtro Moderazione HITL
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      toast({
                        title: 'Chiamata Vocale non configurata',
                        description:
                          'Per le chiamate in tempo reale usa la sezione Aula Virtuale (Google Meet).',
                        variant: 'info',
                      })
                    }
                    className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
                    title="Chiamata vocale"
                  >
                    <PhoneCall className="w-4 h-4 text-cyan-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      toast({
                        title: 'Videochiamata tramite Aula Virtuale',
                        description:
                          'Avvia una stanza Google Meet nella scheda Aula Virtuale per videochiamare.',
                        variant: 'info',
                      })
                    }
                    className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
                    title="Videochiamata"
                  >
                    <Video className="w-4 h-4 text-purple-400" />
                  </button>
                </div>
              </div>

              {moderationNotice && (
                <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/50 text-[11px] text-amber-200 flex items-center gap-2 my-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <span>{moderationNotice}</span>
                </div>
              )}

              <div className="flex-1 overflow-y-auto space-y-3 py-3 pr-1">
                {chatMessages.length === 0 ? (
                  <div className="text-center my-auto py-12 space-y-2">
                    <Lock className="w-8 h-8 text-cyan-400 mx-auto" />
                    <p className="text-xs text-slate-400">
                      I messaggi scambiati passano attraverso il filtro di moderazione HITL.
                    </p>
                  </div>
                ) : (
                  chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-2xl max-w-sm text-xs space-y-1 ${
                        msg.senderUid === user.uid
                          ? 'ml-auto bg-cyan-950/80 border border-cyan-800 text-cyan-100'
                          : 'mr-auto bg-slate-950 border border-slate-800 text-slate-200'
                      }`}
                    >
                      <p>{msg.text}</p>
                      <p className="text-[9px] text-slate-500 font-mono text-right">
                        {msg.timestamp}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendMessage} className="flex gap-2 pt-3 border-t border-slate-800">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Scrivi un messaggio sicuro..."
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  disabled={isSending}
                  className="p-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold transition-all disabled:opacity-50"
                  aria-label="Invia messaggio"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          ) : (
            <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center py-24 space-y-3">
              <MessageSquare className="w-12 h-12 text-slate-700 mx-auto" />
              <h3 className="font-bold text-sm text-white">
                Seleziona un utente per iniziare la chat
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Cerca un compagno o docente nell'elenco a sinistra per inviare messaggi con filtro
                HITL.
              </p>
            </div>
          )}
        </div>
      </div>

      {selectedProfileUser && (
        <PublicProfileModal
          targetUser={selectedProfileUser}
          currentUser={user}
          onClose={() => setSelectedProfileUser(null)}
          onStartChat={(target) => {
            setActiveChatUser(target);
            setSelectedProfileUser(null);
          }}
          onSendInvite={(target) => handleSendInvite(target)}
        />
      )}
    </div>
  );
}
