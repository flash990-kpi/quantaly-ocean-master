'use client';

import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import { usePwa } from '@/hooks/usePwa';

interface PwaInstallButtonProps {
  compact?: boolean;
  className?: string;
}

/**
 * Adaptive PWA Install Button:
 * - Auto-hides when already installed in standalone mode.
 * - Triggers native beforeinstallprompt on Android / Chrome / Edge Desktop.
 * - Opens a clean Safari bottom sheet on iOS with step-by-step instructions.
 */
export default function PwaInstallButton({ compact = false, className = '' }: PwaInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePwa();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await promptInstall();
    } else if (isIOS) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1A120E] hover:bg-[#241812] border border-[#FF6B2B]/40 text-[#FF6B2B] text-xs font-semibold flex items-center gap-1.5 transition-colors flex-shrink-0 ${className}`}
        title="Installa Quantaly come App sul tuo dispositivo"
      >
        {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        <span>{compact ? 'Installa' : 'Installa App'}</span>
      </button>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Installa Quantaly su iPhone o iPad"
        >
          <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl pb-safe">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#1E2026]">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-[#FF6B2B]" />
                <h3 className="font-display text-base font-bold text-white">
                  Installa Quantaly su iOS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="p-2 rounded-lg text-[#9A9DA6] hover:text-white"
                aria-label="Chiudi guida installazione"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-[#CBD5E1]">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-xs font-bold text-[#FF6B2B] flex-shrink-0">
                  1
                </span>
                <span className="leading-relaxed">
                  Tocca il pulsante <strong className="text-white inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 text-[#FF6B2B]" /> Condividi</strong> nella barra di Safari.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-xs font-bold text-[#FF6B2B] flex-shrink-0">
                  2
                </span>
                <span className="leading-relaxed">
                  Scorri e scegli <strong className="text-white inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 text-[#FF6B2B]" /> Aggiungi alla schermata Home</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-[#141518] border border-[#262930] flex items-center justify-center text-xs font-bold text-[#FF6B2B] flex-shrink-0">
                  3
                </span>
                <span className="leading-relaxed">
                  Tocca <strong className="text-white">Aggiungi</strong> per avviare Quantaly a schermo intero come app nativa.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors"
            >
              Ho capito
            </button>
          </div>
        </div>
      )}
    </>
  );
}
