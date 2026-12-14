'use client';

import React, { useState } from 'react';
import { Trophy, CheckCircle2, Swords } from 'lucide-react';
import type { BracketMatch, SchoolTournament } from '@/types';

interface TournamentBracketTreeProps {
  tournament: SchoolTournament;
  isCommittee: boolean;
  onAdvanceMatch?: (
    tournamentId: string,
    matchId: string,
    scoreA: number,
    scoreB: number,
    winnerUid: string
  ) => Promise<void>;
}

function getRoundLabel(round: number, totalRounds: number): string {
  const fromEnd = totalRounds - round;
  if (fromEnd === 0) return 'Finale';
  if (fromEnd === 1) return 'Semifinali';
  if (fromEnd === 2) return 'Quarti di Finale';
  if (fromEnd === 3) return 'Ottavi di Finale';
  return `Turno ${round}`;
}

export default function TournamentBracketTree({
  tournament,
  isCommittee,
  onAdvanceMatch,
}: TournamentBracketTreeProps) {
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, { a: string; b: string }>>({});
  const [submittingMatchId, setSubmittingMatchId] = useState<string | null>(null);

  const matches = tournament.bracketMatches || [];
  if (matches.length === 0) {
    return (
      <div className="p-5 rounded-xl border border-[#1E2026] bg-[#050506]/70 text-center space-y-1.5">
        <Swords className="w-5 h-5 text-[#6B6E77] mx-auto" />
        <p className="text-sm font-medium text-[#F5F5F7]">Tabellone non ancora sorteggiato</p>
        <p className="text-xs text-[#9A9DA6]">
          Appena il Comitato avvierà il sorteggio server-side, gli abbinamenti appariranno qui in tempo reale.
        </p>
      </div>
    );
  }

  const totalRounds = Math.max(...matches.map((m) => m.round));
  const rounds = Array.from({ length: totalRounds }, (_, i) => i + 1);

  const handleAdvance = async (match: BracketMatch, winnerUid: string) => {
    if (!onAdvanceMatch) return;
    const draft = scoreDrafts[match.id] || { a: '0', b: '0' };
    const parsedA = Math.max(0, Number.parseInt(draft.a || '0', 10) || 0);
    const parsedB = Math.max(0, Number.parseInt(draft.b || '0', 10) || 0);
    setSubmittingMatchId(match.id);
    try {
      await onAdvanceMatch(tournament.id, match.id, parsedA, parsedB, winnerUid);
    } finally {
      setSubmittingMatchId(null);
    }
  };

  return (
    <div className="space-y-4">
      {tournament.status === 'completed' && tournament.podium?.firstName && (
        <div className="p-4 rounded-xl border border-[#FF6B2B]/35 bg-[#FF6B2B]/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-[#FF6B2B]/20 border border-[#FF6B2B]/40 text-[#FF6B2B] flex items-center justify-center flex-shrink-0">
              <Trophy className="w-4 h-4" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF6B2B]">
                Podio Ufficiale d’Istituto
              </p>
              <p className="text-sm font-bold text-[#F5F5F7]">
                1° {tournament.podium.firstName}
                {tournament.podium.secondName ? ` · 2° ${tournament.podium.secondName}` : ''}
                {tournament.podium.thirdName ? ` · 3° ${tournament.podium.thirdName}` : ''}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-[#FF6B2B] font-semibold">
            Bonus +150 / +90 / +50 $QNT accreditati
          </span>
        </div>
      )}

      <div className="overflow-x-auto pb-2">
        <div className="flex items-stretch gap-4 min-w-max">
          {rounds.map((round) => {
            const roundMatches = matches
              .filter((m) => m.round === round)
              .sort((a, b) => a.matchIndex - b.matchIndex);
            const label = getRoundLabel(round, totalRounds);

            return (
              <div key={round} className="w-[244px] flex-shrink-0 flex flex-col gap-3">
                <div className="px-2.5 py-1.5 rounded-lg bg-[#0D0E12] border border-[#1E2026] flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9A9DA6]">
                    {label}
                  </span>
                  <span className="text-[10px] font-mono text-[#6B6E77]">
                    {roundMatches.length} {roundMatches.length === 1 ? 'match' : 'match'}
                  </span>
                </div>

                <div className="flex-1 flex flex-col justify-around gap-3">
                  {roundMatches.map((match) => {
                    const canAdminAdvance =
                      isCommittee &&
                      Boolean(onAdvanceMatch) &&
                      match.status === 'ready' &&
                      Boolean(match.playerA && match.playerB) &&
                      tournament.status !== 'completed';
                    const draft = scoreDrafts[match.id] || {
                      a: match.scoreA != null ? String(match.scoreA) : '',
                      b: match.scoreB != null ? String(match.scoreB) : '',
                    };
                    const isBusy = submittingMatchId === match.id;

                    return (
                      <div
                        key={match.id}
                        className={`rounded-xl border p-2.5 space-y-2 transition-colors ${
                          match.status === 'ready'
                            ? 'border-[#FF6B2B]/40 bg-[#07080B]'
                            : 'border-[#1E2026] bg-[#07080B]/85'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] text-[#6B6E77] font-mono">
                          <span>#{match.matchIndex + 1}</span>
                          <span
                            className={
                              match.status === 'completed'
                                ? 'text-emerald-400'
                                : match.status === 'ready'
                                  ? 'text-[#FF6B2B]'
                                  : 'text-[#6B6E77]'
                            }
                          >
                            {match.status === 'completed'
                              ? 'Concluso'
                              : match.status === 'ready'
                                ? 'In corso'
                                : 'In attesa'}
                          </span>
                        </div>

                        {/* Player A */}
                        <div
                          className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                            match.winnerUid && match.playerA?.uid === match.winnerUid
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-[#F5F5F7] font-semibold'
                              : 'border-[#1E2026] bg-[#0D0E12] text-[#C7C7CC]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate">
                              {match.playerA?.displayName || 'Da definire'}
                            </p>
                            {match.playerA && !match.playerA.isBye && (
                              <p className="text-[10px] font-mono text-[#6B6E77] truncate">
                                {match.playerA.userCode}
                              </p>
                            )}
                          </div>
                          {canAdminAdvance ? (
                            <input
                              type="number"
                              min={0}
                              max={999}
                              aria-label="Punteggio giocatore A"
                              value={draft.a}
                              onChange={(e) =>
                                setScoreDrafts((prev) => ({
                                  ...prev,
                                  [match.id]: { a: e.target.value, b: draft.b },
                                }))
                              }
                              placeholder="0"
                              className="w-11 px-1.5 py-0.5 rounded bg-[#050506] border border-[#262930] text-center font-mono text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                            />
                          ) : (
                            <span className="font-mono text-xs tabular-nums flex-shrink-0">
                              {match.scoreA != null ? match.scoreA : '—'}
                            </span>
                          )}
                        </div>

                        {/* Player B */}
                        <div
                          className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                            match.winnerUid && match.playerB?.uid === match.winnerUid
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-[#F5F5F7] font-semibold'
                              : 'border-[#1E2026] bg-[#0D0E12] text-[#C7C7CC]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate">
                              {match.playerB?.displayName || 'Da definire'}
                            </p>
                            {match.playerB && !match.playerB.isBye && (
                              <p className="text-[10px] font-mono text-[#6B6E77] truncate">
                                {match.playerB.userCode}
                              </p>
                            )}
                          </div>
                          {canAdminAdvance ? (
                            <input
                              type="number"
                              min={0}
                              max={999}
                              aria-label="Punteggio giocatore B"
                              value={draft.b}
                              onChange={(e) =>
                                setScoreDrafts((prev) => ({
                                  ...prev,
                                  [match.id]: { a: draft.a, b: e.target.value },
                                }))
                              }
                              placeholder="0"
                              className="w-11 px-1.5 py-0.5 rounded bg-[#050506] border border-[#262930] text-center font-mono text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                            />
                          ) : (
                            <span className="font-mono text-xs tabular-nums flex-shrink-0">
                              {match.scoreB != null ? match.scoreB : '—'}
                            </span>
                          )}
                        </div>

                        {canAdminAdvance && match.playerA && match.playerB && (
                          <div className="grid grid-cols-2 gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAdvance(match, match.playerA!.uid)}
                              className="px-2 py-1.5 rounded-lg bg-white hover:bg-[#E5E7EB] text-[#050506] text-[11px] font-semibold truncate transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                              title={`Avanza ${match.playerA.displayName}`}
                            >
                              <CheckCircle2 className="w-3 h-3 flex-shrink-0" />
                              <span className="truncate">{match.playerA.displayName.split(' ')[0]}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAdvance(match, match.playerB!.uid)}
                              className="px-2 py-1.5 rounded-lg bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white text-[11px] font-semibold truncate transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
                              title={`Avanza ${match.playerB.displayName}`}
                            >
                              <CheckCircle2 className="w-3 h-3 text-[#FF6B2B] flex-shrink-0" />
                              <span className="truncate">{match.playerB.displayName.split(' ')[0]}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
