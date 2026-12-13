'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Trophy,
  ShieldAlert,
  Clock,
  Users,
  Sparkles,
  Award,
  Lock,
  Radio,
  CheckCircle2,
  FastForward,
} from 'lucide-react';
import type { StemQuestion, UserProfile, WallSphere } from '@/types';
import { calendarService } from '@/lib/workspaceService';
import { awardsService } from '@/services/awardsService';
import { useToast } from '@/context/ToastContext';

interface AwardsViewProps {
  user: UserProfile;
  onRewardTokens: (amount: number, reason: string) => void;
}

type ArenaState = 'lobby' | 'countdown' | 'in_progress' | 'the_wall' | 'completed';

const ARENA_COMPLETION_BONUS = 500;
const STEM_CORRECT_BONUS = 150;

export default function AwardsView({ user, onRewardTokens }: AwardsViewProps) {
  const { toast } = useToast();
  const [eventState, setEventState] = useState<ArenaState>('lobby');

  const [readyUsersCount, setReadyUsersCount] = useState(3);
  const [stabilizationCountdown, setStabilizationCountdown] = useState(180);
  const [matchTimer, setMatchTimer] = useState(3600);
  const [cheatViolationsCount, setCheatViolationsCount] = useState(0);
  const [cheatWarning, setCheatWarning] = useState<string | null>(null);

  const [stemQuestion, setStemQuestion] = useState<StemQuestion | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answerSubmitted, setAnswerSubmitted] = useState<'correct' | 'wrong' | null>(null);

  const [wallSpheres, setWallSpheres] = useState<WallSphere[]>([]);
  const [isWallDropping, setIsWallDropping] = useState(false);
  const [bonusTokensEarned, setBonusTokensEarned] = useState(0);

  const loadStemQuestion = useCallback(async () => {
    const question = await awardsService.fetchStemQuestion();
    if (question) {
      setStemQuestion(question);
    }
  }, []);

  // Anti-Cheat Event Listeners (properly cleaned up on unmount/state change)
  useEffect(() => {
    if (eventState !== 'in_progress' && eventState !== 'the_wall') return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setCheatViolationsCount((prev) => prev + 1);
        setCheatWarning('ANTI-CHEAT: Rilevato cambio scheda / passaggio in background.');
      }
    };

    const handleBlur = () => {
      setCheatViolationsCount((prev) => prev + 1);
      setCheatWarning('ANTI-CHEAT: Perdita di focus rilevata sulla finestra attiva.');
    };

    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      setCheatViolationsCount((prev) => prev + 1);
      setCheatWarning('ANTI-CHEAT: Selezione e copia del testo disattivate durante la prova.');
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('copy', handleCopy);
    window.addEventListener('contextmenu', handleContextMenu);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('copy', handleCopy);
      window.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [eventState]);

  // Stabilization Countdown Timer
  useEffect(() => {
    if (eventState !== 'countdown') return;

    if (stabilizationCountdown <= 0) {
      setEventState('in_progress');
      void loadStemQuestion();
      return;
    }

    const timer = setInterval(() => {
      setStabilizationCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [eventState, stabilizationCountdown, loadStemQuestion]);

  // Match Timer
  useEffect(() => {
    if (eventState !== 'in_progress' || matchTimer <= 0) return;

    const timer = setInterval(() => {
      setMatchTimer((prev) => {
        if (prev === 1800) {
          setEventState('the_wall');
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [eventState, matchTimer]);

  const handlePressReady = () => {
    setReadyUsersCount(4);
    setStabilizationCountdown(180);
    setMatchTimer(3600);
    setCheatViolationsCount(0);
    setCheatWarning(null);
    setSelectedOption(null);
    setAnswerSubmitted(null);
    setWallSpheres([]);
    setBonusTokensEarned(0);
    setEventState('countdown');

    calendarService
      .createEvent({
        summary: 'Quantaly Awards Arena',
        start: { dateTime: new Date().toISOString() },
        end: { dateTime: new Date(Date.now() + 3600000).toISOString() },
      })
      .catch(() => null);
  };

  const handleSkipCountdown = () => {
    setStabilizationCountdown(0);
    setEventState('in_progress');
    void loadStemQuestion();
  };

  const handleSubmitStemAnswer = () => {
    if (!stemQuestion || selectedOption === null) return;
    if (selectedOption === stemQuestion.correctOption) {
      setAnswerSubmitted('correct');
      onRewardTokens(STEM_CORRECT_BONUS, 'Risposta corretta Quesito STEM Quantaly Awards');
    } else {
      setAnswerSubmitted('wrong');
      toast({
        title: 'Risposta errata',
        description: `La risposta corretta era: "${stemQuestion.options[stemQuestion.correctOption]}". Puoi comunque procedere a The Wall!`,
        variant: 'warning',
      });
    }
  };

  const handleDropTheWallSpheres = async () => {
    setIsWallDropping(true);
    try {
      const result = await awardsService.dropTheWall(user.uid, user.isDemoUser);
      setWallSpheres(result.spheres);
      setBonusTokensEarned(result.totalBonusTokens);
      if (result.totalBonusTokens > 0) {
        onRewardTokens(result.totalBonusTokens, 'The Wall Server Drop Bonus');
      }
    } catch (error) {
      toast({
        title: 'Errore The Wall',
        description:
          error instanceof Error ? error.message : 'Impossibile calcolare il bonus The Wall.',
        variant: 'error',
      });
    } finally {
      setIsWallDropping(false);
    }
  };

  const handleCompleteArena = () => {
    onRewardTokens(ARENA_COMPLETION_BONUS, 'Completamento Neural Squads Arena');
    setEventState('completed');
  };

  const handleResetToLobby = () => {
    setReadyUsersCount(3);
    setEventState('lobby');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6 select-none">
      {/* Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-purple-950 via-slate-900 to-cyan-950 border border-purple-500/40 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-amber-400 font-extrabold text-xs">
            <Trophy className="w-5 h-5 text-amber-400" />
            <span>QUANTALY AWARDS • ESPORT COGNITIVO</span>
          </div>
          <span className="text-xs font-mono px-3 py-1 rounded-xl bg-amber-950 text-amber-300 border border-amber-800">
            Bonus Arena + The Wall Server Drop
          </span>
        </div>
        <h2 className="text-2xl font-black text-white">Neural Squads Arena</h2>
        <p className="text-xs text-slate-300 max-w-2xl">
          Sfida STEM con modalità Sandbox Anti-Cheat lato browser e calcolo dei moltiplicatori
          &ldquo;The Wall&rdquo; lato server.
        </p>
      </div>

      {/* Anti-Cheat Banner */}
      {cheatWarning && (
        <div className="p-4 rounded-2xl bg-red-950/80 border border-red-500 text-red-200 text-xs font-bold flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-400 flex-shrink-0" /> {cheatWarning} (Avvisi:{' '}
            {cheatViolationsCount})
          </span>
          <button
            type="button"
            onClick={() => setCheatWarning(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Chiudi avviso anti-cheat"
          >
            ✕
          </button>
        </div>
      )}

      {/* STATE 1: LOBBY */}
      {eventState === 'lobby' && (
        <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-6 max-w-2xl mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center mx-auto text-purple-400">
            <Users className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <h3 className="text-xl font-bold text-white">Stanza di Attesa Squadra</h3>
            <p className="text-xs text-slate-400">
              Premi &ldquo;Sono Pronto&rdquo; per avviare la sincronizzazione e la sessione STEM.
            </p>
          </div>

          <div className="flex items-center justify-center gap-2 text-xs font-mono text-cyan-400 bg-slate-950 p-3 rounded-2xl border border-slate-800">
            <Radio className="w-4 h-4 text-cyan-400 animate-pulse" />
            <span>Membri pronti (lobby simulata): {readyUsersCount} / 4</span>
          </div>

          <button
            type="button"
            onClick={handlePressReady}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 via-purple-600 to-emerald-500 text-black font-extrabold text-xs shadow-xl shadow-cyan-500/20 hover:scale-[1.02] transition-all"
          >
            Sono Pronto! (Avvia Sessione Arena)
          </button>
        </div>
      )}

      {/* STATE 2: COUNTDOWN */}
      {eventState === 'countdown' && (
        <div className="p-8 rounded-3xl bg-slate-900 border border-cyan-500/40 text-center space-y-6 max-w-2xl mx-auto">
          <Clock className="w-16 h-16 text-cyan-400 mx-auto animate-pulse" />
          <h3 className="text-xl font-bold text-white">Stabilizzazione Reti e Squadre</h3>
          <p className="text-2xl font-mono font-black text-cyan-300">{stabilizationCountdown}s</p>
          <p className="text-xs text-slate-400">
            Preparati! Al termine del countdown si attiverà la modalità Sandbox Anti-Cheat.
          </p>
          <button
            type="button"
            onClick={handleSkipCountdown}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs transition-all"
          >
            <FastForward className="w-4 h-4" /> Avvia Subito (Modalità Rapida)
          </button>
        </div>
      )}

      {/* STATE 3: IN PROGRESS */}
      {eventState === 'in_progress' && (
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Lock className="w-4 h-4 text-emerald-400" />
              <span>Modalità Sandbox Anti-Cheat Attiva</span>
            </div>
            <span className="font-mono text-xs text-cyan-400">
              Tempo Rimanente: {Math.floor(matchTimer / 60)}m {matchTimer % 60}s
            </span>
          </div>

          <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 space-y-4">
            <h3 className="font-bold text-sm text-white">Quesito STEM eSport Quantaly</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              {stemQuestion?.question || 'Caricamento quesito dal server...'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(stemQuestion?.options || []).map((opt, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={answerSubmitted !== null}
                  onClick={() => setSelectedOption(i)}
                  className={`p-3.5 rounded-xl text-xs font-bold transition-all border text-left ${
                    selectedOption === i
                      ? 'bg-cyan-950 border-cyan-500 text-cyan-200'
                      : 'bg-slate-900 border-slate-800 text-white hover:border-cyan-500'
                  } disabled:opacity-75`}
                >
                  {opt}
                </button>
              ))}
            </div>

            {answerSubmitted && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  answerSubmitted === 'correct'
                    ? 'bg-emerald-950/60 border border-emerald-500/50 text-emerald-300'
                    : 'bg-amber-950/60 border border-amber-500/50 text-amber-200'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                {answerSubmitted === 'correct'
                  ? `Risposta esatta! +${STEM_CORRECT_BONUS} $QNT accreditati.`
                  : 'Risposta registrata. Prosegui verso The Wall per i moltiplicatori bonus!'}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              {answerSubmitted === null ? (
                <button
                  type="button"
                  disabled={selectedOption === null}
                  onClick={handleSubmitStemAnswer}
                  className="px-5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs disabled:opacity-40 transition-all"
                >
                  Conferma Risposta STEM
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setEventState('the_wall')}
                  className="px-5 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs transition-all"
                >
                  Vai a &ldquo;The Wall&rdquo; →
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STATE 4: THE WALL */}
      {eventState === 'the_wall' && (
        <div className="p-8 rounded-3xl bg-slate-900 border border-amber-500/60 text-center space-y-6 max-w-2xl mx-auto">
          <Sparkles className="w-16 h-16 text-amber-400 mx-auto animate-bounce" />
          <h3 className="text-2xl font-black text-white">L&apos;Evento &ldquo;The Wall&rdquo;!</h3>
          <p className="text-xs text-slate-300">
            Lancia le 3 sfere virtuali sulla griglia stocastica per calcolare i moltiplicatori bonus
            lato server!
          </p>

          <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 relative min-h-[180px] flex flex-col items-center justify-center gap-4">
            {isWallDropping ? (
              <p className="text-xs font-mono text-amber-400 animate-pulse">
                Calcolo caduta sfere sul server in corso...
              </p>
            ) : wallSpheres.length > 0 ? (
              <div className="space-y-4 w-full">
                <p className="text-sm font-bold text-emerald-400">
                  Moltiplicatori Calcolati dal Server!
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {wallSpheres.map((sphere) => (
                    <div
                      key={sphere.id}
                      className="p-3 rounded-xl bg-slate-900 border border-amber-500/40"
                    >
                      <p className="text-[10px] font-mono text-slate-400">
                        Sfera #{sphere.id} (Slot {sphere.slot})
                      </p>
                      <p className="text-sm font-black text-amber-300 mt-1">
                        +{sphere.multiplier} $QNT
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-2xl font-black text-amber-400">
                  Totale Bonus: +{bonusTokensEarned} $QNT
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Premi il pulsante qui sotto per lanciare le sfere su The Wall!
              </p>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleDropTheWallSpheres}
              disabled={isWallDropping || wallSpheres.length > 0}
              className="px-5 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs shadow-lg shadow-amber-500/20 disabled:opacity-50"
            >
              Lancia Sfere su The Wall
            </button>

            {wallSpheres.length > 0 && (
              <button
                type="button"
                onClick={handleCompleteArena}
                className="px-5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs"
              >
                Concludi Sfida e Riscatta Premio
              </button>
            )}
          </div>
        </div>
      )}

      {/* STATE 5: COMPLETED */}
      {eventState === 'completed' && (
        <div className="p-8 rounded-3xl bg-slate-900 border border-emerald-500/50 text-center space-y-4 max-w-2xl mx-auto">
          <Award className="w-16 h-16 text-amber-400 mx-auto animate-bounce" />
          <h3 className="text-2xl font-black text-white">Sfida Quantaly Awards Completata!</h3>
          <p className="text-xs text-slate-300">
            Sessione conclusa con {cheatViolationsCount} segnalazioni anti-cheat. Tutti i token sono
            stati accreditati sul tuo profilo.
          </p>
          <p className="text-xl font-bold text-amber-400">
            Totale Ottenuto: +
            {ARENA_COMPLETION_BONUS +
              bonusTokensEarned +
              (answerSubmitted === 'correct' ? STEM_CORRECT_BONUS : 0)}{' '}
            $QNT
          </p>
          <button
            type="button"
            onClick={handleResetToLobby}
            className="px-6 py-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold text-xs"
          >
            Torna alla Lobby
          </button>
        </div>
      )}
    </div>
  );
}
