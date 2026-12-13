'use client';

import React from 'react';
import { LayoutDashboard, FileText, Video, Lock, Menu } from 'lucide-react';
import type { AppTabId } from '@/types';

interface MobileBottomNavProps {
  activeTab: AppTabId;
  onSelectTab: (tab: AppTabId) => void;
  onOpenMenu: () => void;
}

const PRIMARY_MOBILE_TABS: Array<{
  id: AppTabId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'workspace', label: 'Hub', icon: FileText },
  { id: 'meet', label: 'Aula', icon: Video },
  { id: 'chat', label: 'Chat', icon: Lock },
];

/**
 * Thumb-zone bottom navigation bar strictly for smartphones & tablets (< lg).
 * Provides >= 44px touch targets and iOS safe-area bottom inset padding.
 */
export default function MobileBottomNav({
  activeTab,
  onSelectTab,
  onOpenMenu,
}: MobileBottomNavProps) {
  const isSecondaryTab = !PRIMARY_MOBILE_TABS.some((t) => t.id === activeTab);

  return (
    <nav
      aria-label="Navigazione rapida mobile"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#050506]/95 backdrop-blur-md border-t border-[#1E2026] pb-safe"
    >
      <div className="grid grid-cols-5 items-center px-1 py-1">
        {PRIMARY_MOBILE_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
                active ? 'text-[#FF6B2B]' : 'text-[#9A9DA6] hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold leading-none">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
            isSecondaryTab ? 'text-[#FF6B2B]' : 'text-[#9A9DA6] hover:text-white'
          }`}
          aria-label="Apri menu completo"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] font-semibold leading-none">Menu</span>
        </button>
      </div>
    </nav>
  );
}
