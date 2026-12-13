'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Cookie, SlidersHorizontal, Check } from 'lucide-react';
import { legalService } from '@/services/legalService';

interface CookieConsentBannerProps {
  onOpenPolicyTab?: () => void;
}

/**
 * Discreet GDPR Cookie Consent Banner shown once until the user saves a choice.
 * Allows accepting all, keeping strictly essential cookies, or customizing preferences.
 */
export default function CookieConsentBanner({ onOpenPolicyTab }: CookieConsentBannerProps) {
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [preferences, setPreferences] = useState(true);
  const [workspace, setWorkspace] = useState(true);

  useEffect(() => {
    const existing = legalService.loadCookieConsent();
    if (!existing) {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const acceptAll = () => {
    legalService.saveCookieConsent({ preferences: true, workspace: true });
    setVisible(false);
  };

  const essentialOnly = () => {
    legalService.saveCookieConsent({ preferences: false, workspace: false });
    setVisible(false);
  };

  const saveCustom = () => {
    legalService.saveCookieConsent({ preferences, workspace });
    setVisible(false);
  };

  return (
    <aside
      role="dialog"
      aria-label="Preferenze Cookie e Privacy"
      className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:left-5 sm:right-auto sm:max-w-md z-40 bg-[#0D0E10]/95 backdrop-blur-md border border-[#262930] rounded-2xl p-4 shadow-2xl space-y-3"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#1A120E] border border-[#FF6B2B]/35 flex items-center justify-center text-[#FF6B2B] flex-shrink-0 mt-0.5">
          <Cookie className="w-4 h-4" />
        </div>
        <div className="min-w-0 space-y-1">
          <h3 className="font-display text-sm font-bold text-white">Privacy e Cookie su Quantaly</h3>
          <p className="text-xs text-[#9A9DA6] leading-relaxed">
            Usiamo cookie tecnici essenziali per autenticazione e modalità offline PWA, più preferenze
            BES/DSA locali. Nessun tracciamento pubblicitario.{' '}
            {onOpenPolicyTab ? (
              <button
                type="button"
                onClick={onOpenPolicyTab}
                className="text-[#FF6B2B] hover:underline font-medium"
              >
                Leggi l’informativa
              </button>
            ) : (
              <Link href="/privacy" className="text-[#FF6B2B] hover:underline font-medium">
                Leggi l’informativa
              </Link>
            )}
            .
          </p>
        </div>
      </div>

      {expanded && (
        <div className="space-y-2 pt-2 border-t border-[#1E2026] text-xs">
          <label className="flex items-center justify-between gap-2 text-[#9A9DA6]">
            <span>Tecnici essenziali & PWA (sempre attivi)</span>
            <input type="checkbox" checked disabled className="accent-[#FF6B2B]" />
          </label>
          <label className="flex items-center justify-between gap-2 text-[#CBD5E1] cursor-pointer">
            <span>Preferenze BES/DSA & Aurora Boreale</span>
            <input
              type="checkbox"
              checked={preferences}
              onChange={(e) => setPreferences(e.target.checked)}
              className="accent-[#FF6B2B]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-[#CBD5E1] cursor-pointer">
            <span>Sessione Google Workspace & Media</span>
            <input
              type="checkbox"
              checked={workspace}
              onChange={(e) => setWorkspace(e.target.checked)}
              className="accent-[#FF6B2B]"
            />
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={acceptAll}
          className="flex-1 min-h-[38px] px-3 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Accetta tutti</span>
        </button>

        <button
          type="button"
          onClick={essentialOnly}
          className="min-h-[38px] px-3 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-[#CBD5E1] transition-colors"
        >
          Solo essenziali
        </button>

        {expanded ? (
          <button
            type="button"
            onClick={saveCustom}
            className="min-h-[38px] px-3 py-2 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold transition-colors"
          >
            Salva scelte
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="min-h-[38px] px-2.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs text-[#9A9DA6] hover:text-white transition-colors"
            aria-label="Personalizza cookie"
            title="Personalizza preferenze"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </aside>
  );
}
