'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Lock,
  ShieldCheck,
  UserPlus,
  Copy,
  Check,
  Send,
  KeyRound,
  Fingerprint,
  Share2,
} from 'lucide-react';
import Link from 'next/link';
import { encryptedChatService } from '@/services/encryptedChatService';
import {
  buildConversationPairId,
  computeSafetyFingerprint,
  normalizeUserCode,
} from '@/lib/cryptoE2E';
import { useToast } from '@/context/ToastContext';
import { usePwa } from '@/hooks/usePwa';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import type { EncryptedContact, EncryptedDirectMessage, UserProfile } from '@/types';

interface EncryptedChatViewProps {
  user: UserProfile;
}

export default function EncryptedChatView({ user }: EncryptedChatViewProps) {
  const { toast } = useToast();
  const { shareNative } = usePwa();
  const [myPublicKeyJwk, setMyPublicKeyJwk] = useState<string | undefined>(user.publicKeyJwk);
  const [contacts, setContacts] = useState<EncryptedContact[]>([]);
  const [selectedContact, setSelectedContact] = useState<EncryptedContact | null>(null);
  const [messages, setMessages] = useState<EncryptedDirectMessage[]>([]);
  const [safetyNumber, setSafetyNumber] = useState<string>('');

  const [codeInput, setCodeInput] = useState('');
  const [addingContact, setAddingContact] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Register permanent code + ECDH public key on mount
  useEffect(() => {
    void encryptedChatService.ensureIdentityRegistered(user).then((pubKey) => {
      setMyPublicKeyJwk(pubKey);
    });
  }, [user]);

  // Subscribe to permanent E2EE contacts list
  useEffect(() => {
    const unsub = encryptedChatService.subscribeContacts(
      user.uid,
      user.isDemoUser,
      setContacts
    );
    return () => unsub();
  }, [user.uid, user.isDemoUser]);

  // Subscribe to selected encrypted conversation & compute Safety Number fingerprint
  useEffect(() => {
    if (!selectedContact) {
      setMessages([]);
      setSafetyNumber('');
      return;
    }

    const pairId = buildConversationPairId(user.uid, selectedContact.uid);
    void computeSafetyFingerprint(
      myPublicKeyJwk,
      selectedContact.publicKeyJwk,
      pairId
    ).then(setSafetyNumber);

    const unsub = encryptedChatService.subscribeMessages({
      myUid: user.uid,
      peer: selectedContact,
      isDemoUser: user.isDemoUser,
      onData: setMessages,
    });
    return () => unsub();
  }, [selectedContact, user.uid, user.isDemoUser, myPublicKeyJwk]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleCopyMyCode = async () => {
    try {
      await navigator.clipboard.writeText(user.userCode);
      setCopiedCode(true);
      toast({
        title: 'Codice Quantaly copiato',
        description: `${user.userCode} è il tuo Codice Quantaly: condividilo per chattare senza dare il numero di telefono.`,
        variant: 'success',
      });
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast({
        title: 'Il tuo Codice Quantaly',
        description: user.userCode,
        variant: 'info',
      });
    }
  };

  const handleShareMyCode = async () => {
    const shared = await shareNative({
      title: 'Codice Quantaly · Messaggi Protetti',
      text: `Aggiungimi su Quantaly Messaggi Protetti con il mio Codice Quantaly: ${user.userCode}`,
    });
    if (!shared) {
      await handleCopyMyCode();
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const formatted = normalizeUserCode(codeInput);
    if (!formatted) return;
    setAddingContact(true);
    try {
      const contact = await encryptedChatService.addContactByCode(user, formatted);
      setContacts((prev) =>
        prev.some((c) => c.uid === contact.uid) ? prev : [contact, ...prev]
      );
      setSelectedContact(contact);
      setCodeInput('');
      toast({
        title: 'Contatto protetto aggiunto',
        description: `${contact.displayName} (${contact.userCode}) pronto per i Messaggi Protetti.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Codice utente non trovato.';
      toast({ title: 'Contatto non trovato', description: msg, variant: 'error' });
    } finally {
      setAddingContact(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContact || !draft.trim() || sending) return;
    setSending(true);
    try {
      const sent = await encryptedChatService.sendEncryptedMessage({
        user,
        peer: selectedContact,
        plaintext: draft,
      });
      setDraft('');
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore cifratura messaggio.';
      toast({ title: 'Errore invio cifrato', description: msg, variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Permanent User Code Card */}
      <div className="relative overflow-hidden bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <AuroraBackdrop variant="header" />
        <div className="relative z-10 min-w-0">
          <h2 className="font-display text-2xl font-bold text-white">Messaggi Protetti</h2>
          <p className="text-sm text-[#9A9DA6] mt-1">
            I messaggi sono cifrati sul tuo dispositivo prima di partire: né Quantaly né la scuola
            possono leggerli.{' '}
            <Link href="/trust" className="text-[#FF6B2B] hover:text-[#FF7E45] underline underline-offset-2">
              Come funziona la protezione
            </Link>
          </p>
        </div>

        <div className="relative z-10 bg-[#050506]/90 border border-[#222429] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
          <div>
            <p className="text-[11px] text-[#9A9DA6]">Il tuo Codice Quantaly</p>
            <p className="font-display text-base font-bold text-[#FF6B2B] tabular-nums tracking-wider select-all">
              {user.userCode}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyMyCode()}
              className="min-h-[38px] px-3 py-2 rounded-lg bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Copiato' : 'Copia'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareMyCode()}
              className="min-h-[38px] px-3 py-2 rounded-lg bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
              title="Condividi Codice Quantaly"
            >
              <Share2 className="w-3.5 h-3.5 text-[#FF6B2B]" />
              <span className="hidden sm:inline">Condividi</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Contact by Permanent Code + Contact List */}
        <aside className="lg:col-span-4 space-y-4">
          <form
            onSubmit={handleAddContact}
            className="bg-[#0D0E10] border border-[#222429] rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#FF6B2B]" />
              <h3 className="font-display text-sm font-bold text-white">
                Aggiungi con Codice Quantaly
              </h3>
            </div>
            <p className="text-xs text-[#9A9DA6]">
              Inserisci il Codice Quantaly ricevuto da un compagno o docente (es. QNT-7K4M-92PX).
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="QNT-XXXX-XXXX"
                className="flex-1 bg-[#050506] border border-[#222429] rounded-lg px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B] uppercase tracking-wider"
              />
              <button
                type="submit"
                disabled={addingContact || !codeInput.trim()}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors disabled:opacity-40"
              >
                {addingContact ? '...' : 'Aggiungi'}
              </button>
            </div>
          </form>

          <div className="bg-[#0D0E10] border border-[#222429] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E2026] flex items-center justify-between">
              <span className="font-display text-sm font-bold text-white">Contatti cifrati</span>
              <span className="text-xs text-[#6B6E77] tabular-nums">{contacts.length}</span>
            </div>

            <div className="divide-y divide-[#1E2026] max-h-[420px] overflow-y-auto">
              {contacts.length === 0 ? (
                <p className="p-5 text-xs text-[#9A9DA6] leading-relaxed">
                  Nessun contatto aggiunto ancora. Inserisci un codice utente qui sopra oppure
                  condividi il tuo codice <strong className="text-white">{user.userCode}</strong>.
                </p>
              ) : (
                contacts.map((c) => {
                  const active = selectedContact?.uid === c.uid;
                  return (
                    <button
                      key={c.uid}
                      type="button"
                      onClick={() => setSelectedContact(c)}
                      className={`w-full p-3.5 flex items-center justify-between gap-3 text-left transition-colors ${
                        active ? 'bg-[#141518]' : 'hover:bg-[#111215]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#141518] border border-[#222429] flex items-center justify-center text-xs font-bold text-[#FF6B2B] flex-shrink-0 overflow-hidden">
                          {c.photoURL ? (
                            <img
                              src={c.photoURL}
                              alt={c.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            c.displayName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">
                            {c.displayName}
                          </p>
                          <p className="text-[11px] text-[#9A9DA6] truncate tabular-nums">
                            {c.userCode} · {c.schoolName}
                          </p>
                        </div>
                      </div>
                      <Lock className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Right: Active E2EE Conversation */}
        <section className="lg:col-span-8 bg-[#0D0E10] border border-[#222429] rounded-xl flex flex-col h-[70dvh] min-h-[440px] lg:h-[590px]">
          {!selectedContact ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#141518] border border-[#222429] flex items-center justify-center text-[#FF6B2B]">
                <KeyRound className="w-5 h-5" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h3 className="font-display text-lg font-bold text-white">
                  Conversazioni protette sul dispositivo
                </h3>
                <p className="text-xs text-[#9A9DA6] leading-relaxed">
                  Ogni messaggio viene cifrato direttamente sul tuo dispositivo con chiavi univoche
                  prima di essere inviato. Sui nostri server transitano solo dati cifrati e
                  illeggibili: nessuno, nemmeno Quantaly, può leggere le tue chat.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Conversation Header + Cryptographic Safety Fingerprint */}
              <div className="px-5 py-3.5 border-b border-[#1E2026] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-white truncate">
                    {selectedContact.displayName}
                  </p>
                  <p className="text-[11px] text-[#9A9DA6] tabular-nums">
                    {selectedContact.userCode} · Conversazione protetta end-to-end
                  </p>
                </div>

                {safetyNumber && (
                  <div
                    className="flex items-center gap-1.5 text-[11px] text-emerald-400 tabular-nums"
                    title="Codice di sicurezza crittografico condiviso per verificare la cifratura End-to-End"
                  >
                    <Fingerprint className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>Impronta: {safetyNumber}</span>
                  </div>
                )}
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                <div className="text-center pb-2">
                  <p className="text-[11px] text-[#6B6E77] inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    I messaggi sono cifrati End-to-End prima di lasciare questo dispositivo.
                  </p>
                </div>

                {messages.length === 0 ? (
                  <p className="text-xs text-[#6B6E77] text-center py-10">
                    Invia il primo messaggio cifrato a {selectedContact.displayName}.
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
                          className={`px-4 py-2.5 rounded-xl text-xs leading-relaxed max-w-[85%] break-words ${
                            isMine
                              ? 'bg-[#1D1510] border border-[#FF6B2B]/40 text-white'
                              : 'bg-[#141518] border border-[#222429] text-[#F1F5F9]'
                          }`}
                        >
                          {msg.decryptedText || 'Decifratura in corso...'}
                        </div>
                        <span className="text-[10px] text-[#6B6E77] mt-1 tabular-nums flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5 text-emerald-400" />
                          {msg.timestamp}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {/* Encrypted Composer */}
              <form
                onSubmit={handleSend}
                className="p-3.5 border-t border-[#1E2026] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Scrivi un messaggio protetto a ${selectedContact.displayName}...`}
                  className="flex-1 bg-[#050506] border border-[#222429] rounded-lg px-3.5 py-2.5 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="px-4 py-2.5 rounded-lg bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Cifratura...' : 'Invia'}</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
