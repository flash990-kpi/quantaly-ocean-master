'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Swords,
  Trophy,
  BookOpen,
  Ticket,
  Euro,
  Shield,
  QrCode,
  CheckCircle2,
  Clock,
  Flag,
  Video,
  MapPin,
  Sparkles,
  X,
  ExternalLink,
  AlertTriangle,
  Plus,
  RefreshCw,
  Lock,
  ShieldOff,
} from 'lucide-react';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';
import TournamentBracketTree from '@/components/features/campus/TournamentBracketTree';
import CampusCommitteeConsole from '@/components/features/campus/CampusCommitteeConsole';
import { campusService, type CampusAccessStatus } from '@/services/campusService';
import { useToast } from '@/context/ToastContext';
import { getSubjectAccent } from '@/lib/subjectColors';
import type {
  AbuseReport,
  CampusDiscipline,
  CampusPassSessionInfo,
  DropPartner,
  DropVoucher,
  EquipmentLogEntry,
  PeerTutoringSession,
  SchoolCampusConfig,
  SchoolStudentNotice,
  SchoolStudentSummary,
  SchoolTournament,
  TokenTransaction,
  TreasuryLedgerEntry,
  UserProfile,
} from '@/types';

interface CampusHubViewProps {
  user: UserProfile;
  onRewardTokens?: (
    amount: number,
    reason: string,
    serverSynced?: { newBalance?: number; transaction?: TokenTransaction }
  ) => Promise<void> | void;
}

type CampusTab = 'tournaments' | 'tutoring' | 'drop' | 'treasury' | 'committee';

const DISCIPLINE_META: Record<CampusDiscipline, { label: string; color: string }> = {
  tennistavolo: { label: 'Tennistavolo', color: 'text-[#FF6B2B] border-[#FF6B2B]/30 bg-[#FF6B2B]/10' },
  freccette_soft: { label: 'Freccette Soft-Tip', color: 'text-sky-400 border-sky-400/30 bg-sky-500/10' },
  biliardo: { label: 'Biliardo', color: 'text-emerald-400 border-emerald-400/30 bg-emerald-500/10' },
  docenti_vs_studenti: { label: 'Docenti vs Studenti', color: 'text-violet-400 border-violet-400/30 bg-violet-500/10' },
};

const INVENTORY_MILESTONES = [
  { id: 'phase1', label: 'Fase 1 · Tavolo Tennistavolo + Bersaglio Soft-Tip', targetEur: 420 },
  { id: 'phase2', label: 'Fase 2 · Kit Racchette Pro, Reti & Dardi di Scorta', targetEur: 550 },
  { id: 'phase3', label: 'Fase 3 · Tavolo Biliardo Ricreativo d’Istituto', targetEur: 1300 },
];

/** Deterministic geometric QR-style matrix SVG for offline check-in badge */
function DeterministicBadgeQr({ code }: { code: string }) {
  const cells = useMemo(() => {
    const size = 11;
    const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
    let hash = 2166136261;
    for (let i = 0; i < code.length; i++) {
      hash ^= code.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const setFinder = (ox: number, oy: number) => {
      for (let y = 0; y < 3; y++) {
        for (let x = 0; x < 3; x++) {
          grid[oy + y][ox + x] = !(x === 1 && y === 1);
        }
      }
    };
    setFinder(0, 0);
    setFinder(size - 3, 0);
    setFinder(0, size - 3);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const inFinder =
          (x < 3 && y < 3) || (x >= size - 3 && y < 3) || (x < 3 && y >= size - 3);
        if (inFinder) continue;
        hash ^= (y * 31 + x * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        grid[y][x] = (hash & 1) === 1;
      }
    }
    return grid;
  }, [code]);

  return (
    <svg
      viewBox="0 0 110 110"
      className="w-28 h-28 rounded-xl bg-white p-2 border border-[#222429]"
      role="img"
      aria-label={`Codice check-in ${code}`}
    >
      {cells.map((row, y) =>
        row.map((filled, x) =>
          filled ? (
            <rect key={`${x}-${y}`} x={x * 10} y={y * 10} width={9.2} height={9.2} rx={1.5} fill="#050506" />
          ) : null
        )
      )}
    </svg>
  );
}

