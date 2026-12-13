'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Coins,
  Menu,
  Search,
  RefreshCw,
  CheckCircle2,
  Send,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import { getNavItem } from '@/config/navigation';
import { APP_LOGO_PATH } from '@/config/defaults';
import { useThemeAppearance } from '@/lib/theme';
import { useAuroraConfig } from '@/components/ui/AuroraBackdrop';
import {
  getNotificationPermission,
  requestNotificationPermission,
  type NotificationPermissionState,
} from '@/lib/notifications';
import PwaInstallButton from '@/components/pwa/PwaInstallButton';
import type { AppTabId, NotificationType, QuantalyNotification, UserProfile } from '@/types';

interface AppHeaderProps {
  user: UserProfile;
  activeTab: AppTabId;
  notifications: QuantalyNotification[];
  workspaceConnected: boolean;
  isConnectingWorkspace: boolean;
  onConnectWorkspace: () => Promise<boolean> | void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onSelectNotification?: (notif: QuantalyNotification) => void;
  onSendTestNotification?: () => void;
  onOpenSearch: () => void;
  onOpenMobileMenu: () => void;
  onOpenMarketplaceLedger: () => void;
}

const NOTIF_TYPE_LABELS: Record<NotificationType, string> = {
  message: 'Messaggio',
  quiz: 'Nuovo Quiz',
  call: 'Riunione Meet',
  invite: 'Invito',
  login: 'Accesso',
  reward: 'Premio $QNT',
  calendar: 'Workspace',
  task: 'Attività',
};

