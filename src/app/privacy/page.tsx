'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { APP_LOGO_PATH } from '@/config/defaults';
import { ToastProvider } from '@/context/ToastContext';
import LegalPolicyView from '@/components/features/legal/LegalPolicyView';

export default function PublicPrivacyPage() {
  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#000000] text-white">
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

            <Link
              href="/"
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#FF6B2B]" />
              <span>Torna all’app</span>
            </Link>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 pb-16">
          <LegalPolicyView />
        </main>
      </div>
    </ToastProvider>
  );
}
