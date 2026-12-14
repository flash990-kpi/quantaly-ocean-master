'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  FileWarning,
  Megaphone,
  RotateCcw,
  ShieldOff,
  Swords,
  TicketCheck,
} from 'lucide-react';
import {
  getNotificationPermission,
  requestNotificationPermission,
  type NotificationPermissionState,
} from '@/lib/notifications';
import type { AppTabId, SchoolStudentNotice } from '@/types';

interface StudentNoticeHeroCardProps {
  notices: SchoolStudentNotice[];
  onAcknowledge: (noticeId: string) => Promise<void> | void;
  onNavigate: (tab: AppTabId) => void;
}

function getNoticeAppearance(notice: SchoolStudentNotice) {
  if (notice.category === 'access_banned') {
    return {
      borderClass: 'border-rose-500/50',
      badgeClass: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
      iconWrapClass: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
      badgeLabel: 'ACCESSO SOSPESO · SOLO PER TE',
      Icon: ShieldOff,
    };
  }
  if (
    notice.category === 'tournament_revoked' ||
    notice.category === 'fee_revoked' ||
    notice.category === 'collaborator_revoked'
  ) {
    return {
      borderClass: 'border-rose-500/45',
      badgeClass: 'bg-rose-500/15 border-rose-500/35 text-rose-300',
      iconWrapClass: 'bg-rose-500/15 border-rose-500/35 text-rose-300',
      badgeLabel: notice.recipientUid === 'ALL' ? 'REVOCA D’ISTITUTO' : 'REVOCA · SOLO PER TE',
      Icon: RotateCcw,
    };
  }
  if (notice.category === 'access_restored') {
    return {
      borderClass: 'border-emerald-500/45',
      badgeClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
      iconWrapClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
      badgeLabel: 'ACCESSO RIABILITATO · SOLO PER TE',
      Icon: CheckCircle2,
    };
  }
  if (notice.category === 'waiver_missing' || notice.priority === 'urgent') {
    return {
      borderClass: 'border-amber-500/45',
      badgeClass: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
      iconWrapClass: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
      badgeLabel: notice.recipientUid === 'ALL' ? 'AVVISO URGENTE D’ISTITUTO' : 'AZIONE RICHIESTA · SOLO PER TE',
      Icon: notice.category === 'waiver_missing' ? FileWarning : AlertTriangle,
    };
  }
  if (
    notice.category === 'fee_accepted' ||
    notice.category === 'voucher_redeemed' ||
    notice.category === 'waiver_approved'
  ) {
    return {
      borderClass: 'border-emerald-500/40',
      badgeClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
      iconWrapClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
      badgeLabel: 'CONFERMA PERSONALE · SOLO PER TE',
      Icon: notice.category === 'voucher_redeemed' ? TicketCheck : CheckCircle2,
    };
  }
  if (notice.category === 'tournament_published') {
    return {
      borderClass: 'border-[#FF6B2B]/45',
      badgeClass: 'bg-[#FF6B2B]/15 border-[#FF6B2B]/35 text-[#FF6B2B]',
      iconWrapClass: 'bg-[#FF6B2B]/15 border-[#FF6B2B]/35 text-[#FF6B2B]',
      badgeLabel: 'NUOVO TORNEO PUBBLICATO',
      Icon: Swords,
    };
  }
  return {
    borderClass: 'border-[#FF6B2B]/40',
    badgeClass: 'bg-[#FF6B2B]/15 border-[#FF6B2B]/35 text-[#FF6B2B]',
    iconWrapClass: 'bg-[#FF6B2B]/15 border-[#FF6B2B]/35 text-[#FF6B2B]',
    badgeLabel: notice.recipientUid === 'ALL' ? 'COMUNICAZIONE D’ISTITUTO' : 'COMUNICAZIONE PERSONALE · SOLO PER TE',
    Icon: Megaphone,
  };
}

export default function StudentNoticeHeroCard({
  notices,
  onAcknowledge,
  onNavigate,
}: StudentNoticeHeroCardProps) {
  const [ackId, setAckId] = useState<string | null>(null);
  const [pushPerm, setPushPerm] = useState<NotificationPermissionState>('granted');

  useEffect(() => {
    setPushPerm(getNotificationPermission());
  }, []);

  if (!notices || notices.length === 0) return null;

  const primary = notices[0];
  const rest = notices.slice(1, 4);
  const style = getNoticeAppearance(primary);
  const PrimaryIcon = style.Icon;

  const handleEnablePush = async () => {
    const res = await requestNotificationPermission();
    setPushPerm(res);
  };

  const handleDismiss = async (id: string) => {
    setAckId(id);
    try {
      await onAcknowledge(id);
    } finally {
      setAckId(null);
    }
  };

  return (
    <section
      aria-label="Comunicazioni personali e tornei"
      className={`q-card-elevated rounded-2xl p-5 sm:p-6 border ${style.borderClass} space-y-4`}
    >
      {/* Top Primary Notice */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span
            className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 mt-0.5 ${style.iconWrapClass}`}
          >
            <PrimaryIcon className="w-5 h-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-[0.1em] ${style.badgeClass}`}
              >
                {style.badgeLabel}
              </span>
              <span className="text-[11px] text-[#6B6E77] font-mono">
                {new Date(primary.createdAt).toLocaleString('it-IT', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <h3 className="font-display text-lg font-bold text-[#F5F5F7] leading-snug">
              {primary.title}
            </h3>
            <p className="text-sm text-[#C7C7CC] leading-relaxed">{primary.message}</p>
            <p className="text-[11px] text-[#6B6E77]">
              Da: {primary.senderName} · Comitato Polo Studentesco
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          {pushPerm === 'default' && (
            <button
              type="button"
              onClick={() => void handleEnablePush()}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-semibold text-[#FF6B2B] flex items-center gap-1.5 transition-colors"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Attiva Push</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate(primary.actionTab || 'campus')}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <span>Apri Polo &amp; Tornei</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={ackId === primary.id}
            onClick={() => void handleDismiss(primary.id)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0D0E12] hover:bg-[#141518] border border-[#222429] text-xs font-semibold text-[#C7C7CC] hover:text-white flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Ho capito</span>
          </button>
        </div>
      </div>

      {/* Additional queued notices for this specific student */}
      {rest.length > 0 && (
        <div className="pt-3 border-t border-[#1E2026] space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6B6E77]">
            Altri avvisi per te ({notices.length - 1})
          </p>
          <div className="divide-y divide-[#1E2026]">
            {rest.map((item) => (
              <div
                key={item.id}
                className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#F5F5F7] truncate">{item.title}</p>
                  <p className="text-[#9A9DA6] truncate">{item.message}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate(item.actionTab || 'campus')}
                    className="text-[#FF6B2B] hover:text-[#FF7E45] font-semibold"
                  >
                    Apri
                  </button>
                  <button
                    type="button"
                    disabled={ackId === item.id}
                    onClick={() => void handleDismiss(item.id)}
                    className="text-[#6B6E77] hover:text-white"
                  >
                    Archivia
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
