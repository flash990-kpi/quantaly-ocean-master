'use client';

import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePwa } from '@/hooks/usePwa';
import PwaInstallSheet from '@/components/pwa/PwaInstallSheet';

interface PwaInstallButtonProps {
  compact?: boolean;
  variant?: 'default' | 'footer-link';
  className?: string;
}

/**
 * Adaptive Quantaly PWA Install Trigger:
 * - Auto-hides when already running in installed standalone mode.
 * - Opens the bespoke Quantaly Install Sheet on every platform (1-click native prompt on
 *   Chrome/Edge/Android when available, plus tailored visual steps on iOS Safari, macOS Safari,
 *   and desktop browsers).
 */
export default function PwaInstallButton({
  compact = false,
  variant = 'default',
  className = '',
}: PwaInstallButtonProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    platform,
    platformLabel,
    installState,
    promptInstall,
  } = usePwa();
  const [sheetOpen, setSheetOpen] = useState(false);

  if (isInstalled) return null;

  return (
    <>
      {variant === 'footer-link' ? (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className={`text-left text-[#8E8E93] hover:text-[#F5F5F7] transition-colors inline-flex items-center gap-1.5 ${className}`}
        >
          <Download className="w-3.5 h-3.5 text-[#FF6B2B] shrink-0" />
          <span>Installa l’App Quantaly</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className={`min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1A120E] hover:bg-[#241812] border border-[#FF6B2B]/40 text-[#FF6B2B] text-xs font-semibold flex items-center gap-1.5 transition-colors flex-shrink-0 whitespace-nowrap ${className}`}
          title={`Installa Quantaly su ${platformLabel}`}
        >
          {isIOS ? (
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Download className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{compact ? 'Installa' : 'Installa App'}</span>
        </button>
      )}

      <PwaInstallSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        platform={platform}
        platformLabel={platformLabel}
        installState={installState}
        onConfirmInstall={promptInstall}
      />
    </>
  );
}
