'use client';

import React from 'react';
import { RefreshCw, Unplug } from 'lucide-react';

interface WorkspaceConnectBannerProps {
  connected: boolean;
  connecting: boolean;
  onConnect: () => Promise<boolean> | void;
  contextLabel?: string;
}

export default function WorkspaceConnectBanner({
  connected,
  connecting,
  onConnect,
  contextLabel = 'Classroom, Calendar, Tasks, Drive e Meet',
}: WorkspaceConnectBannerProps) {
  if (connected) return null;

  return (
    <div className="bg-[#0D0E10] border border-[#222429] rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3.5 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-[#1A120E] border border-[#FF6B2B]/35 flex items-center justify-center flex-shrink-0 text-[#FF6B2B]">
          <Unplug className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">
            Collega il tuo account Google Workspace
          </p>
          <p className="text-xs text-[#9A9DA6] mt-0.5 leading-relaxed">
            Per sicurezza il token Google resta solo in memoria durante la sessione. Autorizza
            l’accesso per caricare e sincronizzare {contextLabel}.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void onConnect()}
        disabled={connecting}
        className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#E5E7EB] text-[#050506] text-xs font-semibold flex items-center justify-center gap-2.5 flex-shrink-0 transition-colors disabled:opacity-60"
      >
        {connecting ? (
          <RefreshCw className="w-4 h-4 animate-spin text-[#050506]" />
        ) : (
          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
        )}
        <span>{connecting ? 'Connessione...' : 'Connetti Google Workspace'}</span>
      </button>
    </div>
  );
}
