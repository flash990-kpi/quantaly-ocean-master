'use client';

import Link from 'next/link';
import { WifiOff, RefreshCw, Home } from 'lucide-react';
import AuroraBackdrop from '@/components/ui/AuroraBackdrop';

export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-[#000000] text-white flex items-center justify-center p-6">
      <div className="relative overflow-hidden max-w-md w-full bg-[#0D0E10] border border-[#222429] rounded-2xl p-8 text-center space-y-6">
        <AuroraBackdrop variant="hero" />

        <div className="relative z-10 space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#1A120E] border border-[#FF6B2B]/35 flex items-center justify-center text-[#FF6B2B]">
            <WifiOff className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-white">Sei offline</h1>
            <p className="text-sm text-[#9A9DA6] leading-relaxed">
              Nessuna connessione internet rilevata. Le tue preferenze BES/DSA e Aurora Boreale
              restano salvate sul dispositivo: riconnettiti per sincronizzare Google Workspace,
              Chat E2EE e Marketplace.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Riprova ora</span>
            </button>
            <Link
              href="/"
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <Home className="w-4 h-4 text-[#FF6B2B]" />
              <span>Home</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
