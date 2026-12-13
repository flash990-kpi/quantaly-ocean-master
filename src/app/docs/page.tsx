import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { APP_LOGO_PATH } from '@/config/defaults';
import { ToastProvider } from '@/context/ToastContext';
import DocumentationHubView from '@/components/features/docs/DocumentationHubView';
import type { PitchDocType } from '@/lib/pitchPdfGenerator';

export const metadata: Metadata = {
  title: 'Hub Documentazione — Quantaly (Tecnica, Consumer & Legale)',
  description:
    'Archivio ufficiale unificato Quantaly: Documentazione Tecnica per sviluppatori, Guida Consumer per famiglie e scuole, Fascicolo Legale-Tecnico Master v3.1 per avvocati e DPO.',
};

interface DocsPageProps {
  searchParams: Promise<{ track?: string }>;
}

export default async function DocsPage({ searchParams }: DocsPageProps) {
  const params = await searchParams;
  const rawTrack = params?.track;
  const initialTrack: PitchDocType =
    rawTrack === 'technical' || rawTrack === 'consumer' || rawTrack === 'legal'
      ? rawTrack
      : 'legal';

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#000000] text-white print:bg-white print:text-black">
        {/* 3-Zone Institutional Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#050506]/95 backdrop-blur-md border-b border-[#1E2026] print:hidden">
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
            {/* Left: Brand Lockup */}
            <Link href="/" className="flex items-center gap-3 min-w-0">
              <img
                src={APP_LOGO_PATH}
                alt="Quantaly"
                className="w-8 h-8 rounded-lg object-cover border border-[#222429] flex-shrink-0"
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

            {/* Center: Quick Track Links */}
            <nav
              aria-label="Sezioni documentazione"
              className="hidden md:flex items-center gap-6 text-xs font-medium text-[#9A9DA6]"
            >
              <Link
                href="/docs?track=technical"
                className={`hover:text-white transition-colors whitespace-nowrap ${
                  initialTrack === 'technical' ? 'text-white font-semibold' : ''
                }`}
              >
                Tecnica
              </Link>
              <Link
                href="/docs?track=consumer"
                className={`hover:text-white transition-colors whitespace-nowrap ${
                  initialTrack === 'consumer' ? 'text-white font-semibold' : ''
                }`}
              >
                Consumer & Scuole
              </Link>
              <Link
                href="/docs?track=legal"
                className={`hover:text-white transition-colors whitespace-nowrap ${
                  initialTrack === 'legal' ? 'text-white font-semibold' : ''
                }`}
              >
                Legale & DPO
              </Link>
            </nav>

            {/* Right: Compact Utility Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/privacy"
                className="hidden sm:inline-flex min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-xs font-medium text-[#CBD5E1] hover:text-white items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#FF6B2B]" />
                <span>Privacy</span>
              </Link>
              <Link
                href="/"
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>App Quantaly</span>
              </Link>
            </div>
          </div>
        </header>

        <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 print:p-0">
          <DocumentationHubView initialTrack={initialTrack} standalone />
        </main>
      </div>
    </ToastProvider>
  );
}