export default function CampusHubView({ user, onRewardTokens }: CampusHubViewProps) {
  const { toast } = useToast();
  const miurCode = (user.miurCode || user.schoolCode || 'BETA-SANDBOX').toUpperCase();

  const [activeTab, setActiveTab] = useState<CampusTab>('tournaments');
  const [accessStatus, setAccessStatus] = useState<CampusAccessStatus | null>(null);
  const [campusConfig, setCampusConfig] = useState<SchoolCampusConfig | null>(null);
  const [tournaments, setTournaments] = useState<SchoolTournament[]>([]);
  const [ledger, setLedger] = useState<TreasuryLedgerEntry[]>([]);
  const [tutoringSessions, setTutoringSessions] = useState<PeerTutoringSession[]>([]);
  const [partners, setPartners] = useState<DropPartner[]>([]);
  const [myVouchers, setMyVouchers] = useState<DropVoucher[]>([]);
  const [equipmentLogs, setEquipmentLogs] = useState<EquipmentLogEntry[]>([]);
  const [abuseReports, setAbuseReports] = useState<AbuseReport[]>([]);
  const [sentNotices, setSentNotices] = useState<SchoolStudentNotice[]>([]);
  const [schoolRoster, setSchoolRoster] = useState<SchoolStudentSummary[]>([]);
  const [passSession, setPassSession] = useState<CampusPassSessionInfo | null>(() =>
    campusService.getActivePassSession()
  );

  // Interactive UI states
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);
  const [joinClassInput, setJoinClassInput] = useState(user.className || '4B');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showPlayerBadge, setShowPlayerBadge] = useState(false);

  // SOS Verifica tutoring state
  const [subjectFilter, setSubjectFilter] = useState<string>('Tutte');
  const [showTutorForm, setShowTutorForm] = useState(false);
  const [tutorSubject, setTutorSubject] = useState('Matematica');
  const [tutorSlot, setTutorSlot] = useState('Giovedì · 14:30–16:00');
  const [tutorMode, setTutorMode] = useState<'in_person_hub' | 'google_meet'>('in_person_hub');
  const [tutorMeetUrl, setTutorMeetUrl] = useState('');
  const [tutorConductChecked, setTutorConductChecked] = useState(false);

  const [bookingSession, setBookingSession] = useState<PeerTutoringSession | null>(null);
  const [bookingConductChecked, setBookingConductChecked] = useState(false);

  const [reportTarget, setReportTarget] = useState<{
    reportedUid: string;
    reportedName: string;
    context: 'peer_tutoring' | 'tournament' | 'chat';
    targetId?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');

  // Live clock tick for voucher expiry countdown (every 60s, zero Firestore reads)
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [syncingState, setSyncingState] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const loadCampusState = useCallback(async () => {
    if (user.isDemoUser) return;
    setSyncingState(true);
    try {
      const snap = await campusService.fetchCampusState();
      setAccessStatus(snap.accessStatus);
      setCampusConfig(snap.campusConfig);
      setTournaments(snap.tournaments);
      setLedger(snap.ledger);
      setTutoringSessions(snap.tutoringSessions);
      setPartners(snap.partners);
      setMyVouchers(snap.myVouchers);
      setEquipmentLogs(snap.equipmentLogs);
      setAbuseReports(snap.abuseReports);
      setSentNotices(snap.sentNotices || []);
      setSchoolRoster(snap.schoolRoster || []);
      if (!snap.accessStatus?.passActive) {
        setPassSession(null);
      }
    } catch {
      // Keep current state cleanly if server credentials are unavailable in demo/preview
    } finally {
      setSyncingState(false);
    }
  }, [user.isDemoUser]);

  useEffect(() => {
    void loadCampusState();
  }, [loadCampusState, user.uid, miurCode]);

  const isCommitteeMember = Boolean(
    accessStatus?.isCommittee ||
      campusConfig?.committeeUids?.includes(user.uid) ||
      user.role === 'headmaster'
  );

  const waiverApproved = Boolean(
    accessStatus?.waiverApproved ||
      user.waiverApproved ||
      campusConfig?.approvedWaiverUids?.includes(user.uid)
  );

  // Computed KPIs & School Leaderboard
  const treasuryStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const entry of ledger) {
      if (entry.type === 'income') income += entry.amountEur;
      else expense += entry.amountEur;
    }
    return {
      income,
      expense,
      balance: income - expense,
    };
  }, [ledger]);

  const schoolSportRanking = useMemo(() => {
    const scoreMap = new Map<string, { uid: string; name: string; userCode: string; points: number; wins: number }>();
    for (const trn of tournaments) {
      if (trn.status === 'revoked') continue;
      for (const m of trn.bracketMatches || []) {
        if (m.status === 'completed' && m.winnerUid) {
          const slot = m.playerA?.uid === m.winnerUid ? m.playerA : m.playerB;
          if (!slot || slot.isBye) continue;
          const prev = scoreMap.get(slot.uid) || {
            uid: slot.uid,
            name: slot.displayName,
            userCode: slot.userCode,
            points: 0,
            wins: 0,
          };
          prev.wins += 1;
          prev.points += 25;
          scoreMap.set(slot.uid, prev);
        }
      }
      if (trn.podium?.firstUid && scoreMap.has(trn.podium.firstUid)) {
        scoreMap.get(trn.podium.firstUid)!.points += 100;
      }
      if (trn.podium?.secondUid && scoreMap.has(trn.podium.secondUid)) {
        scoreMap.get(trn.podium.secondUid)!.points += 50;
      }
    }
    return Array.from(scoreMap.values())
      .sort((a, b) => b.points - a.points)
      .slice(0, 8);
  }, [tournaments]);

  const activeTournamentsCount = tournaments.filter(
    (t) => t.status !== 'completed' && t.status !== 'revoked'
  ).length;
  const openTutorsCount = tutoringSessions.filter((s) => s.status === 'open').length;

  const selectedTournament =
    tournaments.find((t) => t.id === selectedTournamentId && t.status !== 'revoked') ||
    tournaments.find((t) => t.status !== 'revoked') ||
    null;

  const availableSubjects = useMemo(() => {
    const set = new Set<string>(['Tutte']);
    tutoringSessions.forEach((s) => set.add(s.subject));
    return Array.from(set);
  }, [tutoringSessions]);

  const filteredTutoring = useMemo(() => {
    if (subjectFilter === 'Tutte') return tutoringSessions;
    return tutoringSessions.filter((s) => s.subject === subjectFilter);
  }, [tutoringSessions, subjectFilter]);

  const activePartners = useMemo(() => partners.filter((p) => p.active), [partners]);

  // Actions
  const handleJoinTournament = async (trn: SchoolTournament, useWildcardQnt: boolean) => {
    setBusyId(`${trn.id}-${useWildcardQnt ? 'wc' : 'std'}`);
    try {
      const res = await campusService.joinTournament({
        tournamentId: trn.id,
        className: joinClassInput.trim() || 'Istituto',
        useWildcardQnt,
      });
      if (useWildcardQnt && typeof res.newBalance === 'number' && onRewardTokens) {
        await onRewardTokens(-trn.wildcardCostQnt, `Pass Wild-Card: ${trn.title}`, {
          newBalance: res.newBalance,
          transaction: res.transaction,
        });
      }
      await loadCampusState();
      toast({
        title: useWildcardQnt ? 'Wild-Card $QNT attivata!' : 'Iscrizione confermata',
        description: useWildcardQnt
          ? `Sei iscritto come testa di serie a "${trn.title}".`
          : `Consegna € ${trn.entryFeeEur.toFixed(2)} al Tesoriere d’Istituto per completare la quota.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      toast({
        title: 'Iscrizione non riuscita',
        description: err instanceof Error ? err.message : 'Errore imprevisto',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTutoring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tutorConductChecked) {
      toast({
        title: 'Codice di Condotta obbligatorio',
        description: 'Accetta il Codice di Condotta Scolastico prima di candidarti come tutor.',
        variant: 'warning',
      });
      return;
    }
    setBusyId('create-tutor');
    try {
      await campusService.createPeerTutoringSession({
        tutorLevel: user.level,
        subject: tutorSubject,
        availabilitySlot: tutorSlot,
        mode: tutorMode,
        meetUrl: tutorMode === 'google_meet' ? tutorMeetUrl : undefined,
      });
      await loadCampusState();
      setShowTutorForm(false);
      setTutorConductChecked(false);
      setTutorMeetUrl('');
      toast({ title: 'Disponibilità SOS Verifica pubblicata', variant: 'success' });
    } catch (err: unknown) {
      toast({
        title: 'Errore pubblicazione',
        description: err instanceof Error ? err.message : 'Riprova tra poco',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmBooking = async () => {
    if (!bookingSession || !bookingConductChecked) return;
    setBusyId(`book-${bookingSession.id}`);
    try {
      await campusService.bookPeerTutoringSession(bookingSession.id);
      await loadCampusState();
      toast({
        title: 'Sessione SOS prenotata',
        description: `${bookingSession.subject} con ${bookingSession.tutorName} (${bookingSession.availabilitySlot}).`,
        variant: 'success',
      });
      setBookingSession(null);
      setBookingConductChecked(false);
    } catch (err: unknown) {
      toast({
        title: 'Prenotazione non riuscita',
        description: err instanceof Error ? err.message : 'Riprova',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitAbuseReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setBusyId('report-submit');
    try {
      await campusService.submitAbuseReport({
        reportedUid: reportTarget.reportedUid,
        context: reportTarget.context,
        targetId: reportTarget.targetId,
        reason: reportReason,
      });
      await loadCampusState();
      toast({
        title: 'Segnalazione inviata al Comitato',
        description: 'Il caso è stato registrato in forma riservata per la moderazione d’istituto.',
        variant: 'info',
      });
      setReportTarget(null);
      setReportReason('');
    } catch (err: unknown) {
      toast({
        title: 'Invio segnalazione fallito',
        description: err instanceof Error ? err.message : 'Errore imprevisto',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRedeemDrop = async (partner: DropPartner) => {
    setBusyId(`drop-${partner.id}`);
    try {
      const res = await campusService.redeemDropVoucher(partner.id);
      if (onRewardTokens) {
        await onRewardTokens(-partner.requiredQnt, `Quantaly Drop: ${partner.businessName}`, {
          newBalance: res.newBalance,
          transaction: res.transaction,
        });
      }
      await loadCampusState();
      toast({
        title: 'Attestato Quantaly Drop emesso!',
        description: `Codice ${res.voucher.voucherCode} valido 24h presso ${partner.businessName}.`,
        variant: 'success',
      });
    } catch (err: unknown) {
      toast({
        title: 'Riscatto non riuscito',
        description: err instanceof Error ? err.message : 'Verifica il saldo $QNT',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const formatCountdown = (expiresAt: string) => {
    const diff = new Date(expiresAt).getTime() - nowMs;
    if (diff <= 0) return 'Scaduto';
    const hrs = Math.floor(diff / 3_600_000);
    const mins = Math.floor((diff % 3_600_000) / 60_000);
    return `${hrs}h ${mins}m residui`;
  };

  if (accessStatus?.isBannedFromCampus) {
    const ban = accessStatus.banInfo;
    return (
      <div className="q-card-elevated rounded-2xl p-6 sm:p-8 border border-rose-500/40 max-w-2xl mx-auto space-y-5">
        <div className="flex items-start gap-4">
          <span className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-300 flex items-center justify-center flex-shrink-0">
            <ShieldOff className="w-6 h-6" />
          </span>
          <div className="space-y-1.5">
            <span className="inline-block px-2.5 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/35 text-[10px] font-bold uppercase tracking-[0.12em] text-rose-300">
              Accesso Revocato · {miurCode}
            </span>
            <h2 className="font-display text-2xl font-bold text-[#F5F5F7]">
              Area Polo Studentesco non accessibile
            </h2>
            <p className="text-sm text-[#C7C7CC]">
              Il tuo accesso ai tornei pomeridiani, SOS Verifica e Quantaly Drop è stato sospeso dal Comitato di Regia del tuo istituto.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#0D0E12] border border-[#1E2026] space-y-2 text-xs">
          <p className="text-[#9A9DA6] uppercase tracking-wider text-[10px] font-semibold">
            Motivazione del provvedimento
          </p>
          <p className="text-sm text-[#F5F5F7] font-medium">
            {ban?.reason || 'Mancato rispetto del regolamento del Polo Studentesco.'}
          </p>
          {ban && (
            <p className="text-[11px] text-[#6B6E77] font-mono pt-1">
              Registrato da {ban.bannedByName} ·{' '}
              {new Date(ban.bannedAt).toLocaleString('it-IT', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[#9A9DA6]">
            Rivolgiti al Coordinatore del Comitato o alla Vicepresidenza per chiarimenti o per richiedere la riabilitazione.
          </p>
          <button
            type="button"
            disabled={syncingState}
            onClick={() => void loadCampusState()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingState ? 'animate-spin' : ''}`} />
            <span>Ricontrolla stato accesso</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden q-card-elevated rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <AuroraBackdrop variant="header" />
        <div className="relative z-10 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
              Polo Studentesco Pomeridiano
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#141518] border border-[#262930] font-mono text-[10px] text-[#C7C7CC]">
              MIUR {miurCode}
            </span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
            Regia Tornei, SOS Verifica &amp; Quantaly Drop
          </h2>
          <p className="text-sm text-[#C7C7CC]">
            {campusConfig?.scheduleInfo ||
              `${user.schoolName} · Pomeriggi scolastici 14:15–16:30 · Spazio ricreativo, tutoraggio e cassa trasparente`}
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowPlayerBadge(true)}
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center gap-2 transition-colors"
          >
            <QrCode className="w-4 h-4" />
            <span>Mostra Pass Giocatore</span>
          </button>
          <button
            type="button"
            onClick={() => void loadCampusState()}
            disabled={syncingState}
            className="min-h-[42px] px-3.5 py-2.5 rounded-xl bg-[#07080B] hover:bg-[#141518] border border-[#222429] text-xs font-semibold text-[#C7C7CC] hover:text-white flex items-center gap-1.5 transition-colors disabled:opacity-50"
            title="Aggiorna dati Polo Studentesco"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FF6B2B] ${syncingState ? 'animate-spin' : ''}`} />
            <span>Aggiorna</span>
          </button>
          <span
            className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
              waiverApproved
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>
              {waiverApproved ? 'Liberatoria Approvata' : 'Liberatoria in Attesa'}
            </span>
          </span>
        </div>
      </div>

      {/* Live Unboxed KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#1E2026] divide-y lg:divide-y-0 sm:divide-x divide-[#1E2026]">
        <div className="py-4 sm:px-5 first:sm:pl-1">
          <p className="text-xs text-[#9A9DA6]">Saldo Cassa Istituto</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-emerald-400 tabular-nums mt-1">
            € {treasuryStats.balance.toFixed(2)}
          </p>
        </div>
        <div className="py-4 px-3 sm:px-5">
          <p className="text-xs text-[#9A9DA6]">Tornei Attivi</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7] tabular-nums mt-1">
            {activeTournamentsCount}
          </p>
        </div>
        <div className="py-4 sm:px-5">
          <p className="text-xs text-[#9A9DA6]">Tutor SOS Disponibili</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-sky-400 tabular-nums mt-1">
            {openTutorsCount}
          </p>
        </div>
        <div className="py-4 px-3 sm:px-5">
          <p className="text-xs text-[#9A9DA6]">Ruolo Polo</p>
          <p className="font-display text-xl sm:text-2xl font-bold text-[#FF6B2B] mt-1">
            {isCommitteeMember ? 'Comitato Regia' : 'Studente'}
          </p>
        </div>
      </div>

      {/* Main 5-Tab Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'tournaments' as const, label: 'Tornei & Tabelloni', icon: Swords },
          { id: 'tutoring' as const, label: 'SOS Verifica', icon: BookOpen },
          { id: 'drop' as const, label: 'Quantaly Drop', icon: Ticket },
          { id: 'treasury' as const, label: 'Registro Cassa €', icon: Euro },
          ...(isCommitteeMember
            ? [
                {
                  id: 'committee' as const,
                  label: passSession ? 'Dashboard Collaboratori (Attiva)' : 'Dashboard Collaboratori',
                  icon: passSession ? Shield : Lock,
                },
              ]
            : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 border whitespace-nowrap transition-colors ${
                active
                  ? 'bg-white text-[#050506] border-white'
                  : 'bg-[#07080B] text-[#C7C7CC] border-[#1E2026] hover:text-white hover:border-[#FF6B2B]/40'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#050506]' : 'text-[#FF6B2B]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: TORNEI & TABELLONI LIVE + CLASSIFICA SPORTIVA                  */}
      {/* ===================================================================== */}
      {activeTab === 'tournaments' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
            {/* Tournament Cards */}
            <div className="xl:col-span-2 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-[#F5F5F7]">
                  Tornei Pomeridiani dell’Istituto
                </h3>
                <div className="flex items-center gap-2 text-xs text-[#9A9DA6]">
                  <span>La tua classe:</span>
                  <input
                    type="text"
                    value={joinClassInput}
                    onChange={(e) => setJoinClassInput(e.target.value)}
                    maxLength={24}
                    aria-label="Classe per iscrizione torneo"
                    className="w-24 bg-[#0D0E12] border border-[#222429] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
              </div>

              {tournaments.length === 0 ? (
                <div className="q-card-elevated rounded-2xl p-6 text-center space-y-2">
                  <Swords className="w-6 h-6 text-[#FF6B2B] mx-auto" />
                  <p className="text-sm font-semibold text-[#F5F5F7]">
                    Nessun torneo ancora pubblicato per {miurCode}
                  </p>
                  <p className="text-xs text-[#9A9DA6]">
                    {isCommitteeMember
                      ? 'Apri la Console Regia per creare il primo torneo di Tennistavolo, Freccette Soft-Tip o Biliardo.'
                      : 'Appena il Comitato aprirà le iscrizioni pomeridiane, potrai iscriverti qui con un clic.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {tournaments.map((trn) => {
                    const meta = DISCIPLINE_META[trn.discipline] || DISCIPLINE_META.tennistavolo;
                    const myEntry = trn.participants.find((p) => p.uid === user.uid);
                    const pct = Math.min(100, Math.round((trn.participants.length / trn.maxPlayers) * 100));
                    const isSelected = selectedTournament?.id === trn.id;

                    return (
                      <div
                        key={trn.id}
                        className={`q-card-elevated rounded-2xl p-5 flex flex-col justify-between gap-4 border transition-colors ${
                          isSelected ? 'border-[#FF6B2B]/55' : 'border-[#1E2026]'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${meta.color}`}
                            >
                              {meta.label}
                            </span>
                            <span
                              className={`text-[11px] font-mono ${
                                trn.status === 'revoked' ? 'text-rose-300 font-bold' : 'text-[#9A9DA6]'
                              }`}
                            >
                              {trn.status === 'revoked'
                                ? 'Revocato'
                                : trn.status === 'open'
                                  ? 'Iscrizioni aperte'
                                  : trn.status === 'ongoing'
                                    ? 'In corso'
                                    : 'Concluso'}
                            </span>
                          </div>

                          <div>
                            <h4 className="font-display text-base font-bold text-[#F5F5F7]">
                              {trn.title}
                            </h4>
                            <p className="text-xs text-[#9A9DA6] mt-1 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#FF6B2B]" />
                              <span>
                                {trn.eventDate} · {trn.location}
                              </span>
                            </p>
                          </div>

                          {trn.status === 'revoked' ? (
                            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 space-y-1">
                              <p className="font-semibold text-rose-300">Torneo revocato dal Comitato</p>
                              <p>{trn.revokedReason || 'Le iscrizioni e il tabellone sono sospesi.'}</p>
                            </div>
                          ) : (
                            /* Capacity bar */
                            <div className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="text-[#9A9DA6]">Posti occupati</span>
                                <span className="font-mono text-[#F5F5F7]">
                                  {trn.participants.length}/{trn.maxPlayers}
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-[#141518] overflow-hidden">
                                <div
                                  className="h-full bg-[#FF6B2B] rounded-full transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 pt-2 border-t border-[#1E2026]">
                          {trn.status === 'revoked' ? (
                            <p className="text-[11px] text-[#9A9DA6]">
                              Eventuali Wild-Card $QNT sono state rimborsate automaticamente.
                            </p>
                          ) : myEntry ? (
                            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center justify-between gap-2">
                              <span className="font-semibold flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Iscritto ({myEntry.className})
                              </span>
                              <span className="font-mono text-[11px]">
                                {myEntry.paymentStatus === 'wildcard_qnt'
                                  ? 'Wild-Card $QNT'
                                  : myEntry.feePaid
                                    ? 'Quota € OK'
                                    : '€ 5 al Tesoriere'}
                              </span>
                            </div>
                          ) : trn.status === 'open' && trn.participants.length < trn.maxPlayers ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => void handleJoinTournament(trn, false)}
                                className="min-h-[38px] px-3 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors disabled:opacity-50"
                              >
                                Standard (€ {trn.entryFeeEur.toFixed(0)})
                              </button>
                              <button
                                type="button"
                                disabled={busyId !== null || user.qntTokens < trn.wildcardCostQnt}
                                onClick={() => void handleJoinTournament(trn, true)}
                                className="min-h-[38px] px-3 py-2 rounded-xl bg-[#FF6B2B]/15 hover:bg-[#FF6B2B]/25 border border-[#FF6B2B]/40 text-[#FF6B2B] text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
                                title="Iscrizione prioritaria come testa di serie usando Crediti $QNT"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Wild-Card {trn.wildcardCostQnt} $QNT</span>
                              </button>
                            </div>
                          ) : null}

                          {trn.status !== 'revoked' && (
                            <button
                              type="button"
                              onClick={() => setSelectedTournamentId(trn.id)}
                              className="w-full py-1.5 text-xs font-semibold text-[#C7C7CC] hover:text-white transition-colors"
                            >
                              {isSelected ? 'Tabellone selezionato sotto ↓' : 'Visualizza Tabellone Live'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* School Sports Ranking */}
            <aside className="q-card-elevated rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-4 h-4 text-[#FF6B2B]" />
                <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                  Classifica Sportiva d’Istituto
                </h3>
              </div>
              {schoolSportRanking.length === 0 ? (
                <p className="text-xs text-[#9A9DA6]">
                  La classifica si aggiorna automaticamente ad ogni match vinto nei tabelloni ufficiali.
                </p>
              ) : (
                <div className="divide-y divide-[#1E2026]">
                  {schoolSportRanking.map((row, idx) => (
                    <div key={row.uid} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg font-mono font-bold flex items-center justify-center flex-shrink-0 ${
                            idx === 0
                              ? 'bg-[#FF6B2B]/20 text-[#FF6B2B]'
                              : 'bg-[#141518] text-[#9A9DA6]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F5F5F7] truncate">{row.name}</p>
                          <p className="text-[10px] font-mono text-[#6B6E77]">{row.userCode}</p>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="font-mono font-bold text-[#FF6B2B]">{row.points} pt</p>
                        <p className="text-[10px] text-[#6B6E77]">{row.wins} vittorie</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          </div>

          {/* Interactive Live Bracket Viewer */}
          {selectedTournament && (
            <section className="q-card-elevated rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF6B2B]">
                    Tabellone Eliminazione Diretta Live
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#F5F5F7]">
                    {selectedTournament.title}
                  </h3>
                </div>
                <span className="text-xs text-[#9A9DA6] font-mono">
                  {selectedTournament.participants.length} / {selectedTournament.maxPlayers} giocatori
                </span>
              </div>
              <TournamentBracketTree
                tournament={selectedTournament}
                isCommittee={isCommitteeMember}
                onAdvanceMatch={
                  isCommitteeMember
                    ? async (tid, mid, sA, sB, wUid) => {
                        try {
                          await campusService.advanceMatch({
                            tournamentId: tid,
                            matchId: mid,
                            scoreA: sA,
                            scoreB: sB,
                            winnerUid: wUid,
                          });
                          await loadCampusState();
                          toast({ title: 'Vincitore avanzato nel tabellone', variant: 'success' });
                        } catch (err: unknown) {
                          toast({
                            title: 'Errore avanzamento',
                            description: err instanceof Error ? err.message : 'Riprova',
                            variant: 'error',
                          });
                        }
                      }
                    : undefined
                }
              />
            </section>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SOS VERIFICA (TUTORAGGIO TRA PARI)                             */}
      {/* ===================================================================== */}
      {activeTab === 'tutoring' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {availableSubjects.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSubjectFilter(subj)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
                    subjectFilter === subj
                      ? 'bg-white text-[#050506] border-white'
                      : 'bg-[#07080B] text-[#C7C7CC] border-[#1E2026] hover:text-white'
                  }`}
                >
                  {subj}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowTutorForm((v) => !v)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{showTutorForm ? 'Chiudi Modulo' : 'Candidati come Tutor'}</span>
            </button>
          </div>

          {showTutorForm && (
            <form onSubmit={handleCreateTutoring} className="q-card-elevated rounded-2xl p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                Offri una sessione SOS Verifica ai compagni del tuo istituto
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Materia (es. Fisica, Analisi, Inglese)"
                  value={tutorSubject}
                  onChange={(e) => setTutorSubject(e.target.value)}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
                <input
                  type="text"
                  required
                  placeholder="Fascia oraria (es. Mer 14:30–16:00)"
                  value={tutorSlot}
                  onChange={(e) => setTutorSlot(e.target.value)}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
                <select
                  value={tutorMode}
                  onChange={(e) => setTutorMode(e.target.value as 'in_person_hub' | 'google_meet')}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  <option value="in_person_hub">In presenza · Aula Studio (14:15–16:30)</option>
                  <option value="google_meet">Online · Stanza Google Meet d’Istituto</option>
                </select>
              </div>

              {tutorMode === 'google_meet' && (
                <input
                  type="url"
                  placeholder="https://meet.google.com/xxx-yyyy-zzz (opzionale)"
                  value={tutorMeetUrl}
                  onChange={(e) => setTutorMeetUrl(e.target.value)}
                  className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
              )}

              <label className="flex items-start gap-2.5 text-xs text-[#C7C7CC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={tutorConductChecked}
                  onChange={(e) => setTutorConductChecked(e.target.checked)}
                  className="mt-0.5 accent-[#FF6B2B]"
                />
                <span>
                  Accetto il <strong>Codice di Condotta Scolastico</strong>: il tutoraggio è gratuito,
                  rispettoso, limitato ai compagni dell’istituto ({miurCode}) e soggetto a segnalazione immediata in caso di comportamento inappropriato.
                </span>
              </label>

              <button
                type="submit"
                disabled={busyId === 'create-tutor'}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold disabled:opacity-50"
              >
                Pubblica Disponibilità Tutor
              </button>
            </form>
          )}

          {filteredTutoring.length === 0 ? (
            <div className="q-card-elevated rounded-2xl p-6 text-center space-y-2">
              <BookOpen className="w-6 h-6 text-sky-400 mx-auto" />
              <p className="text-sm font-semibold text-[#F5F5F7]">
                Nessun tutor SOS attivo per questa materia
              </p>
              <p className="text-xs text-[#9A9DA6]">
                Candidati per aiutare un compagno prima della prossima verifica in aula pomeridiana o su Google Meet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTutoring.map((session) => {
                const accent = getSubjectAccent(session.subject);
                const SubjectIcon = accent.Icon;
                const isMine = session.tutorUid === user.uid;
                const isBookedByMe = session.bookedByUid === user.uid;

                return (
                  <div
                    key={session.id}
                    className="q-card-elevated rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 ${accent.iconBgClass}`}
                          >
                            <SubjectIcon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#F5F5F7] truncate">
                              {session.subject}
                            </p>
                            <p className="text-xs text-[#9A9DA6] truncate">
                              {session.tutorName} · Liv. {session.tutorLevel || 1}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            session.status === 'open'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : session.status === 'booked'
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-[#141518] text-[#9A9DA6]'
                          }`}
                        >
                          {session.status === 'open'
                            ? 'Libera'
                            : session.status === 'booked'
                              ? 'Prenotata'
                              : 'Completata'}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs text-[#C7C7CC]">
                        <p className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#FF6B2B]" />
                          <span>{session.availabilitySlot}</span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          {session.mode === 'google_meet' ? (
                            <Video className="w-3.5 h-3.5 text-sky-400" />
                          ) : (
                            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                          <span>
                            {session.mode === 'google_meet'
                              ? 'Stanza Google Meet d’Istituto'
                              : 'Aula Studio Pomeridiana (14:15–16:30)'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#1E2026] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {session.status === 'open' && !isMine && (
                          <button
                            type="button"
                            onClick={() => {
                              setBookingSession(session);
                              setBookingConductChecked(false);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold"
                          >
                            Prenota Slot
                          </button>
                        )}
                        {(isMine || isBookedByMe) &&
                          session.mode === 'google_meet' &&
                          session.meetUrl &&
                          /^https:\/\/meet\.google\.com\//.test(session.meetUrl) && (
                            <a
                              href={session.meetUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-300 text-xs font-semibold flex items-center gap-1"
                            >
                              <span>Apri Meet</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        {isMine && session.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await campusService.completePeerTutoringSession(session.id);
                                await loadCampusState();
                                toast({ title: 'Sessione chiusa', variant: 'info' });
                              } catch (err: unknown) {
                                toast({
                                  title: 'Errore chiusura',
                                  description: err instanceof Error ? err.message : 'Riprova',
                                  variant: 'error',
                                });
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-[#141518] border border-[#262930] text-[#C7C7CC] hover:text-white text-xs font-semibold"
                          >
                            Chiudi
                          </button>
                        )}
                      </div>

                      {!isMine && (
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              reportedUid: session.tutorUid,
                              reportedName: session.tutorName,
                              context: 'peer_tutoring',
                              targetId: session.id,
                            })
                          }
                          className="p-1.5 rounded-lg text-[#6B6E77] hover:text-rose-400 transition-colors"
                          title="Segnala abuso / Blocca"
                          aria-label="Segnala abuso"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: QUANTALY DROP (CONVENZIONI & ATTESTATI ANTI-FRODE 500 QNT)     */}
      {/* ===================================================================== */}
      {activeTab === 'drop' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activePartners.length === 0 ? (
              <div className="md:col-span-2 lg:col-span-3 q-card-elevated rounded-2xl p-6 text-center space-y-2">
                <Ticket className="w-6 h-6 text-[#FF6B2B] mx-auto" />
                <p className="text-sm font-semibold text-[#F5F5F7]">
                  Nessun locale convenzionato attivo per {miurCode}
                </p>
                <p className="text-xs text-[#9A9DA6]">
                  Il Comitato può aggiungere panifici, bar e copisterie di zona dalla Console Regia.
                </p>
              </div>
            ) : (
              activePartners.map((partner) => {
                const canAfford = user.qntTokens >= partner.requiredQnt;
                return (
                  <div
                    key={partner.id}
                    className="q-card-elevated rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FF6B2B]">
                          {partner.category.replace('_', ' ')}
                        </span>
                        <span className="font-mono text-xs font-bold text-emerald-400">
                          -€ {partner.discountEur.toFixed(2)}
                        </span>
                      </div>
                      <h4 className="font-display text-base font-bold text-[#F5F5F7]">
                        {partner.businessName}
                      </h4>
                      <p className="text-sm text-[#C7C7CC]">{partner.offerTitle}</p>
                      <p className="text-xs text-[#9A9DA6] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#6B6E77]" />
                        <span>{partner.address}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!canAfford || busyId === `drop-${partner.id}`}
                      onClick={() => void handleRedeemDrop(partner)}
                      className="min-h-[42px] w-full px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors disabled:opacity-45"
                    >
                      {busyId === `drop-${partner.id}`
                        ? 'Emissione attestato...'
                        : canAfford
                          ? `Genera Attestato ${partner.requiredQnt} $QNT (-€ ${partner.discountEur.toFixed(2)})`
                          : `Servono ${partner.requiredQnt} $QNT (hai ${user.qntTokens})`}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Active & Past Verifiable Vouchers */}
          <section className="space-y-3">
            <h3 className="font-display text-base font-bold text-[#F5F5F7]">
              I tuoi Attestati Digitali Verificabili ({myVouchers.length})
            </h3>
            {myVouchers.length === 0 ? (
              <p className="text-xs text-[#9A9DA6]">
                Quando riscatti 500 $QNT, il tuo attestato anti-frode con codice univoco e scadenza 24h appare qui pronto da mostrare al bancone.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myVouchers.map((v) => {
                  const expired = new Date(v.expiresAt).getTime() <= nowMs || v.status === 'expired';
                  const effectiveStatus =
                    v.status === 'redeemed' ? 'redeemed' : expired ? 'expired' : 'active';
                  return (
                    <div
                      key={v.id}
                      className={`q-card-elevated rounded-2xl p-5 border space-y-3 ${
                        effectiveStatus === 'active'
                          ? 'border-[#FF6B2B]/50'
                          : 'border-[#1E2026] opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#F5F5F7]">{v.partnerName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase ${
                            effectiveStatus === 'active'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : effectiveStatus === 'redeemed'
                                ? 'bg-sky-500/15 text-sky-300'
                                : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {effectiveStatus === 'active'
                            ? formatCountdown(v.expiresAt)
                            : effectiveStatus === 'redeemed'
                              ? 'Utilizzato'
                              : 'Scaduto'}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#0D0E12] border border-[#222429] flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[10px] uppercase tracking-widest text-[#6B6E77]">
                            Codice Anti-Frode
                          </p>
                          <p className="font-mono text-xl font-bold text-[#FF6B2B] tracking-wider">
                            {v.voucherCode}
                          </p>
                        </div>
                        <div className="text-right text-[11px] text-[#9A9DA6]">
                          <p className="font-semibold text-[#F5F5F7]">{v.displayName}</p>
                          <p className="font-mono">{v.userCode}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B6E77] font-mono">
                        <span>Emesso: {new Date(v.issuedAt).toLocaleString('it-IT')}</span>
                        {v.signatureHash && <span>Sig: {v.signatureHash.slice(0, 12)}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: REGISTRO DI CASSA PUBBLICO TRASPARENTE (SOLA LETTURA)          */}
      {/* ===================================================================== */}
      {activeTab === 'treasury' && (
        <div className="space-y-6">
          {/* Inventory Acquisition Milestones */}
          <section className="q-card-elevated rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF6B2B]">
                  Obiettivi Inventario Spazio Ricreativo
                </p>
                <h3 className="font-display text-lg font-bold text-[#F5F5F7]">
                  Avanzamento Attrezzature d’Istituto
                </h3>
              </div>
              <div className="text-right text-xs">
                <p className="text-[#9A9DA6]">
                  Entrate totali:{' '}
                  <strong className="text-emerald-400 font-mono">
                    +€ {treasuryStats.income.toFixed(2)}
                  </strong>
                </p>
                <p className="text-[#9A9DA6]">
                  Uscite documentate:{' '}
                  <strong className="text-rose-400 font-mono">
                    -€ {treasuryStats.expense.toFixed(2)}
                  </strong>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {INVENTORY_MILESTONES.map((ms) => {
                const progress = Math.min(
                  100,
                  Math.max(0, Math.round((treasuryStats.income / ms.targetEur) * 100))
                );
                return (
                  <div
                    key={ms.id}
                    className="p-4 rounded-xl bg-[#0D0E12] border border-[#1E2026] space-y-2"
                  >
                    <p className="text-xs font-semibold text-[#F5F5F7]">{ms.label}</p>
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[#FF6B2B] font-bold">{progress}%</span>
                      <span className="text-[#9A9DA6]">Obiettivo € {ms.targetEur}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#141518] overflow-hidden">
                      <div
                        className="h-full bg-[#FF6B2B] rounded-full transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Ledger Table */}
          <section className="q-card-elevated rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1E2026] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                Movimenti Verificabili di Cassa ({ledger.length})
              </h3>
              <span className="text-xs text-[#9A9DA6]">Sola lettura · Scrittura Server-Only</span>
            </div>
            {ledger.length === 0 ? (
              <p className="p-5 text-xs text-[#9A9DA6]">
                Nessun movimento registrato ancora per {miurCode}. Le quote tornei confermate e gli scontrini attrezzature appariranno qui automaticamente.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0D0E12] text-[#9A9DA6] border-b border-[#1E2026]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Data</th>
                      <th className="px-4 py-3 font-medium">Descrizione</th>
                      <th className="px-4 py-3 font-medium">Categoria</th>
                      <th className="px-4 py-3 font-medium">Giustificativo</th>
                      <th className="px-4 py-3 font-medium">Tesoriere</th>
                      <th className="px-4 py-3 font-medium text-right">Importo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2026]">
                    {ledger.map((entry) => (
                      <tr key={entry.id} className="hover:bg-[#141518]/40">
                        <td className="px-4 py-3 font-mono text-[#9A9DA6] whitespace-nowrap">
                          {new Date(entry.createdAt).toLocaleDateString('it-IT')}
                        </td>
                        <td className="px-4 py-3 text-[#F5F5F7] font-medium">
                          {entry.description}
                        </td>
                        <td className="px-4 py-3 text-[#C7C7CC]">
                          {entry.category.replace(/_/g, ' ')}
                        </td>
                        <td className="px-4 py-3 font-mono text-[#9A9DA6]">{entry.receiptRef}</td>
                        <td className="px-4 py-3 text-[#9A9DA6]">{entry.recordedByName}</td>
                        <td
                          className={`px-4 py-3 font-mono font-bold text-right whitespace-nowrap ${
                            entry.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {entry.type === 'income' ? '+' : '-'}€ {entry.amountEur.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: CONSOLE REGIA COMITATO                                         */}
      {/* ===================================================================== */}
      {activeTab === 'committee' && isCommitteeMember && (
        <CampusCommitteeConsole
          schoolName={accessStatus?.schoolName || user.schoolName}
          miurCode={miurCode}
          committeeRole={accessStatus?.committeeRole || 'coordinator'}
          campusConfig={campusConfig}
          tournaments={tournaments}
          equipmentLogs={equipmentLogs}
          partners={partners}
          abuseReports={abuseReports}
          sentNotices={sentNotices}
          schoolRoster={schoolRoster}
          passSession={passSession}
          onPassChanged={setPassSession}
          onRefresh={loadCampusState}
        />
      )}

      {/* ===================================================================== */}
      {/* MODAL: PASS GIOCATORE & STATO LIBERATORIA                             */}
      {/* ===================================================================== */}
      {showPlayerBadge && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="q-card-elevated rounded-2xl p-6 w-full max-w-sm border border-[#262930] space-y-5 relative">
            <button
              type="button"
              onClick={() => setShowPlayerBadge(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#9A9DA6] hover:text-white hover:bg-[#141518]"
              aria-label="Chiudi pass giocatore"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF6B2B]">
                Pass Check-In Logistica
              </p>
              <h3 className="font-display text-xl font-bold text-[#F5F5F7]">{user.displayName}</h3>
              <p className="text-xs text-[#9A9DA6]">
                {user.schoolName} · Classe {joinClassInput || 'Istituto'}
              </p>
            </div>

            <div className="flex flex-col items-center gap-3 py-3 rounded-xl bg-[#0D0E12] border border-[#1E2026]">
              <DeterministicBadgeQr code={user.userCode} />
              <span className="font-mono text-lg font-bold text-[#FF6B2B] tracking-widest">
                {user.userCode}
              </span>
            </div>

            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                waiverApproved
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
              }`}
            >
              <Shield className="w-4 h-4 flex-shrink-0" />
              <span>
                {waiverApproved
                  ? 'Liberatoria Assicurativa Pomeridiana approvata dalla Vicepresidenza.'
                  : 'Liberatoria Assicurativa non ancora registrata: consegnala in Vicepresidenza.'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: PRENOTAZIONE SOS VERIFICA + CODICE DI CONDOTTA                 */}
      {/* ===================================================================== */}
      {bookingSession && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="q-card-elevated rounded-2xl p-6 w-full max-w-md border border-[#262930] space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F5F5F7]">
                  Prenota SOS Verifica · {bookingSession.subject}
                </h3>
                <p className="text-xs text-[#9A9DA6]">
                  Tutor: {bookingSession.tutorName} · {bookingSession.availabilitySlot}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingSession(null)}
                className="p-1.5 text-[#9A9DA6] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#0D0E12] border border-[#1E2026] text-xs text-[#C7C7CC] cursor-pointer">
              <input
                type="checkbox"
                checked={bookingConductChecked}
                onChange={(e) => setBookingConductChecked(e.target.checked)}
                className="mt-0.5 accent-[#FF6B2B]"
              />
              <span>
                Confermo di rispettare il <strong>Codice di Condotta Scolastico</strong>, la puntualità nello slot prenotato e il divieto di molestie o condivisione non autorizzata di link Meet fuori dall’istituto.
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBookingSession(null)}
                className="px-4 py-2 rounded-xl bg-[#141518] border border-[#262930] text-xs font-semibold text-[#C7C7CC]"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={!bookingConductChecked || busyId !== null}
                onClick={() => void handleConfirmBooking()}
                className="px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold disabled:opacity-45"
              >
                Conferma Prenotazione
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: SEGNALA ABUSO / BLOCCA                                         */}
      {/* ===================================================================== */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitAbuseReport}
            className="q-card-elevated rounded-2xl p-6 w-full max-w-md border border-rose-500/35 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-400">
                <AlertTriangle className="w-4 h-4" />
                <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                  Segnala abuso · {reportTarget.reportedName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="p-1.5 text-[#9A9DA6] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#9A9DA6]">
              La segnalazione viene inviata in modo riservato al Comitato di Regia e ai referenti del tuo istituto ({miurCode}).
            </p>
            <textarea
              required
              minLength={5}
              maxLength={600}
              rows={3}
              placeholder="Descrivi cosa è accaduto..."
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl p-3 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-rose-400"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 rounded-xl bg-[#141518] border border-[#262930] text-xs font-semibold text-[#C7C7CC]"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={busyId === 'report-submit'}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                Invia Segnalazione
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
