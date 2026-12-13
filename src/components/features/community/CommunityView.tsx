'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Search,
  Send,
  ShieldCheck,
  Video,
  UserPlus,
  Check,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { userService, type PublicUserSummary } from '@/services/userService';
import { communityService } from '@/services/communityService';
import { useToast } from '@/context/ToastContext';
import PublicProfileModal from '@/components/modals/PublicProfileModal';
import type { ChatMessage, UserInvite, UserProfile } from '@/types';

interface CommunityViewProps {
  user: UserProfile;
  onSendInvite: (targetUidOrEmail: string, targetName: string) => void;
  onOpenMeet: () => void;
}

export default function CommunityView({
  user,
  onSendInvite,
  onOpenMeet,
}: CommunityViewProps) {
  const { toast } = useToast();
  const [directory, setDirectory] = useState<PublicUserSummary[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<UserInvite[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [selectedPeer, setSelectedPeer] = useState<UserProfile | null>(null);
  const [profileModalTarget, setProfileModalTarget] = useState<UserProfile | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const userMiurCode = user.miurCode || user.schoolCode || 'BETA-SANDBOX';

  useEffect(() => {
    let active = true;
    setLoadingDirectory(true);
    userService
      .listUsers(user.uid, 40, userMiurCode)
      .then((list) => {
        if (active) setDirectory(list);
      })
      .finally(() => {
        if (active) setLoadingDirectory(false);
      });
    return () => {
      active = false;
    };
  }, [user.uid, userMiurCode]);

  useEffect(() => {
    if (user.isDemoUser) return;
    const q = query(
      collection(db, 'user_invites'),
      where('toUid', '==', user.uid),
      where('status', '==', 'pending')
    );
    const unsub = onSnapshot(q, (snap) => {
      setIncomingInvites(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UserInvite, 'id'>),
        }))
      );
    });
    return () => unsub();
  }, [user.uid, user.isDemoUser]);

  useEffect(() => {
    if (!selectedPeer) {
      setMessages([]);
      return;
    }
    if (user.isDemoUser) {
      setMessages([]);
      return;
    }
    const unsub = communityService.subscribeToConversation(
      user.uid,
      selectedPeer.uid,
      setMessages,
      userMiurCode
    );
    return () => unsub();
  }, [selectedPeer, user.uid, user.isDemoUser, userMiurCode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleRespondInvite = async (invite: UserInvite, status: 'accepted' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'user_invites', invite.id), { status });
      toast({
        title: status === 'accepted' ? 'Invito accettato' : 'Invito rifiutato',
        description: `${invite.fromName} ${
          status === 'accepted' ? 'è ora connesso con te.' : 'non è stato aggiunto.'
        }`,
        variant: status === 'accepted' ? 'success' : 'info',
      });
    } catch {
      toast({
        title: 'Errore aggiornamento invito',
        description: 'Riprova tra qualche istante.',
        variant: 'error',
      });
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeer || !chatInput.trim() || sending) return;
    setSending(true);
    try {
      const res = await communityService.sendModeratedMessage(
        user.uid,
        selectedPeer.uid,
        chatInput.trim(),
        user.isDemoUser,
        userMiurCode
      );
      setChatInput('');
      if (res.isToxic) {
        toast({
          title: 'Messaggio filtrato',
          description: res.flaggedReason || 'Linguaggio non consentito in ambito scolastico.',
          variant: 'warning',
        });
      }
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invio messaggio non riuscito.';
      toast({ title: 'Errore chat', description: msg, variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const filteredDirectory = directory.filter((u) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.schoolName.toLowerCase().includes(q) ||
      u.userCode.toLowerCase().includes(q)
    );
  });

  const toUserProfile = (summary: PublicUserSummary): UserProfile => ({
    uid: summary.uid,
    userCode: summary.userCode,
    publicKeyJwk: summary.publicKeyJwk,
    email: summary.email,
    displayName: summary.displayName,
    photoURL: summary.photoURL,
    schoolName: summary.schoolName,
    role: summary.role,
    qntTokens: summary.qntTokens,
    level: summary.level,
    badges: summary.badges,
    status: summary.status,
    bio: summary.bio,
    displayAge: summary.displayAge,
    country: summary.country,
    language: summary.language,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#1E2026]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Rubrica Scuola</h2>
          <p className="text-sm text-[#9A9DA6] mt-1">
            Esplora studenti e docenti del tuo istituto, copia il loro Codice Quantaly per i
            Messaggi Protetti oppure avvia una chat scolastica moderata.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenMeet}
          className="px-4 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-semibold text-white flex items-center gap-2 transition-colors self-start sm:self-auto"
        >
          <Video className="w-4 h-4 text-[#FF6B2B]" />
          <span>Apri Aula Google Meet</span>
        </button>
      </div>

      {/* Pending Incoming Invites */}
      {incomingInvites.length > 0 && (
        <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl divide-y divide-[#1E2026]">
          <div className="px-5 py-3 text-xs font-semibold text-white">
            Richieste di connessione ricevute ({incomingInvites.length})
          </div>
          {incomingInvites.map((inv) => (
            <div
              key={inv.id}
              className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-white truncate">{inv.fromName}</p>
                <p className="text-[#6B6E77] truncate">{inv.fromEmail}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => void handleRespondInvite(inv, 'accepted')}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] font-semibold flex items-center gap-1 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" /> Accetta
                </button>
                <button
                  type="button"
                  onClick={() => void handleRespondInvite(inv, 'rejected')}
                  className="px-2.5 py-1.5 rounded-xl bg-[#141518] border border-[#262930] text-[#9A9DA6] hover:text-rose-400 transition-colors"
                  aria-label="Rifiuta invito"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: School Directory */}
        <aside className="lg:col-span-4 bg-[#0D0E10] border border-[#222429] rounded-2xl flex flex-col">
          <div className="p-4 border-b border-[#1E2026] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#FF6B2B]" />
                <h3 className="font-display text-sm font-bold text-white">Rubrica utenti</h3>
              </div>
              <span className="text-xs text-[#6B6E77] tabular-nums">{filteredDirectory.length}</span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6B6E77] absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Filtra per nome, scuola o QNT-..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-[#050506] border border-[#222429] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
            </div>
          </div>

          <div className="divide-y divide-[#1E2026] max-h-[520px] overflow-y-auto">
            {loadingDirectory ? (
              <p className="p-5 text-xs text-[#9A9DA6]">Caricamento rubrica da Firestore...</p>
            ) : filteredDirectory.length === 0 ? (
              <p className="p-5 text-xs text-[#9A9DA6]">Nessun utente trovato in rubrica.</p>
            ) : (
              filteredDirectory.map((person) => {
                const isSelected = selectedPeer?.uid === person.uid;
                return (
                  <div
                    key={person.uid}
                    className={`p-3.5 flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-[#141518]' : 'hover:bg-[#141518]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPeer(toUserProfile(person))}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <div className="w-8 h-8 rounded-lg bg-[#050506] border border-[#222429] flex items-center justify-center text-xs font-bold text-[#FF6B2B] flex-shrink-0 overflow-hidden">
                        {person.photoURL ? (
                          <img
                            src={person.photoURL}
                            alt={person.displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          person.displayName.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {person.displayName}
                        </p>
                        <p className="text-[11px] text-[#6B6E77] truncate">
                          <span className="font-mono text-[#FF6B2B]">{person.userCode}</span> ·{' '}
                          {person.schoolName}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setProfileModalTarget(toUserProfile(person))}
                      className="p-1.5 rounded-md text-[#6B6E77] hover:text-[#FF6B2B] transition-colors flex-shrink-0"
                      title="Vedi profilo pubblico"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Direct Moderated Chat */}
        <section className="lg:col-span-8 bg-[#0D0E10] border border-[#222429] rounded-2xl flex flex-col h-[70dvh] min-h-[440px] lg:h-[580px]">
          {!selectedPeer ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <p className="font-display text-base font-bold text-white">
                Seleziona un contatto dalla rubrica
              </p>
              <p className="text-xs text-[#9A9DA6] max-w-sm">
                Scegli uno studente o un docente a sinistra per aprire la chat scolastica moderata
                oppure usa Messaggi Protetti per conversazioni cifrate sul dispositivo.
              </p>
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-[#1E2026] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-white truncate">
                    {selectedPeer.displayName}
                  </p>
                  <p className="text-[11px] text-[#6B6E77] truncate">
                    {selectedPeer.schoolName} · Codice{' '}
                    <span className="font-mono text-[#FF6B2B]">{selectedPeer.userCode}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <button
                    type="button"
                    onClick={onOpenMeet}
                    className="px-3 py-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 transition-colors"
                  >
                    <Video className="w-3.5 h-3.5 text-[#FF6B2B]" /> Meet
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {messages.length === 0 ? (
                  <p className="text-xs text-[#6B6E77] text-center py-12">
                    Nessun messaggio scambiato ancora con {selectedPeer.displayName}.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderUid === user.uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`px-3.5 py-2 rounded-xl text-xs leading-relaxed max-w-[85%] break-words ${
                            isMine
                              ? 'bg-[#1A120E] border border-[#FF6B2B]/40 text-white'
                              : 'bg-[#141518] border border-[#222429] text-[#E5E7EB]'
                          }`}
                        >
                          {msg.text}
                        </div>
                        <span className="text-[10px] text-[#6B6E77] mt-1 tabular-nums">
                          {msg.timestamp}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={handleSendMessage}
                className="p-3.5 border-t border-[#1E2026] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Scrivi a ${selectedPeer.displayName}...`}
                  className="flex-1 bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
                <button
                  type="submit"
                  disabled={sending || !chatInput.trim()}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" /> Invia
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {profileModalTarget && (
        <PublicProfileModal
          targetUser={profileModalTarget}
          currentUser={user}
          onClose={() => setProfileModalTarget(null)}
          onStartChat={(target) => setSelectedPeer(target)}
          onSendInvite={(target) => onSendInvite(target.uid, target.displayName)}
          onStartCall={() => onOpenMeet()}
        />
      )}
    </div>
  );
}
