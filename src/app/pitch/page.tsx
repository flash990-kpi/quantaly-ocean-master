'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { APP_LOGO_PATH } from '@/config/defaults';
import { ToastProvider } from '@/context/ToastContext';
import DocumentationHubView from '@/components/features/docs/DocumentationHubView';

export default function PublicPitchPage() {
  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#000000] text-white print:bg-white print:text-black">
        <header className="sticky top-0 z-20 bg-[#050506]/95 backdrop-blur-md border-b border-[#1E2026] pt-safe print:hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-2.5 min-w-0">
              <img
                src={APP_LOGO_PATH}
                alt="Quantaly"
                className="w-8 h-8 rounded-lg object-cover border border-[#222429]"
              />
              <div className="min-w-0">
                <span className="font-display text-sm font-bold text-white block leading-none">
                  Quantaly
                </span>
                <span className="text-[11px] text-[#9A9DA6] block mt-0.5 truncate">
                  Hub Documentazione
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                href="/privacy"
                className="hidden sm:inline-flex min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-xs font-medium text-[#CBD5E1] hover:text-white items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#FF6B2B]" />
                <span>Privacy & Cookie</span>
              </Link>
              <Link
                href="/"
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Torna all’app</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-16 print:p-0">
          <DocumentationHubView initialTrack="consumer" standalone />
        </main>
      </div>
    </ToastProvider>
  );
}
