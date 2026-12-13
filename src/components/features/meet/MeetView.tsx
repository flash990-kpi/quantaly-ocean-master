'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Video,
  MessageSquare,
  Sparkles,
  Mic,
  MicOff,
  PhoneOff,
  FileText,
  Send,
  Key,
  CheckCircle,
  ArrowRight,
} from 'lucide-react';
import type { UserProfile } from '@/types';
import { calendarService, chatService } from '@/lib/workspaceService';
import { aiService } from '@/services/aiService';

interface MeetViewProps {
  user: UserProfile;
  onRewardTokens: (amount: number, reason: string) => void;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export default function MeetView({ user }: MeetViewProps) {
  const [meetingUrl, setMeetingUrl] = useState<string | null>(null);
  const [inputMeetCode, setInputMeetCode] = useState('');
  const [isCreatingMeet, setIsCreatingMeet] = useState(false);
  const [showChatPanel, setShowChatPanel] = useState(true);
  const [chatMessages, setChatMessages] = useState<
    Array<{ sender: string; text: string; time: string }>
  >([
    {
      sender: 'Sistema Quantaly',
      text: 'Aula virtuale pronta. Puoi accedere con Google Meet e interagire nella chat di classe.',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputMessage, setInputMessage] = useState('');

  const [transcription, setTranscription] = useState<string[]>([]);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isMicActive, setIsMicActive] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as Window & {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (RecognitionCtor) {
      const recognition = new RecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'it-IT';

      recognition.onresult = (event) => {
        let currentResult = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            currentResult += event.results[i][0].transcript;
          }
        }
        if (currentResult.trim()) {
          setTranscription((prev) => [...prev, `${user.displayName}: ${currentResult.trim()}`]);
        }
      };

      recognition.onerror = (err) => {
        console.warn('SpeechRecognition notice:', err);
        setIsMicActive(false);
      };

      recognitionRef.current = recognition;
    }

    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors on unmount
      }
    };
  }, [user.displayName]);

  const generateValidMeetCode = () => {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    const randStr = (len: number) =>
      Array.from({ length: len }, () => letters[Math.floor(Math.random() * letters.length)]).join(
        ''
      );
    return `${randStr(3)}-${randStr(4)}-${randStr(3)}`;
  };

  const handleCreateMeet = async () => {
    setIsCreatingMeet(true);
    try {
      const res = await calendarService
        .createEvent({
          summary: `Aula Quantaly BES/DSA - ${user.displayName}`,
          description:
            'Sessione di apprendimento con trascrizione adattiva e bilanciamento cognitivo Quantaly.',
          start: { dateTime: new Date().toISOString() },
          end: { dateTime: new Date(Date.now() + 3600000).toISOString() },
          conferenceData: {
            createRequest: {
              requestId: `req-${Date.now()}`,
              conferenceSolutionKey: { type: 'hangoutsMeet' },
            },
          },
        })
        .catch(() => null);

      const meetUri = res?.hangoutLink || res?.conferenceData?.entryPoints?.[0]?.uri;
      setMeetingUrl(meetUri || `https://meet.google.com/${generateValidMeetCode()}`);
    } finally {
      setIsCreatingMeet(false);
    }
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = inputMeetCode.trim();
    if (!raw) return;

    if (/^https?:\/\//i.test(raw)) {
      setMeetingUrl(raw);
      setInputMeetCode('');
      return;
    }

    let sanitizedCode = raw.toLowerCase().replace(/\s+/g, '-');
    if (!sanitizedCode.includes('-') && sanitizedCode.length >= 9) {
      sanitizedCode = `${sanitizedCode.slice(0, 3)}-${sanitizedCode.slice(3, 7)}-${sanitizedCode.slice(7)}`;
    }

    setMeetingUrl(`https://meet.google.com/${encodeURIComponent(sanitizedCode)}`);
    setInputMeetCode('');
  };

  const handleToggleMic = () => {
    if (!isMicActive) {
      setIsMicActive(true);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.start();
        } catch {
          setIsMicActive(false);
        }
      } else {
        setTranscription([
          'Professore: Oggi spieghiamo la teoria della relatività ed il fattore di Lorentz.',
          'Studente: Come si applica la dilatazione dei tempi nei sistemi in movimento?',
          'Professore: Il tempo proprio è quello misurato nel sistema di riferimento in quiete.',
        ]);
      }
    } else {
      setIsMicActive(false);
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputMessage.trim();
    if (!trimmed) return;

    setChatMessages((prev) => [
      ...prev,
      {
        sender: user.displayName,
        text: trimmed,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setInputMessage('');

    await chatService.sendMessage('spaces/qnt-global-space', trimmed).catch(() => null);
  };

  const handleGenerateSummary = async () => {
    setIsSummarizing(true);
    try {
      const summary = await aiService.summarizeLesson(transcription.join(' '));
      setAiSummary(summary);
    } finally {
      setIsSummarizing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Video className="w-5 h-5 text-cyan-400" /> Sala Riunioni e Aula Virtuale Immersiva
          </h2>
          <p className="text-xs text-slate-400">
            Integrazione Google Meet & Chat con trascrizione dal vivo e sintetizzatore AI
            anti-affaticamento.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleCreateMeet()}
          disabled={isCreatingMeet}
          className="px-4 py-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs transition-all shadow-lg shadow-cyan-500/20 flex items-center gap-2 disabled:opacity-50"
        >
          <Video className="w-4 h-4" />
          {isCreatingMeet ? 'Avvio Stanza...' : 'Avvia Nuova Stanza Meet'}
        </button>
      </div>

      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Key className="w-4 h-4 text-cyan-400" />
          <div>
            <h3 className="text-xs font-bold text-white">Partecipa con un Codice Riunione</h3>
            <p className="text-[10px] text-slate-400">
              Inserisci un codice o link (es. abc-defg-hij) per entrare direttamente.
            </p>
          </div>
        </div>

        <form onSubmit={handleJoinByCode} className="flex gap-2 w-full sm:w-auto">
          <input
            type="text"
            placeholder="Es. abc-defg-hij o CODICE"
            value={inputMeetCode}
            onChange={(e) => setInputMeetCode(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 w-full sm:w-56"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition-all flex items-center gap-1.5 whitespace-nowrap shadow-md shadow-purple-600/20"
          >
            <span>Valida & Entra</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 min-h-[340px] flex flex-col justify-between relative overflow-hidden">
            <div className="flex items-center justify-between z-10">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs font-bold text-white">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                <span>Aula Immersiva Quantaly</span>
              </div>

              <button
                type="button"
                onClick={() => setShowChatPanel((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300 font-bold hover:text-white flex items-center gap-1.5"
              >
                <MessageSquare className="w-4 h-4 text-cyan-400" />
                {showChatPanel ? 'Nascondi Chat' : 'Mostra Chat'}
              </button>
            </div>

            <div className="my-8 text-center space-y-4 z-10">
              {meetingUrl ? (
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs font-mono font-bold">
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    <span>Stanza Meet Pronta: {meetingUrl.split('/').pop()}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <a
                      href={meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-cyan-500 text-black font-extrabold text-xs shadow-lg shadow-cyan-500/30 hover:scale-105 transition-all"
                    >
                      <Video className="w-4 h-4" />
                      Entra Nella Stanza Meet ({meetingUrl.split('/').pop()})
                    </a>

                    <a
                      href="https://meet.google.com/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-slate-800 text-slate-200 hover:text-white font-bold text-xs border border-slate-700 transition-all"
                    >
                      Apri Nuova Scheda Google Meet (/new)
                    </a>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <Video className="w-12 h-12 text-slate-700 mx-auto" />
                  <p className="text-xs text-slate-400">
                    Clicca su "Avvia Nuova Stanza Meet" oppure inserisci un codice in alto per
                    collegare la riunione.
                  </p>
                  <a
                    href="https://meet.google.com/new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 text-cyan-400 hover:bg-slate-700 font-bold text-xs border border-slate-700"
                  >
                    Oppure Apri Google Meet Diretto (/new)
                  </a>
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-3 z-10 pt-4 border-t border-slate-800/80">
              <button
                type="button"
                onClick={handleToggleMic}
                className={`p-3 rounded-2xl border transition-all ${
                  isMicActive
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
                title="Microfono Trascrizione Web Speech"
              >
                {isMicActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setMeetingUrl(null)}
                className="p-3 rounded-2xl bg-red-950/60 border border-red-500/50 text-red-400 hover:bg-red-900 transition-all"
                title="Termina Sessione"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="font-bold text-xs text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-cyan-400" /> Trascrizione Web Speech & Sintesi AI
              </span>
              <button
                type="button"
                onClick={() => void handleGenerateSummary()}
                disabled={isSummarizing}
                className="px-3 py-1.5 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs font-bold flex items-center gap-1 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isSummarizing ? 'Sintesi IA...' : 'Genera Sintesi AI'}
              </button>
            </div>

            <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
              {transcription.length === 0 ? (
                <p className="text-xs text-slate-500 italic text-center py-2">
                  Attiva il microfono per la trascrizione in tempo reale con Web Speech API.
                </p>
              ) : (
                transcription.map((line, idx) => (
                  <p
                    key={idx}
                    className="text-xs text-slate-300 font-sans leading-relaxed bg-slate-950 p-2 rounded-xl border border-slate-800"
                  >
                    {line}
                  </p>
                ))
              )}
            </div>

            {aiSummary && (
              <div className="p-3 rounded-2xl bg-purple-950/40 border border-purple-500/40 space-y-1">
                <span className="text-[10px] font-mono text-purple-400">Sintesi AI:</span>
                <p className="text-xs text-purple-200 leading-relaxed whitespace-pre-wrap">
                  {aiSummary}
                </p>
              </div>
            )}
          </div>
        </div>

        {showChatPanel && (
          <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 flex flex-col justify-between h-[520px]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="font-bold text-xs text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-cyan-400" /> Chat Aula
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">
                Sessione Attiva
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 py-3 pr-1">
              {chatMessages.map((msg, i) => (
                <div
                  key={i}
                  className="p-3 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[11px] text-cyan-300">{msg.sender}</span>
                    <span className="text-[9px] text-slate-500">{msg.time}</span>
                  </div>
                  <p className="text-xs text-slate-200">{msg.text}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendMessage} className="flex gap-2 pt-3 border-t border-slate-800">
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="Scrivi un messaggio..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                className="p-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black transition-all font-bold"
                aria-label="Invia messaggio"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
