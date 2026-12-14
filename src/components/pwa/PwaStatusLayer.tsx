'use client';

import React from 'react';
import { WifiOff, RefreshCw, X } from 'lucide-react';
import { APP_LOGO_PATH } from '@/config/defaults';
import { usePwa } from '@/hooks/usePwa';

/**
 * Discreet global PWA status layer:
 * 1. Compact offline bar when connectivity drops.
 * 2. Non-disruptive opt-in update toast positioned cleanly above the mobile bottom bar,
 *    ensuring the page NEVER reloads unexpectedly while typing in Chat E2EE or Forms.
 */
export default function PwaStatusLayer() {
  const { isOnline, updateAvailable, applyUpdate, dismissUpdate } = usePwa();

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed top-0 inset-x-0 z-50 bg-[#1A120E] border-b border-[#FF6B2B]/40 px-4 py-2 text-center text-xs text-[#FDBA74] flex items-center justify-center gap-2 pt-safe"
        >
          <WifiOff className="w-3.5 h-3.5 text-[#FF6B2B] flex-shrink-0" />
          <span>
            Modalità offline attiva · Le modifiche si sincronizzeranno al ritorno della rete
          </span>
        </div>
      )}

      {updateAvailable && (
        <div
          role="status"
          aria-live="polite"
          className="q-card-elevated fixed bottom-20 lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-40 rounded-2xl p-3.5 shadow-2xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={APP_LOGO_PATH}
              alt="Quantaly"
              className="w-9 h-9 rounded-xl object-cover border border-white/[0.1] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F5F5F7]">Aggiornamento Quantaly pronto</p>
              <p className="text-[11px] text-[#9A9DA6] mt-0.5 leading-snug">
                Applica quando hai finito: nessun ricaricamento automatico.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={applyUpdate}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Aggiorna</span>
            </button>
            <button
              type="button"
              onClick={dismissUpdate}
              className="min-h-[36px] min-w-[36px] rounded-xl text-[#9A9DA6] hover:text-[#F5F5F7] hover:bg-white/[0.06] flex items-center justify-center transition-colors"
              aria-label="Chiudi avviso aggiornamento"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
