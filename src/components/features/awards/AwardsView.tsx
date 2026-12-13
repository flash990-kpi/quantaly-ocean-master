'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Trophy,
  Play,
  Users,
  ShieldCheck,
  AlertTriangle,
  Copy,
  Check,
  Clock,
  RotateCcw,
  Coins,
  Share2,
} from 'lucide-react';
import { awardsService, type WallDropResult } from '@/services/awardsService';
import { useToast } from '@/context/ToastContext';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import AwardsShareCardModal from '@/components/features/awards/AwardsShareCardModal';
import type {
  AwardsLeaderboardEntry,
  AwardsRoom,
  StemQuestion,
  TokenTransaction,
  UserProfile,
} from '@/types';

interface AwardsViewProps {
  user: UserProfile;
  onRewardTokens: (
    amount: number,
    reason: string,
    serverSynced?: { newBalance?: number; transaction?: TokenTransaction }
  ) => Promise<void> | void;
}

type AwardsPhase = 'lobby' | 'challenge' | 'wall' | 'results';

const MATCH_DURATION_SECONDS = 90;

export default function AwardsView({ user, onRewardTokens }: AwardsViewProps) {
  const { toast } = useToast();
  const [phase, setPhase] = useState<AwardsPhase>('lobby');
  const [leaderboard, setLeaderboard] = useState<AwardsLeaderboardEntry[]>([]);

  const [squadRoom, setSquadRoom] = useState<AwardsRoom | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [copiedSquad, setCopiedSquad] = useState(false);
  const [loadingSquad, setLoadingSquad] = useState(false);

  const [questions, setQuestions] = useState<StemQuestion[]>([]);
  const [matchToken, setMatchToken] = useState<string>('');
  const [answers, setAnswers] = useState<number[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(MATCH_DURATION_SECONDS);
  const [violations, setViolations] = useState(0);
  const [loadingPack, setLoadingPack] = useState(false);

  const [droppingWall, setDroppingWall] = useState(false);
  const [wallResult, setWallResult] = useState<WallDropResult | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  useEffect(() => {
    const unsub = awardsService.subscribeLeaderboard(user.isDemoUser, setLeaderboard);
    return () => unsub();
  }, [user.isDemoUser]);

  useEffect(() => {
    if (!squadRoom?.code) return;
    const unsub = awardsService.subscribeSquadRoom(
      squadRoom.code,
      user.isDemoUser,
      (updated) => {
        if (updated) setSquadRoom(updated);
      }
    );
    return () => unsub();
  }, [squadRoom?.code, user.isDemoUser]);

  useEffect(() => {
    if (phase !== 'challenge') return;
    const handleVisibility = () => {
      if (document.hidden) {
        setViolations((v) => v + 1);
        toast({
          title: 'Avviso Anti-Cheat',
          description: 'Cambio scheda rilevato durante la prova STEM: applicata penalità al bonus.',
          variant: 'warning',
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [phase, toast]);

  useEffect(() => {
    if (phase !== 'challenge') return;
    if (timeLeft <= 0) {
      setPhase('wall');
      return;
    }
    const timer = setInterval(() => {
      setTimeLeft((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, timeLeft]);

  const startMatch = useCallback(async () => {
    setLoadingPack(true);
    try {
      const pack = await awardsService.fetchStemPack();
      if (!pack || pack.questions.length === 0) {
        toast({
          title: 'Impossibile avviare la sfida',
          description: 'Nessuna domanda STEM restituita dal server.',
          variant: 'error',
        });
        return;
      }
      if (squadRoom) {
        await awardsService.markSquadStatus(squadRoom.code, 'in_progress', user.isDemoUser);
      }
      setQuestions(pack.questions);
      setMatchToken(pack.matchToken);
      setAnswers([]);
      setCurrentIdx(0);
      setSelectedOption(null);
      setViolations(0);
      setWallResult(null);
      setTimeLeft(MATCH_DURATION_SECONDS);
      setPhase('challenge');
    } finally {
      setLoadingPack(false);
    }
  }, [squadRoom, user.isDemoUser, toast]);

  const handleAnswer = (optionIdx: number) => {
    if (selectedOption !== null) return;
    const currentQ = questions[currentIdx];
    if (!currentQ) return;

    setSelectedOption(optionIdx);
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIdx] = optionIdx;
      return next;
    });

    setTimeout(() => {
      if (currentIdx + 1 < questions.length) {
        setCurrentIdx((i) => i + 1);
        setSelectedOption(null);
      } else {
        setPhase('wall');
      }
    }, 380);
  };

  const handleDropTheWall = async () => {
    if (!matchToken) return;
    setDroppingWall(true);
    try {
      const paddedAnswers = questions.map((_, idx) =>
        typeof answers[idx] === 'number' ? answers[idx] : -1
      );
      const res = await awardsService.dropTheWall({
        user,
        matchToken,
        answers: paddedAnswers,
        violations,
        squadCode: squadRoom?.code,
      });
      setWallResult(res);
      if (squadRoom) {
        await awardsService.markSquadStatus(squadRoom.code, 'completed', user.isDemoUser);
      }
      if (res.totalBonusTokens > 0) {
        await onRewardTokens(
          res.totalBonusTokens,
          `Quantaly Awards (${res.correctCount}/${res.totalQuestions} STEM verificati + The Wall)`,
          res.persistedOnServer
            ? { newBalance: res.newBalance, transaction: res.rewardTransaction }
            : undefined
        );
      }
      setLeaderboard((prev) => {
        const existing = prev.find((e) => e.uid === user.uid);
        const updatedEntry: AwardsLeaderboardEntry = {
          uid: user.uid,
          displayName: user.displayName,
          schoolName: user.schoolName,
          bestScore: Math.max(existing?.bestScore ?? 0, res.totalBonusTokens),
          totalAwardsQnt: (existing?.totalAwardsQnt ?? 0) + res.totalBonusTokens,
          accuracy: res.accuracy,
          matchesPlayed: (existing?.matchesPlayed ?? 0) + 1,
          violations: (existing?.violations ?? 0) + violations,
          updatedAt: new Date().toISOString(),
        };
        const others = prev.filter((e) => e.uid !== user.uid);
        return [...others, updatedEntry].sort((a, b) => b.totalAwardsQnt - a.totalAwardsQnt);
      });
      setPhase('results');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore durante il calcolo di The Wall.';
      toast({ title: 'Errore The Wall', description: msg, variant: 'error' });
    } finally {
      setDroppingWall(false);
    }
  };

  const handleCreateSquad = async () => {
    setLoadingSquad(true);
    try {
      const room = await awardsService.createSquadRoom(user);
      setSquadRoom(room);
      toast({
        title: `Squadra creata: ${room.code}`,
        description: 'Condividi il codice con i tuoi compagni prima di avviare la sfida.',
        variant: 'success',
      });
    } finally {
      setLoadingSquad(false);
    }
  };

  const handleJoinSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setLoadingSquad(true);
    try {
      const room = await awardsService.joinSquadRoom(user, joinCode);
      setSquadRoom(room);
      setJoinCode('');
      toast({
        title: `Unito alla squadra ${room.code}`,
        description: `Host: ${room.hostName}`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Squadra non trovata.';
      toast({ title: 'Codice non valido', description: msg, variant: 'error' });
    } finally {
      setLoadingSquad(false);
    }
  };

  const copySquadCode = async () => {
    if (!squadRoom) return;
    try {
      await navigator.clipboard.writeText(squadRoom.code);
      setCopiedSquad(true);
      setTimeout(() => setCopiedSquad(false), 1800);
    } catch {
      // ignore
    }
  };

  const activeQuestion = questions[currentIdx];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#1E2026]">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Quantaly Awards</h2>
          <p className="text-sm text-[#9A9DA6] mt-1">
            Affronta 5 quesiti STEM cronometrati, attiva The Wall certificato e scala la classifica
            ufficiale per guadagnare Crediti QNT.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#9A9DA6]">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Verifica attiva · Accredito diretto sui tuoi Crediti QNT</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {phase === 'lobby' && (
            <div className="space-y-6">
              <div className="relative overflow-hidden bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 space-y-5 ambient-copper">
                <AuroraBackdrop variant="header" />
                <div className="relative z-10 flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      {squadRoom
                        ? `Squadra pronta · Codice ${squadRoom.code}`
                        : 'Sfida Classificata STEM + The Wall'}
                    </h3>
                    <p className="text-sm text-[#9A9DA6] mt-1">
                      5 domande di Fisica, Informatica, Matematica ed Elettronica in 90 secondi. Ogni
                      risposta corretta sblocca una sfera sul muro moltiplicatore di The Wall.
                    </p>
                  </div>
                  <Trophy className="w-6 h-6 text-[#FF6B2B] flex-shrink-0" />
                </div>

                {squadRoom && (
                  <div className="relative z-10 p-4 rounded-xl bg-[#050506]/95 border border-[#1E2026] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#9A9DA6]">
                        Membri in lobby ({squadRoom.members.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => void copySquadCode()}
                        className="text-xs font-medium text-[#FF6B2B] hover:text-[#FF7E45] flex items-center gap-1"
                      >
                        {copiedSquad ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedSquad ? 'Copiato' : `Copia ${squadRoom.code}`}</span>
                      </button>
                    </div>
                    <div className="divide-y divide-[#1E2026] text-xs">
                      {squadRoom.members.map((m) => (
                        <div key={m.uid} className="py-1.5 flex items-center justify-between">
                          <span className="text-white font-medium">{m.name}</span>
                          <span className="text-emerald-400">Pronto</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="relative z-10 flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void startMatch()}
                    disabled={loadingPack}
                    className="min-h-[44px] px-5 py-3 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <Play className="w-4 h-4" />
                    <span>
                      {loadingPack
                        ? 'Preparazione quesiti...'
                        : squadRoom
                          ? 'Avvia sfida di squadra'
                          : 'Avvia sfida individuale subito'}
                    </span>
                  </button>

                  {squadRoom && (
                    <button
                      type="button"
                      onClick={() => setSquadRoom(null)}
                      className="min-h-[44px] px-4 py-3 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-sm font-medium text-[#CBD5E1] transition-colors"
                    >
                      Esci dalla squadra
                    </button>
                  )}
                </div>
              </div>

              {!squadRoom && (
                <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#FF6B2B]" />
                      <h4 className="font-display text-sm font-bold text-white">
                        Crea una squadra scolastica
                      </h4>
                    </div>
                    <p className="text-xs text-[#9A9DA6] leading-relaxed">
                      Genera un codice squadra sincronizzato su Firestore per invitare compagni di
                      classe nella stessa sessione Awards.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCreateSquad()}
                      disabled={loadingSquad}
                      className="px-4 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-semibold text-white transition-colors disabled:opacity-50"
                    >
                      Crea codice squadra
                    </button>
                  </div>

                  <form
                    onSubmit={handleJoinSquad}
                    className="space-y-3 md:border-l md:border-[#1E2026] md:pl-6"
                  >
                    <h4 className="font-display text-sm font-bold text-white">
                      Unisciti con codice squadra
                    </h4>
                    <p className="text-xs text-[#9A9DA6]">
                      Inserisci il codice ricevuto dal caposquadra (es. QNT-4F8A).
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="QNT-XXXX"
                        className="flex-1 bg-[#050506] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                      />
                      <button
                        type="submit"
                        disabled={loadingSquad || !joinCode.trim()}
                        className="px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        Entra
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {phase === 'challenge' && activeQuestion && (
            <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 space-y-6">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#1E2026]">
                <div className="text-xs text-[#9A9DA6] tabular-nums">
                  Domanda{' '}
                  <strong className="text-white">
                    {currentIdx + 1} / {questions.length}
                  </strong>
                  {activeQuestion.category ? ` · ${activeQuestion.category}` : ''}
                </div>

                <div className="flex items-center gap-4 text-xs tabular-nums">
                  {violations > 0 && (
                    <span className="text-amber-400 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> {violations} avvisi
                    </span>
                  )}
                  <span
                    className={`font-semibold flex items-center gap-1.5 ${
                      timeLeft <= 20 ? 'text-rose-400' : 'text-[#FF6B2B]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" /> {timeLeft}s
                  </span>
                </div>
              </div>

              <div className="h-1.5 w-full bg-[#141518] rounded overflow-hidden">
                <div
                  className="h-full bg-[#FF6B2B] transition-all duration-300"
                  style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
                />
              </div>

              <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-snug">
                {activeQuestion.question}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeQuestion.options.map((opt, idx) => {
                  const isSelected = selectedOption === idx;
                  let btnStyle = 'bg-[#141518] hover:bg-[#1C1E24] border-[#262930] text-white';
                  if (selectedOption !== null) {
                    if (isSelected) {
                      btnStyle = 'bg-[#1D1510] border-[#FF6B2B] text-white';
                    } else {
                      btnStyle = 'bg-[#050506] border-[#1E2026] text-[#6B6E77]';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={selectedOption !== null}
                      onClick={() => handleAnswer(idx)}
                      className={`p-4 rounded-xl border text-left text-sm font-medium transition-colors ${btnStyle}`}
                    >
                      <span className="text-xs text-[#6B6E77] mr-2 tabular-nums">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {phase === 'wall' && (
            <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 space-y-6">
              <div className="space-y-1.5">
                <h3 className="font-display text-xl font-bold text-white">
                  Fase Finale: Verifica Server & The Wall
                </h3>
                <p className="text-sm text-[#9A9DA6]">
                  Hai inviato{' '}
                  <strong className="text-white tabular-nums">
                    {answers.filter((a) => typeof a === 'number').length} su {questions.length}
                  </strong>{' '}
                  risposte sigillate. Le risposte vengono valutate esclusivamente sul server
                  Quantaly (verifica certificata) per sbloccare le sfere di The Wall.
                </p>
              </div>

              <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5 pt-2">
                {[150, 300, 500, 300, 150].map((val, idx) => (
                  <div
                    key={idx}
                    className="bg-[#050506] border border-[#222429] rounded-xl p-2 sm:p-3 text-center space-y-1"
                  >
                    <p className="text-[10px] sm:text-[11px] text-[#6B6E77] tabular-nums">
                      Slot {idx + 1}
                    </p>
                    <p className="font-display text-xs sm:text-base font-bold text-[#FF6B2B] tabular-nums">
                      +{val}
                    </p>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void handleDropTheWall()}
                disabled={droppingWall}
                className="w-full py-3.5 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <Coins className="w-4 h-4" />
                <span>
                  {droppingWall ? 'Calcolo server in corso...' : 'Lancia le sfere su The Wall'}
                </span>
              </button>
            </div>
          )}

          {phase === 'results' && wallResult && (
            <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#1E2026]">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Sfida completata</h3>
                  <p className="text-sm text-[#9A9DA6] mt-0.5">{wallResult.message}</p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-[#9A9DA6]">Premio accreditato</p>
                  <p className="font-display text-3xl font-bold text-[#FF6B2B] tabular-nums">
                    +{wallResult.totalBonusTokens.toLocaleString('it-IT')} $QNT
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#050506] border border-[#1E2026] rounded-xl p-3.5">
                  <p className="text-xs text-[#6B6E77]">Accuratezza STEM</p>
                  <p className="font-display text-lg font-bold text-white tabular-nums mt-0.5">
                    {wallResult.accuracy}%
                  </p>
                </div>
                <div className="bg-[#050506] border border-[#1E2026] rounded-xl p-3.5">
                  <p className="text-xs text-[#6B6E77]">Sfere lanciate</p>
                  <p className="font-display text-lg font-bold text-[#FF6B2B] tabular-nums mt-0.5">
                    {wallResult.spheres.length}
                  </p>
                </div>
                <div className="bg-[#050506] border border-[#1E2026] rounded-xl p-3.5">
                  <p className="text-xs text-[#6B6E77]">Segnalazioni anti-cheat</p>
                  <p className="font-display text-lg font-bold text-white tabular-nums mt-0.5">
                    {violations}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#9A9DA6]">Dettaglio sfere The Wall</p>
                <div className="divide-y divide-[#1E2026] border border-[#1E2026] rounded-xl">
                  {wallResult.spheres.map((sphere) => (
                    <div
                      key={sphere.id}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="text-[#CBD5E1] tabular-nums">
                        Sfera #{sphere.id} · Slot {sphere.slot}
                      </span>
                      <span className="font-semibold text-[#FF6B2B] tabular-nums">
                        +{sphere.multiplier} $QNT
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShareModalOpen(true)}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold flex items-center gap-2 transition-colors"
                >
                  <Share2 className="w-4 h-4" /> Condividi risultato
                </button>
                <button
                  type="button"
                  onClick={() => void startMatch()}
                  className="min-h-[44px] px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" /> Gioca un’altra partita
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('lobby')}
                  className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-sm font-medium text-[#CBD5E1] transition-colors"
                >
                  Torna alla lobby
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right 4 columns: Live Global Leaderboard */}
        <aside className="lg:col-span-4 bg-[#0D0E10] border border-[#222429] rounded-2xl">
          <div className="px-5 py-4 border-b border-[#1E2026] flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white">Classifica Awards</h3>
            <span className="text-xs text-[#6B6E77] tabular-nums">
              {leaderboard.length} partecipanti
            </span>
          </div>

          <div className="divide-y divide-[#1E2026]">
            {leaderboard.length === 0 ? (
              <p className="p-6 text-xs text-[#9A9DA6] text-center">
                Nessuna partita conclusa ancora. Completa la tua prima sfida per entrare in
                classifica.
              </p>
            ) : (
              leaderboard.map((entry, idx) => {
                const isMe = entry.uid === user.uid;
                return (
                  <div
                    key={entry.uid}
                    className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                      isMe ? 'bg-[#141518]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 text-xs font-bold tabular-nums ${
                          idx === 0 ? 'text-[#FF6B2B]' : 'text-[#6B6E77]'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {entry.displayName} {isMe ? '(Tu)' : ''}
                        </p>
                        <p className="text-[11px] text-[#6B6E77] truncate tabular-nums">
                          {entry.schoolName} · {entry.accuracy}% · {entry.matchesPlayed} partite
                        </p>
                      </div>
                    </div>

                    <span className="text-xs font-semibold text-[#FF6B2B] tabular-nums flex-shrink-0">
                      {entry.totalAwardsQnt.toLocaleString('it-IT')} $QNT
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      {wallResult && (
        <AwardsShareCardModal
          open={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          schoolName={user.schoolName}
          subjectLabel={
            questions[0]?.category ? `Sfida STEM · ${questions[0].category}` : 'Sfida STEM Classificata'
          }
          accuracy={wallResult.accuracy}
          scoreTokens={wallResult.totalBonusTokens}
          correctCount={wallResult.correctCount}
          totalQuestions={wallResult.totalQuestions}
        />
      )}
    </div>
  );
}
