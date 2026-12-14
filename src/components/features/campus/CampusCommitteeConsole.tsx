'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Shuffle,
  Euro,
  ShieldCheck,
  Package,
  Store,
  TicketCheck,
  Users,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Send,
  BellRing,
  Lock,
  FileWarning,
  ChevronDown,
  ChevronUp,
  Clock,
  Sparkles,
  RotateCcw,
  Ban,
  ShieldOff,
  UserCheck,
} from 'lucide-react';
import { campusService } from '@/services/campusService';
import { useToast } from '@/context/ToastContext';
import TournamentBracketTree from '@/components/features/campus/TournamentBracketTree';
import MouseEntropyPassGate from '@/components/features/campus/MouseEntropyPassGate';
import type {
  AbuseReport,
  CampusCommitteeRole,
  CampusDiscipline,
  CampusNoticeCategory,
  CampusNoticePriority,
  CampusPassSessionInfo,
  DropPartner,
  DropPartnerCategory,
  DropVoucher,
  EquipmentLogEntry,
  SchoolCampusConfig,
  SchoolStudentNotice,
  SchoolStudentSummary,
  SchoolTournament,
  TreasuryEntryCategory,
} from '@/types';

interface CampusCommitteeConsoleProps {
  schoolName: string;
  miurCode: string;
  committeeRole: CampusCommitteeRole | null;
  campusConfig: SchoolCampusConfig | null;
  tournaments: SchoolTournament[];
  equipmentLogs: EquipmentLogEntry[];
  partners: DropPartner[];
  abuseReports: AbuseReport[];
  sentNotices: SchoolStudentNotice[];
  schoolRoster: SchoolStudentSummary[];
  passSession: CampusPassSessionInfo | null;
  onPassChanged: (session: CampusPassSessionInfo | null) => void;
  onRefresh: () => Promise<void>;
}

type ConsoleTab = 'overview' | 'tournaments' | 'operations' | 'team';

const ROLE_LABELS: Record<CampusCommitteeRole, string> = {
  coordinator: 'Coordinatore',
  treasurer: 'Tesoriere',
  referee: 'Arbitro',
  logistics: 'Logistica',
};

interface NoticePreset {
  id: string;
  label: string;
  category: CampusNoticeCategory;
  priority: CampusNoticePriority;
  title: string;
  message: string;
}

const NOTICE_PRESETS: NoticePreset[] = [
  {
    id: 'waiver_missing',
    label: 'Modulo firmato mancante',
    category: 'waiver_missing',
    priority: 'urgent',
    title: 'Mancata consegna modulo firmato',
    message:
      'La tua liberatoria assicurativa pomeridiana non risulta ancora consegnata in Vicepresidenza. Portala firmata prima del prossimo turno per poter giocare.',
  },
  {
    id: 'fee_reminder',
    label: 'Quota € 5 da saldare',
    category: 'committee_message',
    priority: 'action_required',
    title: 'Quota torneo € 5,00 in attesa',
    message:
      'Ricorda di consegnare la quota di iscrizione al Tesoriere al banco Logistica (14:15–14:45) per confermare definitivamente il tuo posto nel tabellone.',
  },
  {
    id: 'fee_ok',
    label: 'Quota accettata',
    category: 'fee_accepted',
    priority: 'info',
    title: 'Quota torneo accettata',
    message:
      'La tua quota è stata registrata con successo dal Tesoriere. Sei confermato per la prossima giornata del Polo Studentesco!',
  },
  {
    id: 'match_call',
    label: 'Convocazione match',
    category: 'committee_message',
    priority: 'action_required',
    title: 'Convocazione al tavolo di gara',
    message:
      'Presentati al banco Arbitri 10 minuti prima dell’inizio del match con il tuo Pass Giocatore Quantaly pronto.',
  },
];

