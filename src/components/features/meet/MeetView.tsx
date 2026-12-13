'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Video,
  VideoOff,
  Plus,
  Copy,
  Check,
  Send,
  PhoneOff,
  Mic,
  MicOff,
  FileText,
  MessageSquare,
  ExternalLink,
  LogIn,
  ShieldCheck,
  Info,
  Camera,
  Share2,
} from 'lucide-react';
import { meetRoomService, normalizeRoomCode } from '@/services/meetService';
import { aiService } from '@/services/aiService';
import { useToast } from '@/context/ToastContext';
import { usePwa } from '@/hooks/usePwa';
import WorkspaceConnectBanner from '@/components/ui/WorkspaceConnectBanner';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import type { MeetRoom, MeetRoomMessage, UserProfile } from '@/types';

interface MeetViewProps {
  user: UserProfile;
  workspaceConnected: boolean;
  isConnectingWorkspace: boolean;
  onConnectWorkspace: () => Promise<boolean>;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{ 0: { transcript: string } }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function MeetView({
  user,
  workspaceConnected,
  isConnectingWorkspace,
  onConnectWorkspace,
}: MeetViewProps) {
  const { toast } = useToast();
  const { shareNative } = usePwa();
  const [activeRoom, setActiveRoom] = useState<MeetRoom | null>(null);
  const [roomTitleInput, setRoomTitleInput] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [joiningRoom, setJoiningRoom] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Local WebRTC camera/mic studio check (100% browser-native, zero third-party providers)
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const [previewActive, setPreviewActive] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Live Chat Aula state
  const [showChat, setShowChat] = useState(true);
  const [messages, setMessages] = useState<MeetRoomMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Live transcription + AI lesson summary
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [summarizing, setSummarizing] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const stopLocalMedia = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
    setPreviewActive(false);
  }, []);

  const startLocalMedia = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMediaError('Il browser non espone l’accesso a fotocamera o microfono.');
      return;
    }
    setMediaError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      mediaStreamRef.current = stream;
      if (videoPreviewRef.current) {
        videoPreviewRef.current.srcObject = stream;
      }
      setCamEnabled(true);
      setMicEnabled(true);
      setPreviewActive(true);
    } catch {
      setMediaError(
        'Accesso a fotocamera/microfono negato o dispositivo occupato. Puoi comunque avviare Google Meet.'
      );
      setPreviewActive(false);
    }
  }, []);

  const toggleCam = () => {
    const tracks = mediaStreamRef.current?.getVideoTracks() || [];
    const next = !camEnabled;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  };

  const toggleMic = () => {
    const tracks = mediaStreamRef.current?.getAudioTracks() || [];
    const next = !micEnabled;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
  };

  // Subscribe to real-time Firestore Aula Chat whenever a room is active
  useEffect(() => {
    if (!activeRoom?.code) {
      setMessages([]);
      return;
    }

    const unsub = meetRoomService.subscribeRoomMessages(
      activeRoom.code,
      user.isDemoUser,
      (nextMessages) => {
        setMessages(nextMessages);
      }
    );

    return () => unsub();
  }, [activeRoom?.code, user.isDemoUser]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      stopLocalMedia();
    };
  }, [stopLocalMedia]);

  const handleCreateInstantRoom = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setCreatingRoom(true);
    try {
      const created = await meetRoomService.createSyncedRoom(user, roomTitleInput);
      setActiveRoom(created);
      setRoomTitleInput('');
      toast({
        title: created.syncedWithGoogleMeet
          ? `Stanza Google Meet creata: ${created.code}`
          : `Stanza Aula creata: ${created.code}`,
        description: created.syncedWithGoogleMeet
          ? 'Codice generato via Google Meet API v2 e sincronizzato con la Chat Aula.'
          : 'Connetti Google Workspace per generare un codice ufficiale Google Meet API.',
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Impossibile avviare la stanza.';
      toast({ title: 'Errore creazione stanza', description: msg, variant: 'error' });
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeRoomCode(joinCodeInput);
    if (!clean) {
      toast({
        title: 'Codice mancante',
        description: 'Inserisci il codice Google Meet condiviso dal docente.',
        variant: 'warning',
      });
      return;
    }
    setJoiningRoom(true);
    try {
      const room = await meetRoomService.joinRoomByCode(user, clean);
      setActiveRoom(room);
      setJoinCodeInput('');
      toast({
        title: `Connesso all’aula ${room.code}`,
        description: 'Chat Aula live attiva e collegamento diretto a Google Meet pronto.',
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Impossibile accedere alla stanza.';
      toast({ title: 'Accesso stanza fallito', description: msg, variant: 'error' });
    } finally {
      setJoiningRoom(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (activeRoom && activeRoom.hostUid === user.uid) {
      await meetRoomService.endRoom(user, activeRoom.code);
    }
    recognitionRef.current?.stop();
    stopLocalMedia();
    setIsTranscribing(false);
    setActiveRoom(null);
    setMessages([]);
    toast({
      title: 'Sessione terminata',
      description: 'Sei uscito dall’aula virtuale Google Meet.',
      variant: 'info',
    });
  };

  const handleCopyCode = async () => {
    if (!activeRoom) return;
    try {
      await navigator.clipboard.writeText(activeRoom.code);
      setCopiedCode(true);
      toast({
        title: 'Codice Google Meet copiato',
        description: `Condividi ${activeRoom.code} con gli studenti per accedere insieme.`,
        variant: 'success',
      });
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast({
        title: 'Copia manuale',
        description: `Codice stanza: ${activeRoom.code}`,
        variant: 'info',
      });
    }
  };

  const handleShareRoom = async () => {
    if (!activeRoom) return;
    const shared = await shareNative({
      title: `Lezione Google Meet: ${activeRoom.title}`,
      text: `Entra nell'aula Quantaly con il codice Google Meet: ${activeRoom.code}`,
      url: activeRoom.meetUri,
    });
    if (!shared) {
      await handleCopyCode();
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !chatInput.trim() || sendingChat) return;

    setSendingChat(true);
    try {
      const res = await meetRoomService.sendRoomMessage(activeRoom.code, user, chatInput);
      if (res.blocked) {
        toast({
          title: 'Messaggio bloccato dalla moderazione',
          description: res.reason,
          variant: 'warning',
        });
      } else {
        setChatInput('');
        if (res.message) {
          const sentMsg = res.message;
          setMessages((prev) =>
            prev.some((m) => m.id === sentMsg.id) ? prev : [...prev, sentMsg]
          );
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore invio messaggio.';
      toast({ title: 'Errore chat', description: msg, variant: 'error' });
    } finally {
      setSendingChat(false);
    }
  };

  const toggleTranscription = () => {
    if (isTranscribing) {
      recognitionRef.current?.stop();
      setIsTranscribing(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      toast({
        title: 'Trascrizione non supportata',
        description: 'Questo browser non supporta Web Speech API (usa Chrome o Edge).',
        variant: 'warning',
      });
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'it-IT';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const lastIdx = event.results.length - 1;
      const chunk = event.results[lastIdx]?.[0]?.transcript;
      if (chunk) {
        setTranscript((prev) => `${prev ? `${prev} ` : ''}${chunk.trim()}`);
      }
    };
    rec.onerror = () => setIsTranscribing(false);
    rec.start();
    recognitionRef.current = rec;
    setIsTranscribing(true);
  };

  const handleGenerateSummary = async () => {
    if (!transcript.trim()) {
      toast({
        title: 'Nessuna trascrizione disponibile',
        description: 'Attiva prima la trascrizione live durante la lezione.',
        variant: 'info',
      });
      return;
    }
    setSummarizing(true);
    try {
      const summary = await aiService.summarizeLesson(transcript);
      setLessonSummary(summary);
    } catch {
      toast({
        title: 'Riassunto non disponibile',
        description: 'Riprova tra qualche istante.',
        variant: 'error',
      });
    } finally {
      setSummarizing(false);
    }
  };

  return (
    <div className="space-y-6">
      <WorkspaceConnectBanner
        connected={workspaceConnected}
        connecting={isConnectingWorkspace}
        onConnect={onConnectWorkspace}
        contextLabel="la creazione di stanze ufficiali Google Meet API v2"
      />

      {!activeRoom ? (
        <div className="space-y-6">
          <div className="relative overflow-hidden bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 sm:p-6">
            <AuroraBackdrop variant="header" />
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
                100% Ecosistema Google Workspace
              </p>
              <h2 className="font-display text-2xl font-bold text-white mt-1">
                Aula Virtuale Google Meet
              </h2>
              <p className="text-sm text-[#9A9DA6] mt-1 max-w-2xl">
                Genera un codice stanza ufficiale Google Meet in un secondo tramite Google Meet API v2
                o Google Calendar, condividilo con la classe e usa la Chat Aula live integrata senza
                provider esterni.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Create Room Card */}
            <form
              onSubmit={handleCreateInstantRoom}
              className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#1A120E] border border-[#FF6B2B]/35 flex items-center justify-center text-[#FF6B2B]">
                  <Plus className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-bold text-white pt-1">
                  Crea nuova stanza Google Meet
                </h3>
                <p className="text-sm text-[#9A9DA6] leading-relaxed">
                  Crea istantaneamente uno spazio ufficiale Google Meet, sincronizza il codice su
                  Firestore per tutta la classe e apre la sala regia con Chat Aula e trascrizione.
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">
                    Titolo della lezione (opzionale)
                  </label>
                  <input
                    type="text"
                    placeholder={`Es. Lezione di Fisica — ${user.displayName}`}
                    value={roomTitleInput}
                    onChange={(e) => setRoomTitleInput(e.target.value)}
                    className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creatingRoom}
                  className="w-full py-3 px-4 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Video className="w-4 h-4" />
                  <span>
                    {creatingRoom
                      ? 'Creazione spazio Google Meet...'
                      : 'Crea codice Google Meet e apri aula'}
                  </span>
                </button>
              </div>
            </form>

            {/* Join by Code Card */}
            <form
              onSubmit={handleJoinByCode}
              className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#141518] border border-[#262930] flex items-center justify-center text-white">
                  <LogIn className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-bold text-white pt-1">
                  Partecipa con codice Google Meet
                </h3>
                <p className="text-sm text-[#9A9DA6] leading-relaxed">
                  Inserisci il codice stanza condiviso dal docente (o incolla un link
                  meet.google.com) per entrare nella sala regia sincronizzata con la Chat Aula.
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#CBD5E1]">
                    Codice Google Meet o URL
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Es. xhz-rewp-ugt"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    className="w-full bg-[#050506] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={joiningRoom}
                  className="w-full py-3 px-4 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <LogIn className="w-4 h-4 text-[#FF6B2B]" />
                  <span>{joiningRoom ? 'Connessione in corso...' : 'Entra nell’aula'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        /* Active Google Meet Control Stage + Local Pre-Call Studio + Real-Time Chat Aula */
        <div className="space-y-4">
          {/* Room Control Strip */}
          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white truncate">
                {activeRoom.title}
              </h2>
              <p className="text-xs text-[#9A9DA6] mt-0.5">
                Codice Google Meet:{' '}
                <strong className="text-[#FF6B2B] font-mono font-semibold select-all">
                  {activeRoom.code}
                </strong>
                {activeRoom.syncedWithGoogleMeet
                  ? ' · Sincronizzato con Google Meet API'
                  : ' · Spazio pronto su Google Meet'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#FF6B2B]" />
                )}
                <span>{copiedCode ? 'Copiato' : 'Copia codice'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareRoom()}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5 text-[#FF6B2B]" />
                <span>Condividi</span>
              </button>

              <a
                href={activeRoom.meetUri}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Apri su Google Meet</span>
              </a>

              <button
                type="button"
                onClick={toggleTranscription}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  isTranscribing
                    ? 'bg-[#1A120E] border-[#FF6B2B] text-[#FF6B2B]'
                    : 'bg-[#141518] border-[#262930] text-[#CBD5E1] hover:bg-[#1C1E24]'
                }`}
              >
                {isTranscribing ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                <span>{isTranscribing ? 'Trascrizione attiva' : 'Trascrivi'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowChat((v) => !v)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#FF6B2B]" />
                <span>{showChat ? 'Nascondi Chat' : 'Mostra Chat'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleLeaveRoom()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>Esci</span>
              </button>
            </div>
          </div>

          {/* Pure Google Meet Stage + Local Camera/Mic Studio Check + Live Chat Aula */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div
              className={`${
                showChat ? 'lg:col-span-8' : 'lg:col-span-12'
              } relative overflow-hidden bg-[#0D0E10] border border-[#222429] rounded-2xl flex flex-col justify-between p-5 sm:p-6 min-h-[480px] sm:min-h-[540px] ambient-copper`}
            >
              <AuroraBackdrop variant="card" />
              {/* Top studio status */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
                    Sala Regia Google Meet
                  </p>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-white mt-0.5 break-all sm:break-normal">
                    meet.google.com/{activeRoom.code}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => (previewActive ? stopLocalMedia() : void startLocalMedia())}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-2 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-[#FF6B2B]" />
                  <span>{previewActive ? 'Chiudi test camera' : 'Testa camera e microfono'}</span>
                </button>
              </div>

              {/* Center video preview OR clean launch hub */}
              <div className="relative z-10 my-5 flex-1 flex flex-col items-center justify-center rounded-2xl bg-[#050506]/95 border border-[#1E2026] overflow-hidden min-h-[280px]">
                {previewActive ? (
                  <>
                    <video
                      ref={videoPreviewRef}
                      autoPlay
                      muted
                      playsInline
                      className={`w-full h-full object-cover max-h-[340px] ${
                        camEnabled ? 'opacity-100' : 'opacity-15'
                      }`}
                    />
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#0D0E10]/90 border border-[#262930] px-3 py-2 rounded-xl">
                      <button
                        type="button"
                        onClick={toggleMic}
                        className={`p-2 rounded-lg text-xs flex items-center gap-1.5 transition-colors ${
                          micEnabled
                            ? 'bg-[#141518] text-white'
                            : 'bg-rose-600/20 text-rose-400 border border-rose-500/40'
                        }`}
                      >
                        {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                        <span>{micEnabled ? 'Mic OK' : 'Muto'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={toggleCam}
                        className={`p-2 rounded-lg text-xs flex items-center gap-1.5 transition-colors ${
                          camEnabled
                            ? 'bg-[#141518] text-white'
                            : 'bg-rose-600/20 text-rose-400 border border-rose-500/40'
                        }`}
                      >
                        {camEnabled ? (
                          <Video className="w-4 h-4" />
                        ) : (
                          <VideoOff className="w-4 h-4" />
                        )}
                        <span>{camEnabled ? 'Video OK' : 'Spenta'}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-center px-6 py-8 max-w-md space-y-4">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-[#1A120E] border border-[#FF6B2B]/35 flex items-center justify-center text-[#FF6B2B]">
                      <Video className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-base font-display font-bold text-white">
                        Stanza ufficiale Google Meet pronta
                      </p>
                      <p className="text-xs text-[#9A9DA6] leading-relaxed">
                        Condividi il codice{' '}
                        <span className="font-mono text-white font-semibold">
                          {activeRoom.code}
                        </span>{' '}
                        con studenti e docenti. Avvia la videochiamata nella finestra ufficiale
                        Google Meet tenendo aperta qui la Chat Aula e la trascrizione AI.
                      </p>
                    </div>
                    {mediaError && <p className="text-xs text-rose-400">{mediaError}</p>}
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      <a
                        href={activeRoom.meetUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-5 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] font-semibold text-sm inline-flex items-center gap-2 transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Avvia chiamata su Google Meet</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        className="px-4 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white font-medium text-sm inline-flex items-center gap-2 transition-colors"
                      >
                        {copiedCode ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4 text-[#FF6B2B]" />
                        )}
                        <span>{copiedCode ? 'Codice copiato' : 'Copia codice invito'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Transparent Google Security Policy Explanation */}
              <div className="relative z-10 flex items-start gap-2.5 bg-[#050506]/95 border border-[#1E2026] rounded-xl px-4 py-3 text-xs text-[#9A9DA6] leading-relaxed">
                <Info className="w-4 h-4 text-[#FF6B2B] shrink-0 mt-0.5" />
                <p>
                  <strong className="text-white">Solo ecosistema Google:</strong> per sicurezza
                  Google imposta l’intestazione <code className="text-[#CBD5E1]">X-Frame-Options: DENY</code>{' '}
                  su <code className="text-[#CBD5E1]">meet.google.com</code>, impedendo a qualsiasi
                  sito di incorporare Google Meet in un iframe. Quantaly genera lo spazio tramite
                  Google Meet API ufficiale senza usare provider video esterni.
                </p>
              </div>
            </div>

            {showChat && (
              <aside className="lg:col-span-4 bg-[#0D0E10] border border-[#222429] rounded-2xl flex flex-col h-[540px] lg:h-auto lg:min-h-[540px]">
                <div className="px-4 py-3.5 border-b border-[#1E2026] flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">Chat Aula</h3>
                    <p className="text-[11px] text-[#6B6E77]">
                      Stanza {activeRoom.code} · Moderazione attiva
                    </p>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.length === 0 ? (
                    <p className="text-xs text-[#6B6E77] text-center py-10">
                      Nessun messaggio ancora. Scrivi qui per comunicare con tutta la classe in
                      tempo reale durante la sessione Google Meet.
                    </p>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderUid === user.uid;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div className="flex items-center gap-2 mb-1 text-[11px] text-[#6B6E77]">
                            <span className="font-medium text-[#9A9DA6]">
                              {isMine ? 'Tu' : msg.senderName}
                            </span>
                            <span className="tabular-nums">{msg.timestamp}</span>
                          </div>
                          <div
                            className={`px-3.5 py-2 rounded-xl text-xs leading-relaxed max-w-[88%] break-words ${
                              isMine
                                ? 'bg-[#1A120E] border border-[#FF6B2B]/40 text-white'
                                : 'bg-[#141518] border border-[#222429] text-[#E5E7EB]'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form
                  onSubmit={handleSendChat}
                  className="p-3 border-t border-[#1E2026] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Scrivi nella Chat Aula..."
                    className="flex-1 bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                  <button
                    type="submit"
                    disabled={sendingChat || !chatInput.trim()}
                    className="p-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] transition-colors disabled:opacity-40"
                    aria-label="Invia messaggio"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </aside>
            )}
          </div>

          {/* Live Transcript & AI Lesson Summary Strip */}
          {(transcript || lessonSummary) && (
            <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#FF6B2B]" />
                  <h3 className="font-display text-sm font-bold text-white">
                    Trascrizione e Sintesi Lezione
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => void handleGenerateSummary()}
                  disabled={summarizing}
                  className="px-3 py-1.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#FF6B2B] transition-colors disabled:opacity-50"
                >
                  {summarizing ? 'Generazione sintesi...' : 'Genera riassunto'}
                </button>
              </div>
              {transcript && (
                <p className="text-xs text-[#CBD5E1] leading-relaxed whitespace-pre-wrap">
                  {transcript}
                </p>
              )}
              {lessonSummary && (
                <div className="pt-3 border-t border-[#1E2026] space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#FF6B2B]">
                    Sintesi generata da IA assistiva (Art. 50 Reg. UE 2024/1689) · PII oscurati · Verifica docente/studente richiesta
                  </p>
                  <div className="text-xs text-[#E5E7EB] leading-relaxed whitespace-pre-wrap">
                    {lessonSummary}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
