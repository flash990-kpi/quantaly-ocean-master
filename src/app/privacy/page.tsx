'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { APP_LOGO_PATH } from '@/config/defaults';
import { ToastProvider } from '@/context/ToastContext';
import LegalPolicyView from '@/components/features/legal/LegalPolicyView';
import CookieConsentBanner from '@/components/legal/CookieConsentBanner';
import { legalService } from '@/services/legalService';

export default function PublicPrivacyPage() {
  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#000000] text-white">
        <a
          href="#privacy-main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-white focus:text-[#050506] focus:text-xs focus:font-semibold"
        >
          Salta al contenuto principale
        </a>

        <header className="sticky top-0 z-20 bg-[#000000]/90 backdrop-blur-md border-b border-[#1E2026] pt-safe">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-2.5 min-w-0">
              <img
                src={APP_LOGO_PATH}
                alt="Quantaly"
                className="w-8 h-8 rounded-lg object-cover border border-[#222429]"
              />
              <span className="font-display text-base font-bold text-white">Quantaly</span>
            </Link>

            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                href="/docs"
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#262930] text-xs font-medium text-[#FF6B2B] hover:text-[#FF7E45] flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <span>Hub Documentazione</span>
              </Link>
              <Link
                href="/"
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#FF6B2B]" />
                <span>Torna all’app</span>
              </Link>
            </div>
          </div>
        </header>

        <main id="privacy-main" className="max-w-5xl mx-auto px-4 sm:px-6 py-8 pb-16">
          <LegalPolicyView />

          <footer className="mt-10 pt-5 border-t border-[#1E2026] flex flex-wrap items-center justify-between gap-3 text-xs text-[#9A9DA6]">
            <span>Quantaly v3.1 · Privacy, Cookie, Accessibilità (L. 4/2004) &amp; Trasparenza IA (Art. 50)</span>
            <div className="flex items-center gap-4">
              <Link href="/docs?track=legal" className="text-[#FF6B2B] hover:text-[#FF7E45] underline transition-colors">
                Fascicolo Legale Master v3.1
              </Link>
              <button
                type="button"
                onClick={() => legalService.openCookieConsentBanner()}
                className="underline hover:text-white transition-colors"
              >
                Rivedi le tue scelte sui cookie
              </button>
            </div>
          </footer>
        </main>

        <CookieConsentBanner />
      </div>
    </ToastProvider>
  );
}
