'use client';

import React, { useState } from 'react';
import { Bell, Coins, Menu, Search, RefreshCw, CheckCircle2 } from 'lucide-react';
import { getNavItem } from '@/config/navigation';
import PwaInstallButton from '@/components/pwa/PwaInstallButton';
import type { AppTabId, QuantalyNotification, UserProfile } from '@/types';

interface AppHeaderProps {
  user: UserProfile;
  activeTab: AppTabId;
  notifications: QuantalyNotification[];
  workspaceConnected: boolean;
  isConnectingWorkspace: boolean;
  onConnectWorkspace: () => Promise<boolean> | void;
  onMarkNotificationRead: (id: string) => void;
  onOpenSearch: () => void;
  onOpenMobileMenu: () => void;
  onOpenMarketplaceLedger: () => void;
}

export default function AppHeader({
  user,
  activeTab,
  notifications,
  workspaceConnected,
  isConnectingWorkspace,
  onConnectWorkspace,
  onMarkNotificationRead,
  onOpenSearch,
  onOpenMobileMenu,
  onOpenMarketplaceLedger,
}: AppHeaderProps) {
  const [showNotifs, setShowNotifs] = useState(false);
  const currentNav = getNavItem(activeTab);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <header className="sticky top-0 z-20 min-h-[64px] bg-[#000000]/95 backdrop-blur-md border-b border-[#1E2026] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 pt-safe">
      {/* Left: Mobile Trigger + Active Section Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden min-h-[40px] min-w-[40px] p-2 rounded-xl bg-[#0D0E10] border border-[#222429] text-[#CBD5E1] hover:text-white flex items-center justify-center transition-colors flex-shrink-0"
          aria-label="Apri menu di navigazione"
        >
          <Menu className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h1 className="font-display text-base sm:text-lg font-bold text-white truncate leading-tight">
            {currentNav.label}
          </h1>
          <p className="text-xs text-[#6B6E77] truncate hidden sm:block">{currentNav.subtitle}</p>
        </div>
      </div>

      {/* Right: PWA Install, Workspace Status, $QNT Balance, Search, Notifications */}
      <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
        <PwaInstallButton compact />

        {workspaceConnected ? (
          <div className="hidden md:flex items-center gap-1.5 text-xs text-emerald-400 px-2.5 py-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Workspace attivo</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void onConnectWorkspace()}
            disabled={isConnectingWorkspace}
            className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-xs font-medium text-white transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#FF6B2B] ${isConnectingWorkspace ? 'animate-spin' : ''}`}
            />
            <span>{isConnectingWorkspace ? 'Connessione...' : 'Connetti Google'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenMarketplaceLedger}
          title="Saldo $QNT e registro transazioni"
          className="min-h-[38px] flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-xs font-semibold text-[#FF6B2B] tabular-nums transition-colors"
        >
          <Coins className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{user.qntTokens.toLocaleString('it-IT')}</span>
          <span className="hidden xs:inline">$QNT</span>
        </button>

        <button
          type="button"
          onClick={onOpenSearch}
          title="Cerca utenti"
          aria-label="Cerca utenti"
          className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-[#9A9DA6] hover:text-white flex items-center justify-center transition-colors"
        >
          <Search className="w-4 h-4" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowNotifs((prev) => !prev)}
            title="Notifiche"
            aria-label="Notifiche"
            className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-[#9A9DA6] hover:text-white flex items-center justify-center transition-colors relative"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded bg-[#FF6B2B] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {showNotifs && (
            <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] bg-[#0D0E10] border border-[#222429] rounded-2xl shadow-2xl overflow-hidden z-40">
              <div className="px-4 py-3 border-b border-[#1E2026] flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Notifiche</span>
                <span className="text-xs text-[#6B6E77] tabular-nums">
                  {unreadCount} non lette
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#1E2026]">
                {notifications.length === 0 ? (
                  <p className="text-xs text-[#6B6E77] text-center py-8 px-4">
                    Nessuna notifica recente.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onMarkNotificationRead(n.id)}
                      className={`w-full text-left px-4 py-3 hover:bg-[#141518] transition-colors ${
                        n.read ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">{n.title}</span>
                        <span className="text-[11px] text-[#6B6E77] tabular-nums flex-shrink-0">
                          {n.timestamp}
                        </span>
                      </div>
                      <p className="text-xs text-[#9A9DA6] mt-0.5 leading-snug">{n.body}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
