'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { X, MessageCircle, Copy, Check, ArrowRight, ShieldCheck } from 'lucide-react';
import {
  QUANTALY_PLUS_PLANS,
  TRIGGER_COPY,
  buildParentsWhatsAppUrl,
  type PlusTriggerReason,
} from '@/config/plans';

interface PlusUpgradeSheetProps {
  open: boolean;
  trigger: PlusTriggerReason;
  firstName?: string;
  schoolName?: string;
  onClose: () => void;
}

export default function PlusUpgradeSheet({
  open,
  trigger,
  firstName,
  schoolName,
  onClose,
}: PlusUpgradeSheetProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const copy = TRIGGER_COPY[trigger];
  const { shareUrl, whatsappUrl } = buildParentsWhatsAppUrl({
    firstName,
    schoolName,
    trigger,
  });

  const annualPlan = QUANTALY_PLUS_PLANS[0];
  const monthlyPlan = QUANTALY_PLUS_PLANS[1];

  const handleCopyParentLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plus-sheet-title"
    >
      <div className="w-full max-w-lg bg-[#0D0E10] border border-white/[0.1] rounded-3xl p-6 sm:p-7 space-y-6 my-auto shadow-[0_32px_96px_rgba(0,0,0,0.8)]">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FF6B2B]">
              Quantaly Plus
            </p>
            <h3
              id="plus-sheet-title"
              className="font-display text-2xl font-bold text-[#F5F5F7] tracking-tight text-balance"
            >
              {copy.title}
            </h3>
            <p className="text-sm text-[#8E8E93] leading-relaxed">{copy.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra Quantaly Plus"
            className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#8E8E93] hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Transparent Pricing Summary (AGCM compliant, VAT included) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-4 rounded-2xl bg-[#141518] border border-[#FF6B2B]/45 space-y-1">
            <p className="text-[11px] font-semibold text-[#FF6B2B]">Consigliato · Annuale</p>
            <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
              {annualPlan.priceLabel}
            </p>
            <p className="text-xs text-[#8E8E93]">
              {annualPlan.monthlyEquivalent} · IVA inclusa
            </p>
            <p className="text-[11px] text-[#CBD5E1] pt-1">{annualPlan.savingsNote}</p>
          </div>

          <div className="p-4 rounded-2xl bg-[#050506] border border-white/[0.08] space-y-1">
            <p className="text-[11px] font-semibold text-[#8E8E93]">Flessibile · Mensile</p>
            <p className="font-display text-2xl font-bold text-[#F5F5F7] tabular-nums">
              {monthlyPlan.priceLabel}
            </p>
            <p className="text-xs text-[#8E8E93]">IVA inclusa · nessun vincolo</p>
            <p className="text-[11px] text-[#8E8E93] pt-1">Disdici in 1 clic quando vuoi</p>
          </div>
        </div>

        {/* Ask-a-Parent Primary Funnel */}
        <div className="space-y-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[48px] px-5 py-3 rounded-full bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Chiedi a un genitore su WhatsApp</span>
          </a>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyParentLink()}
              className="min-h-[44px] px-4 py-2.5 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Link copiato' : 'Copia il link per i genitori'}</span>
            </button>

            <Link
              href={shareUrl.replace(/^https?:\/\/[^/]+/, '')}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#141518] hover:bg-[#1C1E24] border border-white/[0.1] text-xs font-semibold text-[#F5F5F7] flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>Attiva tu direttamente</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <p className="text-[11px] text-[#8E8E93] flex items-center gap-2 pt-1 border-t border-white/[0.06]">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            Quantaly School resta gratuito per sempre per chat, aule Meet e Comfort Visivo.
          </span>
        </p>
      </div>
    </div>
  );
}
