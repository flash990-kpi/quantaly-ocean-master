'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Cookie, SlidersHorizontal, Check, X } from 'lucide-react';
import { legalService } from '@/services/legalService';

interface CookieConsentBannerProps {
  onOpenPolicyTab?: () => void;
}

/**
 * Garante Cookie Guidelines (Provv. n. 231/2021, Par. 6.2 & 7.1) & GDPR Art. 7(3) / Art. 25(2):
 * - Optional toggles strictly default to FALSE (pure opt-in, zero pre-ticked boxes).
 * - Top-right "X" button closes banner keeping strictly technical defaults, with explicit notice.
 * - "Solo essenziali" and "Accetta tutti" have identical width, height, font weight, and contrast.
 * - 6-month (180-day) non-reiteration window; reopenable anytime via "Rivedi scelte cookie".
 */
export default function CookieConsentBanner({ onOpenPolicyTab }: CookieConsentBannerProps) {
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // Pure Opt-In by default (Art. 25(2) GDPR & Garante Par. 7.1)
  const [preferences, setPreferences] = useState(false);
  const [workspace, setWorkspace] = useState(false);

  useEffect(() => {
    const existing = legalService.loadCookieConsent();
    if (!existing) {
      setVisible(true);
    }

    const handleReopen = () => {
      const saved = legalService.loadCookieConsent();
      setPreferences(Boolean(saved?.preferences));
      setWorkspace(Boolean(saved?.workspace));
      setExpanded(true);
      setVisible(true);
    };

    window.addEventListener('quantaly:open-cookie-banner', handleReopen);
    return () => {
      window.removeEventListener('quantaly:open-cookie-banner', handleReopen);
    };
  }, []);

  if (!visible) return null;

  const acceptAll = () => {
    legalService.saveCookieConsent({ preferences: true, workspace: true });
    setPreferences(true);
    setWorkspace(true);
    setVisible(false);
  };

  const essentialOnly = () => {
    legalService.saveCookieConsent({ preferences: false, workspace: false });
    setPreferences(false);
    setWorkspace(false);
    setVisible(false);
  };

  const saveCustom = () => {
    legalService.saveCookieConsent({ preferences, workspace });
    setVisible(false);
  };

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-labelledby="quantaly-cookie-banner-title"
      className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:left-5 sm:right-auto sm:max-w-lg z-40 bg-[#0D0E10]/98 backdrop-blur-md border border-[#262930] rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#1A120E] border border-[#FF6B2B]/35 flex items-center justify-center text-[#FF6B2B] flex-shrink-0 mt-0.5">
            <Cookie className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 id="quantaly-cookie-banner-title" className="font-display text-sm font-bold text-white">
              Privacy e Cookie su Quantaly
            </h3>
            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              Usiamo cookie tecnici e archiviazione locale essenziali per autenticazione, sicurezza
              E2EE e modalità offline PWA. Nessun tracciamento pubblicitario o profilazione.
            </p>
            <p className="text-[11px] text-[#9A9DA6] leading-relaxed">
              Chiudendo questo banner con la <strong className="text-white">X</strong> mantieni
              attivi solo i cookie tecnici essenziali (impostazioni predefinite per 6 mesi).{' '}
              {onOpenPolicyTab ? (
                <button
                  type="button"
                  onClick={onOpenPolicyTab}
                  className="text-[#FF6B2B] hover:underline font-medium"
                >
                  Leggi l’informativa completa
                </button>
              ) : (
                <Link href="/privacy" className="text-[#FF6B2B] hover:underline font-medium">
                  Leggi l’informativa completa
                </Link>
              )}
              .
            </p>
          </div>
        </div>

        {/* Garante Provv. 231/2021 Par. 7.1(i): Top-right X keeps strictly technical defaults */}
        <button
          type="button"
          onClick={essentialOnly}
          aria-label="Chiudi mantenendo solo i cookie tecnici essenziali"
          title="Chiudi mantenendo solo i cookie tecnici essenziali"
          className="p-1.5 rounded-lg bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[#CBD5E1] hover:text-white transition-colors flex-shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {expanded && (
        <div className="space-y-2.5 pt-2.5 border-t border-[#1E2026] text-xs">
          <label className="flex items-center justify-between gap-2 text-[#9A9DA6]">
            <span>Tecnici essenziali, sicurezza E2EE & PWA (sempre attivi)</span>
            <input
              type="checkbox"
              checked
              disabled
              aria-label="Cookie tecnici essenziali sempre attivi"
              className="w-4 h-4 accent-[#FF6B2B]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-[#E5E7EB] cursor-pointer">
            <span>Preferenze visive locali (tipografia adattiva & Aurora)</span>
            <input
              type="checkbox"
              checked={preferences}
              onChange={(e) => setPreferences(e.target.checked)}
              className="w-4 h-4 accent-[#FF6B2B]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-[#E5E7EB] cursor-pointer">
            <span>Integrazione facoltativa Google Workspace (sessione client)</span>
            <input
              type="checkbox"
              checked={workspace}
              onChange={(e) => setWorkspace(e.target.checked)}
              className="w-4 h-4 accent-[#FF6B2B]"
            />
          </label>
        </div>
      )}

      {/* Garante Par. 7.1: Strictly equal visual size, weight, and prominence for Reject vs Accept */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={essentialOnly}
          className="min-h-[42px] px-3 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
        >
          <span>Solo essenziali</span>
        </button>

        <button
          type="button"
          onClick={acceptAll}
          className="min-h-[42px] px-3 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Accetta tutti</span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        {expanded ? (
          <button
            type="button"
            onClick={saveCustom}
            className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold transition-colors"
          >
            Salva scelte personalizzate
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#E5E7EB] hover:text-white flex items-center justify-center gap-1.5 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF6B2B]" />
            <span>Personalizza preferenze per categoria</span>
          </button>
        )}
      </div>
    </aside>
  );
}