export default function CampusCommitteeConsole({
  schoolName,
  miurCode,
  committeeRole,
  campusConfig,
  tournaments,
  equipmentLogs,
  partners,
  abuseReports,
  sentNotices,
  schoolRoster,
  passSession,
  onPassChanged,
  onRefresh,
}: CampusCommitteeConsoleProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<ConsoleTab>('overview');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Direct Student Notice Composer (Tab 1)
  const [noticeRecipient, setNoticeRecipient] = useState('');
  const [noticeCategory, setNoticeCategory] = useState<CampusNoticeCategory>('waiver_missing');
  const [noticePriority, setNoticePriority] = useState<CampusNoticePriority>('action_required');
  const [noticeTitle, setNoticeTitle] = useState(NOTICE_PRESETS[0].title);
  const [noticeMessage, setNoticeMessage] = useState(NOTICE_PRESETS[0].message);

  // Create Tournament drawer (Tab 2)
  const [showNewTournament, setShowNewTournament] = useState(false);
  const [trnTitle, setTrnTitle] = useState('');
  const [trnDiscipline, setTrnDiscipline] = useState<CampusDiscipline>('tennistavolo');
  const [trnMaxPlayers, setTrnMaxPlayers] = useState<8 | 16 | 32>(16);
  const [trnFeeEur, setTrnFeeEur] = useState('5');
  const [trnWildcardQnt, setTrnWildcardQnt] = useState('250');
  const [trnDate, setTrnDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [trnLocation, setTrnLocation] = useState('Aula Polivalente · Piano Terra');

  // Operations (Tab 3): Treasury, Waiver, Equipment, Drop Verifier & Partners
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [txCategory, setTxCategory] = useState<TreasuryEntryCategory>('attrezzatura_inventario');
  const [txAmount, setTxAmount] = useState('');
  const [txDesc, setTxDesc] = useState('');
  const [txReceipt, setTxReceipt] = useState('');

  const [waiverIdentifier, setWaiverIdentifier] = useState('');
  const [eqIdentifier, setEqIdentifier] = useState('');
  const [eqItem, setEqItem] = useState('Set 2 Racchette Tennistavolo + Pallina');

  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    reason: string;
    voucher: DropVoucher;
    signatureValid: boolean;
  } | null>(null);

  const [showPartnersPanel, setShowPartnersPanel] = useState(false);
  const [partnerName, setPartnerName] = useState('');
  const [partnerCategory, setPartnerCategory] = useState<DropPartnerCategory>('punto_ristoro');
  const [partnerOffer, setPartnerOffer] = useState('Menu Panino + Bibita (-3,00 €)');
  const [partnerDiscount, setPartnerDiscount] = useState('3');
  const [partnerQnt, setPartnerQnt] = useState('500');
  const [partnerAddress, setPartnerAddress] = useState('');

  // Tournament inline revocation state (Tab 2)
  const [revokingTournamentId, setRevokingTournamentId] = useState<string | null>(null);
  const [revokeTournamentReason, setRevokeTournamentReason] = useState('');

  // Partner inline delete confirmation (Tab 3)
  const [confirmDeletePartnerId, setConfirmDeletePartnerId] = useState<string | null>(null);

  // Team & Area Ban (Tab 4)
  const [memberIdentifier, setMemberIdentifier] = useState('');
  const [memberRole, setMemberRole] = useState<CampusCommitteeRole>('referee');
  const [banIdentifier, setBanIdentifier] = useState('');
  const [banReason, setBanReason] = useState('');

  // Live countdown for active Pass
  useEffect(() => {
    if (!passSession) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (new Date(passSession.expiresAt).getTime() <= t) {
        campusService.clearActivePassSession();
        onPassChanged(null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [passSession, onPassChanged]);

  // Combined selectable student list (schoolRoster + tournament participants)
  const selectableStudents = useMemo(() => {
    const map = new Map<string, { uid: string; label: string; userCode: string; waiverApproved?: boolean }>();
    for (const s of schoolRoster) {
      map.set(s.uid, {
        uid: s.uid,
        label: `${s.displayName} (${s.userCode})${s.className ? ` · ${s.className}` : ''}`,
        userCode: s.userCode,
        waiverApproved: s.waiverApproved,
      });
    }
    for (const trn of tournaments) {
      for (const p of trn.participants) {
        if (!map.has(p.uid)) {
          map.set(p.uid, {
            uid: p.uid,
            label: `${p.displayName} (${p.userCode}) · ${p.className}`,
            userCode: p.userCode,
            waiverApproved: p.waiverApproved,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [schoolRoster, tournaments]);

  // Actionable summary counters
  const pendingFeesCount = useMemo(
    () =>
      tournaments
        .filter((t) => t.status !== 'revoked')
        .reduce(
          (acc, t) => acc + t.participants.filter((p) => !p.feePaid && p.paymentStatus === 'pending_cash').length,
          0
        ),
    [tournaments]
  );
  const openReportsCount = abuseReports.filter((r) => r.status === 'open').length;
  const activeLoansCount = equipmentLogs.filter((l) => l.status === 'checked_out').length;
  const activeTournamentsCount = tournaments.filter(
    (t) => t.status !== 'completed' && t.status !== 'revoked'
  ).length;
  const bannedMembers = campusConfig?.bannedMembers || [];
  const bannedCount = bannedMembers.length;

  // GATE: Collaborator MUST hold a verified, unexpired Mouse-Entropy Pass!
  const isPassValid = Boolean(
    passSession && new Date(passSession.expiresAt).getTime() > nowMs
  );

  if (!isPassValid || !passSession) {
    return (
      <MouseEntropyPassGate
        schoolName={schoolName}
        miurCode={miurCode}
        committeeRoleLabel={ROLE_LABELS[committeeRole || 'coordinator']}
        onUnlocked={async (session) => {
          onPassChanged(session);
          await onRefresh();
          toast({
            title: 'Console Collaboratori sbloccata',
            description: `Pass dinamico ${session.passCode} attivo per 25 minuti.`,
            variant: 'success',
          });
        }}
      />
    );
  }

  const remainingSec = Math.max(
    0,
    Math.floor((new Date(passSession.expiresAt).getTime() - nowMs) / 1000)
  );
  const remMin = Math.floor(remainingSec / 60);
  const remSec = remainingSec % 60;

  const runAction = async (
    key: string,
    fn: () => Promise<void>,
    successTitle: string,
    successDesc?: string
  ) => {
    setBusyKey(key);
    try {
      await fn();
      await onRefresh();
      toast({ title: successTitle, description: successDesc, variant: 'success' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Errore imprevisto';
      if (msg.toLowerCase().includes('pass dinamico')) {
        onPassChanged(null);
      }
      toast({
        title: 'Operazione non riuscita',
        description: msg,
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleLockConsole = async () => {
    setBusyKey('lock');
    try {
      await campusService.revokeCommitteePass();
      onPassChanged(null);
      await onRefresh();
      toast({
        title: 'Console bloccata e Pass revocato',
        description: 'Per rientrare sarà necessario un nuovo movimento del mouse.',
        variant: 'info',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const applyPreset = (preset: NoticePreset) => {
    setNoticeCategory(preset.category);
    setNoticePriority(preset.priority);
    setNoticeTitle(preset.title);
    setNoticeMessage(preset.message);
  };

  const handleSendNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeRecipient.trim() || !noticeTitle.trim() || !noticeMessage.trim()) {
      toast({ title: 'Compila destinatario, titolo e messaggio', variant: 'warning' });
      return;
    }
    await runAction(
      'send-notice',
      async () => {
        await campusService.sendStudentNotice({
          recipientIdentifier: noticeRecipient.trim(),
          category: noticeCategory,
          priority: noticePriority,
          title: noticeTitle.trim(),
          message: noticeMessage.trim(),
          actionTab: 'campus',
        });
      },
      'Comunicazione inviata in prima card + Push',
      'Apparirà subito in cima alla Dashboard dello studente selezionato.'
    );
  };

  const handleQuickRemindWaiver = async (studentCode: string, studentName: string) => {
    await runAction(
      `remind-${studentCode}`,
      async () => {
        await campusService.sendStudentNotice({
          recipientIdentifier: studentCode,
          category: 'waiver_missing',
          priority: 'urgent',
          title: 'Mancata consegna modulo firmato',
          message: `Ciao ${studentName.split(' ')[0]}, consegna la liberatoria assicurativa firmata in Vicepresidenza prima del prossimo torneo pomeridiano.`,
          actionTab: 'campus',
        });
      },
      `Sollecito modulo inviato a ${studentName}`,
      'Visibile ora in prima card solo sulla sua Dashboard.'
    );
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trnTitle.trim()) return;
    await runAction(
      'create-trn',
      async () => {
        await campusService.createTournament({
          title: trnTitle.trim(),
          discipline: trnDiscipline,
          maxPlayers: trnMaxPlayers,
          entryFeeEur: Number.parseFloat(trnFeeEur) || 5,
          wildcardCostQnt: Number.parseInt(trnWildcardQnt, 10) || 250,
          eventDate: trnDate,
          location: trnLocation.trim() || 'Aula Polivalente',
        });
        setTrnTitle('');
        setShowNewTournament(false);
      },
      'Torneo pubblicato e notificato all’istituto',
      'Avviso automatico inviato in Dashboard + Push a tutti gli studenti.'
    );
  };

  const handleRecordTreasury = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number.parseFloat(txAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({ title: 'Importo non valido', variant: 'warning' });
      return;
    }
    await runAction(
      'treasury-add',
      async () => {
        await campusService.recordTreasuryEntry({
          type: txType,
          category: txCategory,
          amountEur: amount,
          description: txDesc.trim(),
          receiptRef: txReceipt.trim(),
        });
        setTxAmount('');
        setTxDesc('');
        setTxReceipt('');
      },
      'Movimento salvato in Cassa Pubblica'
    );
  };

  const handleApproveWaiver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waiverIdentifier.trim()) return;
    await runAction(
      'waiver-approve',
      async () => {
        await campusService.approveWaiver(waiverIdentifier.trim(), true);
        setWaiverIdentifier('');
      },
      'Liberatoria convalidata + Avviso inviato allo studente'
    );
  };

  const handleCheckoutEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eqIdentifier.trim() || !eqItem.trim()) return;
    await runAction(
      'eq-out',
      async () => {
        await campusService.logEquipmentCheckout(eqIdentifier.trim(), eqItem.trim());
        setEqIdentifier('');
      },
      'Prestito attrezzatura registrato'
    );
  };

  const handleVerifyVoucher = async (checkOnly: boolean) => {
    if (!verifyCode.trim()) return;
    setBusyKey(checkOnly ? 'v-check' : 'v-redeem');
    try {
      const res = await campusService.verifyDropVoucher(verifyCode.trim(), checkOnly);
      setVerifyResult(res);
      if (!checkOnly) {
        await onRefresh();
      }
      toast({
        title: res.valid ? 'Attestato valido' : 'Attestato non valido',
        description: res.reason,
        variant: res.valid ? 'success' : 'warning',
      });
    } catch (err: unknown) {
      setVerifyResult(null);
      toast({
        title: 'Verifica fallita',
        description: err instanceof Error ? err.message : 'Codice non trovato',
        variant: 'error',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerName.trim() || !partnerAddress.trim()) return;
    await runAction(
      'partner-add',
      async () => {
        await campusService.upsertDropPartner({
          businessName: partnerName.trim(),
          category: partnerCategory,
          offerTitle: partnerOffer.trim(),
          discountEur: Number.parseFloat(partnerDiscount) || 3,
          requiredQnt: Math.max(500, Number.parseInt(partnerQnt, 10) || 500),
          address: partnerAddress.trim(),
          active: true,
        });
        setPartnerName('');
        setPartnerAddress('');
      },
      'Partner Quantaly Drop salvato'
    );
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberIdentifier.trim()) return;
    await runAction(
      'member-add',
      async () => {
        await campusService.addCommitteeMember(memberIdentifier.trim(), memberRole);
        setMemberIdentifier('');
      },
      'Collaboratore autorizzato nel Comitato'
    );
  };

  const handleBanStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banIdentifier.trim() || banReason.trim().length < 5) {
      toast({
        title: 'Dati incompleti',
        description: 'Seleziona uno studente e inserisci una motivazione (almeno 5 caratteri).',
        variant: 'warning',
      });
      return;
    }
    await runAction(
      'ban-student',
      async () => {
        await campusService.banStudentFromCampus(banIdentifier.trim(), banReason.trim());
        setBanIdentifier('');
        setBanReason('');
      },
      'Accesso all’Area Polo revocato',
      'Lo studente è stato bloccato e avvisato in prima card sulla Dashboard.'
    );
  };

  return (
    <div className="space-y-6">
      {/* Compact Security Pass Session Bar */}
      <div className="q-card-elevated rounded-2xl px-4 py-3.5 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Pass Attivo · {ROLE_LABELS[committeeRole || 'coordinator']}</span>
          </span>
          <span className="font-mono text-[#F5F5F7]">
            PASS-••••-{passSession.passCode.slice(-4)}
          </span>
          <span className="text-[#9A9DA6] flex items-center gap-1 font-mono">
            <Clock className="w-3.5 h-3.5 text-[#FF6B2B]" />
            <span>
              {remMin}m {String(remSec).padStart(2, '0')}s
            </span>
          </span>
        </div>

        <button
          type="button"
          disabled={busyKey === 'lock'}
          onClick={() => void handleLockConsole()}
          className="px-3.5 py-1.5 rounded-xl bg-[#141518] hover:bg-rose-950/50 border border-[#262930] hover:border-rose-500/40 text-xs font-semibold text-[#C7C7CC] hover:text-rose-200 flex items-center gap-1.5 transition-colors"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Blocca Console</span>
        </button>
      </div>

      {/* 4 Simple, Guided Operational Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          {
            id: 'overview' as const,
            label: 'Panoramica & Avvisi',
            hint: 'Comunica allo studente',
            icon: BellRing,
          },
          {
            id: 'tournaments' as const,
            label: `Tornei & Quote${pendingFeesCount > 0 ? ` (${pendingFeesCount})` : ''}`,
            hint: 'Crea, incassa, tabelloni',
            icon: Shuffle,
          },
          {
            id: 'operations' as const,
            label: `Cassa, Prestiti & Drop${openReportsCount > 0 ? ` (${openReportsCount})` : ''}`,
            hint: 'Voucher, moduli, €',
            icon: Package,
          },
          {
            id: 'team' as const,
            label: `Team & Ban${bannedCount > 0 ? ` (${bannedCount})` : ''}`,
            hint: 'Collaboratori e sospensioni',
            icon: Users,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`p-3.5 rounded-2xl border text-left transition-colors flex items-start gap-3 ${
                active
                  ? 'bg-white text-[#050506] border-white'
                  : 'bg-[#07080B] text-[#F5F5F7] border-[#1E2026] hover:border-[#FF6B2B]/45'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  active ? 'bg-[#050506]/10 text-[#050506]' : 'bg-[#FF6B2B]/12 text-[#FF6B2B]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold truncate">{item.label}</p>
                <p className={`text-[11px] truncate ${active ? 'text-[#050506]/70' : 'text-[#9A9DA6]'}`}>
                  {item.hint}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: PANORAMICA & COMUNICAZIONI DIRETTE IN PRIMA CARD + PUSH      */}
      {/* =================================================================== */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Actionable KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setTab('tournaments')}
              className="q-card-elevated rounded-2xl p-4 text-left hover:border-[#FF6B2B]/40 transition-colors"
            >
              <p className="text-xs text-[#9A9DA6]">Quote contanti da confermare</p>
              <p className="font-display text-2xl font-bold text-amber-300 tabular-nums mt-1">
                {pendingFeesCount}
              </p>
              <p className="text-[11px] text-[#6B6E77] mt-1">
                Clicca per incassare e notificare lo studente →
              </p>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('tournaments');
                setShowNewTournament(true);
              }}
              className="q-card-elevated rounded-2xl p-4 text-left hover:border-[#FF6B2B]/40 transition-colors"
            >
              <p className="text-xs text-[#9A9DA6]">Tornei attivi in istituto</p>
              <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums mt-1">
                {activeTournamentsCount}
              </p>
              <p className="text-[11px] text-[#FF6B2B] font-semibold mt-1">
                + Pubblica nuovo torneo (avviso automatico) →
              </p>
            </button>
            <button
              type="button"
              onClick={() => setTab('operations')}
              className="q-card-elevated rounded-2xl p-4 text-left hover:border-[#FF6B2B]/40 transition-colors"
            >
              <p className="text-xs text-[#9A9DA6]">Prestiti aperti / Segnalazioni</p>
              <p className="font-display text-2xl font-bold text-sky-400 tabular-nums mt-1">
                {activeLoansCount} / {openReportsCount}
              </p>
              <p className="text-[11px] text-[#6B6E77] mt-1">
                Gestisci logistica, attestati e abusi →
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
            {/* Composer: Targeted First-Card Student Notice + Push */}
            <form
              onSubmit={handleSendNotice}
              className="xl:col-span-3 q-card-elevated rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF6B2B]">
                    Avviso Personale + Notifica Push
                  </p>
                  <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                    Invia Comunicazione Diretta allo Studente
                  </h3>
                  <p className="text-xs text-[#9A9DA6] mt-0.5">
                    Appare come <strong>prima card in alto</strong> SOLO nella Dashboard dello studente scelto e invia subito una notifica push.
                  </p>
                </div>
                <Send className="w-5 h-5 text-[#FF6B2B] flex-shrink-0" />
              </div>

              {/* 1-Click Quick Templates */}
              <div className="space-y-1.5">
                <p className="text-[11px] text-[#9A9DA6] font-medium">Modelli rapidi (1 clic):</p>
                <div className="flex flex-wrap gap-2">
                  {NOTICE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        noticeTitle === preset.title
                          ? 'bg-[#FF6B2B]/15 border-[#FF6B2B]/50 text-[#FF6B2B]'
                          : 'bg-[#0D0E12] border-[#222429] text-[#C7C7CC] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Recipient Picker + Direct Input */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-[#9A9DA6] block mb-1">
                    Scegli studente dell’istituto
                  </label>
                  <select
                    value={
                      selectableStudents.some((s) => s.userCode === noticeRecipient)
                        ? noticeRecipient
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) setNoticeRecipient(e.target.value);
                    }}
                    className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                  >
                    <option value="">-- Seleziona dalla lista ({selectableStudents.length}) --</option>
                    {selectableStudents.map((s) => (
                      <option key={s.uid} value={s.userCode}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-[#9A9DA6] block mb-1">
                    Oppure inserisci Codice QNT / Email
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="QNT-XXXX-XXXX oppure email"
                    value={noticeRecipient}
                    onChange={(e) => setNoticeRecipient(e.target.value)}
                    className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  maxLength={140}
                  placeholder="Titolo avviso"
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  className="sm:col-span-2 bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
                <select
                  value={noticePriority}
                  onChange={(e) => setNoticePriority(e.target.value as CampusNoticePriority)}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  <option value="urgent">Urgente (Rosso/Ambra)</option>
                  <option value="action_required">Azione Richiesta</option>
                  <option value="info">Conferma / Info</option>
                </select>
              </div>

              <textarea
                required
                rows={3}
                maxLength={600}
                placeholder="Scrivi il messaggio chiaro per lo studente..."
                value={noticeMessage}
                onChange={(e) => setNoticeMessage(e.target.value)}
                className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />

              <button
                type="submit"
                disabled={busyKey === 'send-notice'}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                <BellRing className="w-4 h-4" />
                <span>
                  {busyKey === 'send-notice'
                    ? 'Invio in corso...'
                    : 'Invia in Prima Card + Notifica Push'}
                </span>
              </button>
            </form>

            {/* Recent Sent Notices Feed */}
            <div className="xl:col-span-2 q-card-elevated rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-sm font-bold text-[#F5F5F7]">
                  Ultimi Avvisi Inviati ({sentNotices.length})
                </h4>
                <span className="text-[11px] text-[#6B6E77]">Solo questo istituto</span>
              </div>

              {sentNotices.length === 0 ? (
                <p className="text-xs text-[#9A9DA6]">
                  Nessun avviso ancora inviato. Gli avvisi per tornei, quote, liberatorie e attestati appaiono qui in automatico.
                </p>
              ) : (
                <div className="divide-y divide-[#1E2026] max-h-[420px] overflow-y-auto pr-1">
                  {sentNotices.slice(0, 14).map((n) => (
                    <div key={n.id} className="py-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#F5F5F7] truncate">{n.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold flex-shrink-0 ${
                            n.recipientUid === 'ALL'
                              ? 'bg-[#FF6B2B]/15 text-[#FF6B2B]'
                              : n.readAt
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {n.recipientUid === 'ALL'
                            ? 'Tutto l’istituto'
                            : n.readAt
                              ? 'Letto'
                              : 'In prima card'}
                        </span>
                      </div>
                      <p className="text-[#9A9DA6] line-clamp-2">{n.message}</p>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <p className="text-[10px] text-[#6B6E77] font-mono truncate">
                          A: {n.recipientName || n.recipientCode || n.recipientUid} ·{' '}
                          {new Date(n.createdAt).toLocaleString('it-IT', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                        <button
                          type="button"
                          disabled={busyKey === `rev-notice-${n.id}`}
                          onClick={() =>
                            void runAction(
                              `rev-notice-${n.id}`,
                              async () => {
                                await campusService.revokeSentNotice(n.id);
                              },
                              'Avviso revocato',
                              'Rimosso subito dalla Dashboard dello studente.'
                            )
                          }
                          className="px-2 py-0.5 rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-[10px] font-semibold text-rose-300 flex items-center gap-1 flex-shrink-0 transition-colors disabled:opacity-50"
                          title="Ritira questo avviso dalla Dashboard dello studente"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Revoca</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: TORNEI, QUOTE & SOLLECITI RAPIDI 1-CLIC                      */}
      {/* =================================================================== */}
      {tab === 'tournaments' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#F5F5F7]">
                Gestione Tornei, Quote &amp; Tabelloni
              </h3>
              <p className="text-xs text-[#9A9DA6]">
                Pubblicare un torneo o confermare una quota invia automaticamente avviso in Dashboard e notifica push.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewTournament((v) => !v)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-2 transition-colors"
            >
              {showNewTournament ? <ChevronUp className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showNewTournament ? 'Chiudi Modulo' : 'Pubblica Nuovo Torneo'}</span>
            </button>
          </div>

          {showNewTournament && (
            <form
              onSubmit={handleCreateTournament}
              className="q-card-elevated rounded-2xl p-5 space-y-4 border border-[#FF6B2B]/35"
            >
              <div className="flex items-center gap-2 text-xs text-[#FF6B2B] font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>Alla pubblicazione verrà inviata automaticamente una notifica a tutto l’istituto</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Titolo (es. Coppa Fermi Tennistavolo)"
                  value={trnTitle}
                  onChange={(e) => setTrnTitle(e.target.value)}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
                <select
                  value={trnDiscipline}
                  onChange={(e) => setTrnDiscipline(e.target.value as CampusDiscipline)}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  <option value="tennistavolo">Tennistavolo</option>
                  <option value="freccette_soft">Freccette Soft-Tip</option>
                  <option value="biliardo">Biliardo</option>
                  <option value="docenti_vs_studenti">Sfida Docenti vs Studenti</option>
                </select>
                <select
                  value={trnMaxPlayers}
                  onChange={(e) => setTrnMaxPlayers(Number(e.target.value) as 8 | 16 | 32)}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  <option value={8}>Tabellone 8 giocatori</option>
                  <option value={16}>Tabellone 16 giocatori</option>
                  <option value={32}>Tabellone 32 giocatori</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] text-[#9A9DA6] block mb-1">Quota (€)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="50"
                    value={trnFeeEur}
                    onChange={(e) => setTrnFeeEur(e.target.value)}
                    className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#9A9DA6] block mb-1">Wild-Card ($QNT)</label>
                  <input
                    type="number"
                    min="50"
                    max="5000"
                    value={trnWildcardQnt}
                    onChange={(e) => setTrnWildcardQnt(e.target.value)}
                    className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#9A9DA6] block mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={trnDate}
                    onChange={(e) => setTrnDate(e.target.value)}
                    className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#9A9DA6] block mb-1">Aula / Spazio</label>
                  <input
                    type="text"
                    required
                    value={trnLocation}
                    onChange={(e) => setTrnLocation(e.target.value)}
                    className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#FF6B2B]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busyKey === 'create-trn'}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {busyKey === 'create-trn' ? 'Pubblicazione...' : 'Pubblica Torneo + Invia Push'}
              </button>
            </form>
          )}

          {tournaments.length === 0 ? (
            <div className="q-card-elevated rounded-2xl p-6 text-center text-xs text-[#9A9DA6]">
              Nessun torneo creato finora. Clicca “Pubblica Nuovo Torneo” per aprire le iscrizioni.
            </div>
          ) : (
            <div className="space-y-4">
              {tournaments.map((trn) => {
                const isRevoked = trn.status === 'revoked';
                const isRevokingThis = revokingTournamentId === trn.id;
                return (
                <div
                  key={trn.id}
                  className={`q-card-elevated rounded-2xl p-5 space-y-4 border ${
                    isRevoked ? 'border-rose-500/40' : 'border-[#1E2026]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display text-base font-bold text-[#F5F5F7]">{trn.title}</h4>
                        {isRevoked && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/35 text-[10px] font-bold uppercase text-rose-300">
                            Torneo Revocato
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#9A9DA6]">
                        {trn.participants.length}/{trn.maxPlayers} iscritti · {trn.eventDate} · {trn.location}
                      </p>
                      {isRevoked && trn.revokedReason && (
                        <p className="text-xs text-rose-300">
                          Motivo revoca: {trn.revokedReason}
                          {trn.revokedByName ? ` · da ${trn.revokedByName}` : ''}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {trn.status === 'open' && (
                        <button
                          type="button"
                          disabled={busyKey === `draw-${trn.id}` || trn.participants.length < 2}
                          onClick={() =>
                            void runAction(
                              `draw-${trn.id}`,
                              async () => {
                                await campusService.generateBracket(trn.id);
                              },
                              'Tabellone sorteggiato lato server'
                            )
                          }
                          className="min-h-[38px] px-4 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-45"
                        >
                          <Shuffle className="w-3.5 h-3.5" />
                          <span>Sorteggia Tabellone ({trn.participants.length})</span>
                        </button>
                      )}

                      {!isRevoked ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRevokingTournamentId(isRevokingThis ? null : trn.id);
                            setRevokeTournamentReason('');
                          }}
                          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Revoca Torneo</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey === `restore-${trn.id}`}
                          onClick={() =>
                            void runAction(
                              `restore-${trn.id}`,
                              async () => {
                                await campusService.restoreTournament(trn.id);
                              },
                              'Torneo ripristinato',
                              'Il torneo è tornato attivo per gli studenti.'
                            )
                          }
                          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Ripristina Torneo</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isRevokingThis && !isRevoked && (
                    <div className="p-4 rounded-xl bg-[#0D0E12] border border-rose-500/40 space-y-3">
                      <p className="text-xs font-semibold text-rose-300">
                        Conferma revoca torneo “{trn.title}”
                      </p>
                      <p className="text-[11px] text-[#9A9DA6]">
                        Gli eventuali Crediti $QNT usati per le Wild-Card verranno rimborsati automaticamente agli iscritti e tutto l’istituto riceverà l’avviso. Potrai comunque ripristinare il torneo in seguito.
                      </p>
                      <input
                        type="text"
                        placeholder="Motivo della revoca (es. Aula non disponibile, rimandato alla prossima settimana)"
                        value={revokeTournamentReason}
                        onChange={(e) => setRevokeTournamentReason(e.target.value)}
                        className="w-full bg-[#07080B] border border-[#222429] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-rose-400"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRevokingTournamentId(null);
                            setRevokeTournamentReason('');
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#141518] border border-[#262930] text-xs font-semibold text-[#C7C7CC]"
                        >
                          Annulla
                        </button>
                        <button
                          type="button"
                          disabled={
                            busyKey === `revoke-trn-${trn.id}` ||
                            revokeTournamentReason.trim().length < 3
                          }
                          onClick={() =>
                            void runAction(
                              `revoke-trn-${trn.id}`,
                              async () => {
                                await campusService.revokeTournament(
                                  trn.id,
                                  revokeTournamentReason.trim()
                                );
                                setRevokingTournamentId(null);
                                setRevokeTournamentReason('');
                              },
                              'Torneo revocato e Wild-Card rimborsate',
                              'Avviso inviato in Dashboard a tutto l’istituto.'
                            )
                          }
                          className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-45"
                        >
                          {busyKey === `revoke-trn-${trn.id}` ? 'Revoca...' : 'Conferma Revoca'}
                        </button>
                      </div>
                    </div>
                  )}

                  {trn.participants.length > 0 && (
                    <div className="overflow-x-auto border border-[#1E2026] rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#0D0E12] text-[#9A9DA6] border-b border-[#1E2026]">
                          <tr>
                            <th className="px-3 py-2 font-medium">Studente</th>
                            <th className="px-3 py-2 font-medium">Modulo Firmato</th>
                            <th className="px-3 py-2 font-medium">Quota</th>
                            <th className="px-3 py-2 font-medium text-right">Azioni Rapide (1 clic)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E2026]">
                          {trn.participants.map((p) => (
                            <tr key={p.uid}>
                              <td className="px-3 py-2.5 text-[#F5F5F7] font-medium">
                                {p.displayName}{' '}
                                <span className="text-[#6B6E77]">({p.className})</span>
                                <span className="block font-mono text-[10px] text-[#FF6B2B]">
                                  {p.userCode}
                                </span>
                              </td>
                              <td className="px-3 py-2.5">
                                {p.waiverApproved ? (
                                  <span className="text-emerald-400 font-semibold">Consegnato</span>
                                ) : (
                                  <span className="text-amber-300 font-semibold">Mancante</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5">
                                {p.paymentStatus === 'wildcard_qnt' ? (
                                  <span className="text-[#FF6B2B] font-semibold">Wild-Card $QNT</span>
                                ) : p.feePaid ? (
                                  <span className="text-emerald-400 font-semibold">
                                    Pagata (€ {trn.entryFeeEur.toFixed(2)})
                                  </span>
                                ) : (
                                  <span className="text-amber-300">Da incassare</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <div className="inline-flex flex-wrap justify-end gap-1.5">
                                  {!isRevoked && !p.feePaid && (
                                    <button
                                      type="button"
                                      disabled={busyKey === `fee-${trn.id}-${p.uid}`}
                                      onClick={() =>
                                        void runAction(
                                          `fee-${trn.id}-${p.uid}`,
                                          async () => {
                                            await campusService.confirmFee(trn.id, p.uid);
                                          },
                                          `Quota €${trn.entryFeeEur.toFixed(2)} accettata`,
                                          `Notifica inviata solo a ${p.displayName}.`
                                        )
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#E5E7EB] text-[#050506] text-[11px] font-semibold transition-colors disabled:opacity-50"
                                    >
                                      Incassa € {trn.entryFeeEur.toFixed(0)}
                                    </button>
                                  )}
                                  {p.paymentStatus === 'paid_cash' && p.feePaid && (
                                    <button
                                      type="button"
                                      disabled={busyKey === `rev-fee-${trn.id}-${p.uid}`}
                                      onClick={() =>
                                        void runAction(
                                          `rev-fee-${trn.id}-${p.uid}`,
                                          async () => {
                                            await campusService.revokeFee(trn.id, p.uid);
                                          },
                                          `Quota di ${p.displayName} stornata`,
                                          'Registrato storno in Cassa Pubblica e avvisato lo studente.'
                                        )
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[11px] font-semibold hover:bg-rose-500/25 inline-flex items-center gap-1 disabled:opacity-50"
                                      title="Annulla conferma incasso e registra storno in cassa"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Storna Quota</span>
                                    </button>
                                  )}
                                  {p.waiverApproved ? (
                                    <button
                                      type="button"
                                      disabled={busyKey === `unwav-${p.uid}`}
                                      onClick={() =>
                                        void runAction(
                                          `unwav-${p.uid}`,
                                          async () => {
                                            await campusService.approveWaiver(p.uid, false);
                                          },
                                          `Modulo di ${p.displayName} revocato`,
                                          'Stato riportato su mancante e notificato allo studente.'
                                        )
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[11px] font-semibold hover:bg-amber-500/25 inline-flex items-center gap-1 disabled:opacity-50"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Revoca Modulo</span>
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        disabled={busyKey === `wav-${p.uid}`}
                                        onClick={() =>
                                          void runAction(
                                            `wav-${p.uid}`,
                                            async () => {
                                              await campusService.approveWaiver(p.uid, true);
                                            },
                                            `Modulo di ${p.displayName} approvato`
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/25"
                                      >
                                        Approva Modulo
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyKey === `remind-${p.userCode}`}
                                        onClick={() =>
                                          void handleQuickRemindWaiver(p.userCode, p.displayName)
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[11px] font-semibold hover:bg-amber-500/25 inline-flex items-center gap-1"
                                        title="Invia avviso 'Mancata consegna modulo firmato' solo a questo studente"
                                      >
                                        <FileWarning className="w-3 h-3" />
                                        <span>Sollecita Modulo</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {trn.bracketMatches.length > 0 && (
                    <TournamentBracketTree
                      tournament={trn}
                      isCommittee={!isRevoked}
                      onAdvanceMatch={
                        !isRevoked
                          ? async (tid, mid, sA, sB, wUid) => {
                              await runAction(
                                `adv-${mid}`,
                                async () => {
                                  await campusService.advanceMatch({
                                    tournamentId: tid,
                                    matchId: mid,
                                    scoreA: sA,
                                    scoreB: sB,
                                    winnerUid: wUid,
                                  });
                                },
                                'Risultato salvato e tabellone aggiornato'
                              );
                            }
                          : undefined
                      }
                    />
                  )}
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: CASSA €, LIBERATORIE, PRESTITI & ATTESTATI QUANTALY DROP     */}
      {/* =================================================================== */}
      {tab === 'operations' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Voucher Verifier */}
            <div className="q-card-elevated rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center gap-2.5">
                <TicketCheck className="w-4 h-4 text-[#FF6B2B]" />
                <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                  Convalida Attestato Quantaly Drop
                </h3>
              </div>
              <p className="text-xs text-[#9A9DA6]">
                Quando convalidi un codice <span className="font-mono text-white">DROP-XXXX-XXXX</span>, lo studente riceve subito la conferma in prima card + Push.
              </p>
              <input
                type="text"
                placeholder="DROP-XXXX-XXXX"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.toUpperCase())}
                className="w-full font-mono uppercase bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyKey === 'v-check'}
                  onClick={() => void handleVerifyVoucher(true)}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white text-xs font-semibold"
                >
                  Controlla
                </button>
                <button
                  type="button"
                  disabled={busyKey === 'v-redeem'}
                  onClick={() => void handleVerifyVoucher(false)}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold"
                >
                  Convalida &amp; Riscatta
                </button>
              </div>
              {verifyResult && (
                <div
                  className={`p-3 rounded-xl border text-xs space-y-1 ${
                    verifyResult.valid
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  <p className="font-bold">{verifyResult.reason}</p>
                  <p>
                    {verifyResult.voucher.displayName} ({verifyResult.voucher.userCode}) ·{' '}
                    {verifyResult.voucher.partnerName}
                  </p>
                </div>
              )}
            </div>

            {/* Treasury Ledger Entry */}
            <form onSubmit={handleRecordTreasury} className="q-card-elevated rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <Euro className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                  Movimento Cassa Pubblica (€)
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as 'income' | 'expense')}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  <option value="expense">Uscita (- €)</option>
                  <option value="income">Entrata (+ €)</option>
                </select>
                <select
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value as TreasuryEntryCategory)}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  <option value="attrezzatura_inventario">Attrezzatura</option>
                  <option value="quota_torneo">Quota Torneo</option>
                  <option value="premio">Premi</option>
                  <option value="altro">Altro</option>
                </select>
                <input
                  type="number"
                  required
                  step="0.01"
                  min="0.01"
                  placeholder="Importo €"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Descrizione (es. Acquisto Tavolo Tennistavolo)"
                value={txDesc}
                onChange={(e) => setTxDesc(e.target.value)}
                className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <input
                type="text"
                required
                placeholder="Riferimento scontrino / fattura"
                value={txReceipt}
                onChange={(e) => setTxReceipt(e.target.value)}
                className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <button
                type="submit"
                disabled={busyKey === 'treasury-add'}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold disabled:opacity-50"
              >
                Registra in Cassa
              </button>
            </form>

            {/* Quick Waiver Approval */}
            <form onSubmit={handleApproveWaiver} className="q-card-elevated rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                  Convalida Modulo Liberatoria
                </h3>
              </div>
              <input
                type="text"
                required
                placeholder="Codice QNT-XXXX-XXXX o email studente"
                value={waiverIdentifier}
                onChange={(e) => setWaiverIdentifier(e.target.value)}
                className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={busyKey === 'waiver-approve'}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold disabled:opacity-50"
                >
                  Approva Modulo
                </button>
                <button
                  type="button"
                  disabled={busyKey === 'waiver-revoke' || !waiverIdentifier.trim()}
                  onClick={() =>
                    void runAction(
                      'waiver-revoke',
                      async () => {
                        await campusService.approveWaiver(waiverIdentifier.trim(), false);
                        setWaiverIdentifier('');
                      },
                      'Segnalato modulo mancante allo studente'
                    )
                  }
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-semibold disabled:opacity-45"
                >
                  Segna Modulo Mancante
                </button>
              </div>
            </form>

            {/* Equipment Checkout */}
            <form onSubmit={handleCheckoutEquipment} className="q-card-elevated rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <Package className="w-4 h-4 text-[#FF6B2B]" />
                <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                  Prestito Attrezzatura
                </h3>
              </div>
              <input
                type="text"
                required
                placeholder="Codice QNT-XXXX-XXXX studente"
                value={eqIdentifier}
                onChange={(e) => setEqIdentifier(e.target.value)}
                className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <input
                type="text"
                required
                placeholder="Attrezzatura consegnata"
                value={eqItem}
                onChange={(e) => setEqItem(e.target.value)}
                className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
              />
              <button
                type="submit"
                disabled={busyKey === 'eq-out'}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold disabled:opacity-50"
              >
                Registra Consegna
              </button>
            </form>
          </div>

          {/* Active Equipment Loans */}
          {equipmentLogs.length > 0 && (
            <div className="q-card-elevated rounded-2xl p-5 space-y-3">
              <h4 className="font-display text-sm font-bold text-[#F5F5F7]">
                Registro Prestiti ({equipmentLogs.length})
              </h4>
              <div className="divide-y divide-[#1E2026]">
                {equipmentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="text-[#F5F5F7] font-semibold">
                        {log.itemDescription} ·{' '}
                        <span className="font-mono text-[#FF6B2B]">{log.studentCode}</span>
                      </p>
                      <p className="text-[#9A9DA6]">{log.studentName}</p>
                    </div>
                    {log.status === 'checked_out' ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              `ret-${log.id}`,
                              async () => {
                                await campusService.returnEquipment(log.id, 'returned');
                              },
                              'Attrezzatura riconsegnata'
                            )
                          }
                          className="px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold"
                        >
                          Riconsegnata
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              `dmg-${log.id}`,
                              async () => {
                                await campusService.returnEquipment(log.id, 'damaged');
                              },
                              'Danno registrato'
                            )
                          }
                          className="px-3 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 font-semibold"
                        >
                          Danneggiata
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`px-2.5 py-1 rounded-lg font-semibold ${
                          log.status === 'returned'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-rose-500/10 text-rose-400'
                        }`}
                      >
                        {log.status === 'returned' ? 'Riconsegnata' : 'Danneggiata'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Collapsible Partners & Abuse Moderation */}
          <div className="q-card-elevated rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPartnersPanel((v) => !v)}
              className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#141518]/40 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Store className="w-4 h-4 text-[#FF6B2B]" />
                <span className="font-display text-sm font-bold text-[#F5F5F7]">
                  Partner Drop ({partners.length}) &amp; Segnalazioni Abusi ({openReportsCount} aperte)
                </span>
              </div>
              {showPartnersPanel ? (
                <ChevronUp className="w-4 h-4 text-[#9A9DA6]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#9A9DA6]" />
              )}
            </button>

            {showPartnersPanel && (
              <div className="p-5 pt-2 border-t border-[#1E2026] space-y-5">
                <form onSubmit={handleCreatePartner} className="space-y-3">
                  <p className="text-xs font-semibold text-[#F5F5F7]">Aggiungi Partner Quantaly Drop</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      placeholder="Nome locale"
                      value={partnerName}
                      onChange={(e) => setPartnerName(e.target.value)}
                      className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <select
                      value={partnerCategory}
                      onChange={(e) => setPartnerCategory(e.target.value as DropPartnerCategory)}
                      className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="punto_ristoro">Punto Ristoro</option>
                      <option value="copisteria">Copisteria</option>
                      <option value="libreria">Libreria</option>
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Indirizzo"
                      value={partnerAddress}
                      onChange={(e) => setPartnerAddress(e.target.value)}
                      className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      required
                      placeholder="Offerta"
                      value={partnerOffer}
                      onChange={(e) => setPartnerOffer(e.target.value)}
                      className="sm:col-span-2 bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      placeholder="Sconto €"
                      value={partnerDiscount}
                      onChange={(e) => setPartnerDiscount(e.target.value)}
                      className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="number"
                      min="500"
                      step="50"
                      placeholder="QNT"
                      value={partnerQnt}
                      onChange={(e) => setPartnerQnt(e.target.value)}
                      className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyKey === 'partner-add'}
                    className="px-4 py-2 rounded-xl bg-white text-[#050506] text-xs font-semibold"
                  >
                    Salva Partner
                  </button>
                </form>

                {partners.length > 0 && (
                  <div className="divide-y divide-[#1E2026]">
                    {partners.map((p) => {
                      const confirmingDelete = confirmDeletePartnerId === p.id;
                      return (
                        <div key={p.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-[#F5F5F7]">
                            {p.businessName} · -€ {p.discountEur.toFixed(2)} ({p.requiredQnt} $QNT)
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(
                                  `tog-${p.id}`,
                                  async () => {
                                    await campusService.toggleDropPartner(p.id, !p.active);
                                  },
                                  p.active ? 'Partner sospeso' : 'Partner riattivato'
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                p.active
                                  ? 'border-emerald-500/35 text-emerald-400 bg-emerald-500/10 hover:bg-amber-500/10 hover:border-amber-500/35 hover:text-amber-300'
                                  : 'border-amber-500/35 text-amber-300 bg-amber-500/10 hover:bg-emerald-500/10 hover:border-emerald-500/35 hover:text-emerald-300'
                              }`}
                            >
                              {p.active ? 'Attivo (Sospendi)' : 'Sospeso (Riattiva)'}
                            </button>

                            {confirmingDelete ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyKey === `del-partner-${p.id}`}
                                  onClick={() =>
                                    void runAction(
                                      `del-partner-${p.id}`,
                                      async () => {
                                        await campusService.revokeDropPartner(p.id, true);
                                        setConfirmDeletePartnerId(null);
                                      },
                                      'Partner revocato definitivamente'
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold disabled:opacity-50"
                                >
                                  Conferma
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePartnerId(null)}
                                  className="px-2 py-1 rounded-lg bg-[#141518] border border-[#262930] text-[#9A9DA6] text-[11px] font-semibold"
                                >
                                  Annulla
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePartnerId(p.id)}
                                className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                                title="Revoca ed elimina definitivamente il partner"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Revoca</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {abuseReports.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-[#1E2026]">
                    <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Segnalazioni Sicurezza ({abuseReports.length})</span>
                    </p>
                    <div className="divide-y divide-[#1E2026]">
                      {abuseReports.map((rep) => (
                        <div key={rep.id} className="py-2.5 flex flex-wrap items-start justify-between gap-3 text-xs">
                          <div>
                            <p className="text-[#F5F5F7] font-semibold">
                              {rep.context} · UID <span className="font-mono text-[#FF6B2B]">{rep.reportedUid}</span>
                            </p>
                            <p className="text-[#C7C7CC]">{rep.reason}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setBanIdentifier(rep.reportedUid);
                                setBanReason(`Violazione regolamento (${rep.context}): ${rep.reason}`.slice(0, 260));
                                setTab('team');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1"
                              title="Precompila il blocco accesso per questo studente"
                            >
                              <ShieldOff className="w-3 h-3" />
                              <span>Revoca Accesso</span>
                            </button>
                            {rep.status === 'open' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(
                                    `rev-${rep.id}`,
                                    async () => {
                                      await campusService.reviewAbuseReport(rep.id);
                                    },
                                    'Segnalazione archiviata'
                                  )
                                }
                                className="px-3 py-1 rounded-lg bg-white text-[#050506] font-semibold flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Archivia</span>
                              </button>
                            ) : (
                              <span className="text-emerald-400 font-semibold">Revisionata</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: TEAM AUTORIZZATO, REVOCA COLLABORATORI & BAN AREA POLO       */}
      {/* =================================================================== */}
      {tab === 'team' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Collaborators Management & Instant Revocation */}
            <div className="q-card-elevated rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-[#FF6B2B]" />
                <div>
                  <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                    Collaboratori Autorizzati ({miurCode})
                  </h3>
                  <p className="text-[11px] text-[#9A9DA6]">
                    Revocare un collaboratore disconnette subito ogni suo Pass attivo.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddMember} className="space-y-2.5">
                <select
                  value={
                    selectableStudents.some((s) => s.userCode === memberIdentifier)
                      ? memberIdentifier
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) setMemberIdentifier(e.target.value);
                  }}
                  className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                >
                  <option value="">-- Scegli uno studente/docente dalla lista ({selectableStudents.length}) --</option>
                  {selectableStudents.map((s) => (
                    <option key={s.uid} value={s.userCode}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Codice QNT-XXXX-XXXX o email"
                    value={memberIdentifier}
                    onChange={(e) => setMemberIdentifier(e.target.value)}
                    className="sm:col-span-2 bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-[#FF6B2B]"
                  />
                  <select
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value as CampusCommitteeRole)}
                    className="bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#FF6B2B]"
                  >
                    <option value="coordinator">Coordinatore</option>
                    <option value="treasurer">Tesoriere</option>
                    <option value="referee">Arbitro</option>
                    <option value="logistics">Logistica</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busyKey === 'member-add'}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  Autorizza Collaboratore
                </button>
              </form>

              <div className="divide-y divide-[#1E2026]">
                {(campusConfig?.committeeMembers || []).length === 0 ? (
                  <p className="text-xs text-[#9A9DA6] py-2">
                    Solo i membri aggiunti qui (oltre a Dirigente e amministratori d’istituto) possono richiedere il Pass a entropia mouse.
                  </p>
                ) : (
                  (campusConfig?.committeeMembers || []).map((m) => (
                    <div key={m.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#F5F5F7] truncate">
                          {m.displayName}{' '}
                          <span className="font-mono text-[#FF6B2B]">({m.userCode})</span>
                        </p>
                        <p className="text-[#9A9DA6]">{ROLE_LABELS[m.role] || m.role}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey === `rm-${m.uid}`}
                        onClick={() =>
                          void runAction(
                            `rm-${m.uid}`,
                            async () => {
                              await campusService.removeCommitteeMember(m.uid);
                            },
                            `Collaboratore ${m.displayName} revocato`,
                            'Tutti i suoi Pass attivi sono stati invalidati all’istante.'
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 flex-shrink-0 transition-colors disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Revoca</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Area Access Revocation (Ban & Unban) */}
            <div className="q-card-elevated rounded-2xl p-5 space-y-4 border border-rose-500/25">
              <div className="flex items-center gap-2.5">
                <ShieldOff className="w-4 h-4 text-rose-400" />
                <div>
                  <h3 className="font-display text-base font-bold text-[#F5F5F7]">
                    Revoca Accesso Area Polo (Ban &amp; Riabilitazione)
                  </h3>
                  <p className="text-[11px] text-[#9A9DA6]">
                    Sospendi l’accesso al Polo in caso di mancato rispetto delle regole. Puoi riabilitare lo studente in qualsiasi momento.
                  </p>
                </div>
              </div>

              <form onSubmit={handleBanStudent} className="space-y-2.5">
                <select
                  value={
                    selectableStudents.some((s) => s.userCode === banIdentifier)
                      ? banIdentifier
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) setBanIdentifier(e.target.value);
                  }}
                  className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-400"
                >
                  <option value="">-- Seleziona studente dell’istituto --</option>
                  {selectableStudents
                    .filter((s) => !(campusConfig?.bannedUids || []).includes(s.uid))
                    .map((s) => (
                      <option key={s.uid} value={s.userCode}>
                        {s.label}
                      </option>
                    ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Codice QNT-XXXX-XXXX, email o UID"
                  value={banIdentifier}
                  onChange={(e) => setBanIdentifier(e.target.value)}
                  className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-rose-400"
                />
                <textarea
                  required
                  rows={2}
                  minLength={5}
                  maxLength={300}
                  placeholder="Motivazione della revoca accesso (es. Mancato rispetto del regolamento in aula tornei)"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  className="w-full bg-[#0D0E12] border border-[#222429] rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#6B6E77] focus:outline-none focus:border-rose-400"
                />
                <button
                  type="submit"
                  disabled={busyKey === 'ban-student'}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>
                    {busyKey === 'ban-student'
                      ? 'Revoca accesso in corso...'
                      : 'Revoca Accesso all’Area (Ban)'}
                  </span>
                </button>
              </form>

              <div className="space-y-2 pt-2 border-t border-[#1E2026]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9A9DA6]">
                  Studenti con accesso sospeso ({bannedMembers.length})
                </p>
                {bannedMembers.length === 0 ? (
                  <p className="text-xs text-[#6B6E77]">
                    Nessuno studente è attualmente sospeso dal Polo Studentesco.
                  </p>
                ) : (
                  <div className="divide-y divide-[#1E2026]">
                    {bannedMembers.map((b) => (
                      <div key={b.uid} className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-[#F5F5F7]">
                            {b.displayName}{' '}
                            <span className="font-mono text-rose-300">({b.userCode})</span>
                          </p>
                          <p className="text-[#C7C7CC]">{b.reason}</p>
                          <p className="text-[10px] text-[#6B6E77] font-mono">
                            Sospeso da {b.bannedByName} ·{' '}
                            {new Date(b.bannedAt).toLocaleDateString('it-IT')}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyKey === `unban-${b.uid}`}
                          onClick={() =>
                            void runAction(
                              `unban-${b.uid}`,
                              async () => {
                                await campusService.unbanStudentFromCampus(b.uid);
                              },
                              `Accesso riabilitato per ${b.displayName}`,
                              'Lo studente può nuovamente accedere al Polo Studentesco.'
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 flex-shrink-0 transition-colors disabled:opacity-50"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Riabilita Accesso</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="q-card-elevated rounded-2xl p-5 space-y-3 text-xs text-[#C7C7CC]">
            <div className="flex items-center gap-2 text-[#F5F5F7]">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <h3 className="font-display text-base font-bold">
                Sicurezza, Revoche e Protezione Accesso ({miurCode})
              </h3>
            </div>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 list-disc pl-4 text-[#9A9DA6]">
              <li>
                <strong className="text-[#F5F5F7]">Doppia verifica lato server:</strong> ogni comando verifica l’identità nella Whitelist e un Pass dinamico attivo; una revoca disconnette i Pass all’istante.
              </li>
              <li>
                <strong className="text-[#F5F5F7]">Decisioni reversibili:</strong> puoi revocare e ripristinare tornei, stornare quote, revocare partner, ritirare avvisi e riabilitare studenti sospesi.
              </li>
              <li>
                <strong className="text-[#F5F5F7]">Ban immediato su tutta l’area:</strong> uno studente sospeso non può iscriversi ai tornei, prenotare SOS Verifica o riscattare Quantaly Drop finché non viene riabilitato.
              </li>
              <li>
                <strong className="text-[#F5F5F7]">Isolamento per istituto ({miurCode}):</strong> nessun dato, provvedimento o comunicazione può uscire dal tuo codice MIUR.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