export default function AppHeader({
  user,
  activeTab,
  notifications,
  workspaceConnected,
  isConnectingWorkspace,
  onConnectWorkspace,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onSelectNotification,
  onSendTestNotification,
  onOpenSearch,
  onOpenMobileMenu,
  onOpenMarketplaceLedger,
}: AppHeaderProps) {
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>('default');
  const { isDaylight, toggleTheme } = useThemeAppearance();
  const { config: auroraConfig, toggleScope: toggleAuroraScope } = useAuroraConfig();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const currentNav = getNavItem(activeTab);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const isFullSiteAurora = auroraConfig.enabled && auroraConfig.scope === 'full-site';

  useEffect(() => {
    setNotifPerm(getNotificationPermission());
  }, [showNotifs]);

  useEffect(() => {
    if (!showNotifs) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowNotifs(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowNotifs(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showNotifs]);

  const handleEnableOsNotifications = async () => {
    const result = await requestNotificationPermission();
    setNotifPerm(result);
    if (result === 'granted') {
      onSendTestNotification?.();
    }
  };

  return (
    <header className="q-header-surface sticky top-0 z-20 min-h-[64px] bg-[#000000]/95 backdrop-blur-md border-b border-[#1E2026] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 pt-safe">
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
          onClick={toggleTheme}
          title={
            isDaylight
              ? 'Passa a Obsidian Dark (tema scuro)'
              : 'Passa a Daylight / Carta (tema chiaro)'
          }
          aria-label={
            isDaylight
              ? 'Passa a tema scuro Obsidian Dark'
              : 'Passa a tema chiaro Daylight Carta'
          }
          className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-[#9A9DA6] hover:text-white flex items-center justify-center transition-colors"
        >
          {isDaylight ? (
            <Moon className="w-4 h-4 text-[#FF6B2B]" />
          ) : (
            <Sun className="w-4 h-4 text-amber-400" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            toggleAuroraScope();
          }}
          title={
            isFullSiteAurora
              ? 'Aurora su tutto lo sfondo attiva · clicca per limitarla alle card'
              : 'Estendi Aurora Boreale su tutto lo sfondo del sito'
          }
          aria-label={
            isFullSiteAurora
              ? 'Limita Aurora Boreale alle card'
              : 'Estendi Aurora Boreale su tutto lo sfondo'
          }
          className={`hidden sm:flex min-h-[38px] min-w-[38px] p-2 rounded-xl border items-center justify-center transition-colors ${
            isFullSiteAurora
              ? 'bg-[#1A120E] border-[#FF6B2B]/50 text-[#FF6B2B]'
              : 'bg-[#0D0E10] hover:bg-[#141518] border-[#222429] text-[#9A9DA6] hover:text-white'
          }`}
        >
          <Sparkles className="w-4 h-4" />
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

        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setShowNotifs((prev) => !prev)}
            title="Centro Notifiche"
            aria-label="Centro Notifiche"
            aria-expanded={showNotifs}
            className="min-h-[38px] min-w-[38px] p-2 rounded-xl bg-[#0D0E10] hover:bg-[#141518] border border-[#222429] text-[#9A9DA6] hover:text-white flex items-center justify-center transition-colors relative"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded bg-[#FF6B2B] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifs && (
            <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] bg-[#0D0E10] border border-[#222429] rounded-2xl shadow-2xl overflow-hidden z-40">
              <div className="px-4 py-3 border-b border-[#1E2026] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={APP_LOGO_PATH}
                    alt="Quantaly"
                    className="w-5 h-5 rounded-md object-contain flex-shrink-0"
                  />
                  <span className="text-xs font-semibold text-white truncate">Notifiche</span>
                  <span className="text-[11px] text-[#6B6E77] tabular-nums">
                    ({unreadCount} non lette)
                  </span>
                </div>
                {unreadCount > 0 && onMarkAllNotificationsRead && (
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF6B2B] hover:text-[#FF7E45] transition-colors flex-shrink-0"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Tutte lette</span>
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-[#1E2026]">
                {notifications.length === 0 ? (
                  <p className="text-xs text-[#6B6E77] text-center py-8 px-4">
                    Nessuna notifica recente. Ti avviseremo appena arrivano messaggi, quiz o inviti a
                    riunioni.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (onSelectNotification) {
                          onSelectNotification(n);
                        } else {
                          onMarkNotificationRead(n.id);
                        }
                        setShowNotifs(false);
                      }}
                      className={`w-full text-left px-4 py-3 hover:bg-[#141518] transition-colors flex items-start gap-3 ${
                        n.read ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="w-8 h-8 rounded-xl bg-[#050506] border border-[#222429] p-1 flex items-center justify-center flex-shrink-0 relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={n.icon || APP_LOGO_PATH}
                          alt="Quantaly"
                          className="w-full h-full object-contain rounded-md"
                        />
                        {!n.read && (
                          <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#FF6B2B]" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white truncate">
                            {n.title}
                          </span>
                          <span className="text-[11px] text-[#6B6E77] tabular-nums flex-shrink-0">
                            {n.timestamp}
                          </span>
                        </div>
                        <p className="text-xs text-[#9A9DA6] mt-0.5 leading-snug">{n.body}</p>
                        <span className="inline-block mt-1 text-[10px] font-medium uppercase tracking-wider text-[#FF6B2B]">
                          {NOTIF_TYPE_LABELS[n.type] || 'Quantaly'}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Device Notification Permission & Test Footer */}
              <div className="px-3.5 py-2.5 border-t border-[#1E2026] bg-[#08090B] flex items-center justify-between gap-2">
                {notifPerm === 'default' ? (
                  <button
                    type="button"
                    onClick={() => void handleEnableOsNotifications()}
                    className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FF6B2B] hover:bg-[#FF7E45] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>Attiva notifiche sul dispositivo</span>
                  </button>
                ) : notifPerm === 'granted' ? (
                  <>
                    <span className="text-[11px] text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>Notifiche dispositivo attive</span>
                    </span>
                    {onSendTestNotification && (
                      <button
                        type="button"
                        onClick={() => onSendTestNotification()}
                        className="px-2.5 py-1 rounded-lg bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[11px] font-medium text-white inline-flex items-center gap-1 transition-colors flex-shrink-0"
                      >
                        <Send className="w-3 h-3 text-[#FF6B2B]" />
                        <span>Prova</span>
                      </button>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-[11px] text-[#9A9DA6] leading-tight">
                      {notifPerm === 'denied'
                        ? 'Notifiche browser bloccate · avvisi in-app attivi'
                        : 'Avvisi in-app attivi su questo browser'}
                    </span>
                    {onSendTestNotification && (
                      <button
                        type="button"
                        onClick={() => onSendTestNotification()}
                        className="px-2.5 py-1 rounded-lg bg-[#141518] hover:bg-[#1C1E24] border border-[#262930] text-[11px] font-medium text-white flex-shrink-0"
                      >
                        Prova
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
