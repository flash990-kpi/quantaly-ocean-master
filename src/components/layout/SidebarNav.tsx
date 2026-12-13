'use client';

import React, { useState } from 'react';
import { APP_NAV_ITEMS, NAV_SECTIONS } from '@/config/navigation';
import { APP_LOGO_PATH } from '@/config/defaults';
import type { AppTabId, UserProfile } from '@/types';
import { LogOut, X, Copy, Check } from 'lucide-react';

interface SidebarNavProps {
  user: UserProfile;
  activeTab: AppTabId;
  onSelectTab: (tab: AppTabId) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function SidebarNav({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const [copiedCode, setCopiedCode] = useState(false);

  const roleLabel =
    user.role === 'teacher' ? 'Docente' : user.role === 'headmaster' ? 'Dirigente' : 'Studente';

  const handleNavClick = (id: AppTabId) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const handleCopyUserCode = async () => {
    try {
      await navigator.clipboard.writeText(user.userCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#050506] border-r border-[#1E2026] w-[256px] pt-safe pb-safe">
      {/* Brand Lockup */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#1E2026] flex-shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="flex items-center gap-3 text-left"
        >
          <img
            src={APP_LOGO_PATH}
            alt="Quantaly"
            className="w-8 h-8 rounded-lg object-cover border border-[#222429]"
          />
          <div>
            <span className="font-display text-base font-bold text-white block leading-none">
              Quantaly
            </span>
            <span className="text-[11px] text-[#6B6E77] block mt-0.5 truncate max-w-[144px]">
              {user.schoolName}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden min-h-[38px] min-w-[38px] p-1.5 rounded-md text-[#9A9DA6] hover:text-white hover:bg-[#141518] flex items-center justify-center transition-colors"
          aria-label="Chiudi menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav
        aria-label="Navigazione principale"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-6"
      >
        {NAV_SECTIONS.map((section) => {
          const items = APP_NAV_ITEMS.filter((item) => item.section === section.id);
          return (
            <div key={section.id} className="space-y-1">
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6B6E77]">
                {section.label}
              </p>
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full min-h-[40px] flex items-center gap-3 px-2.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#141518] text-white border border-[#262930]'
                        : 'text-[#9A9DA6] hover:text-white hover:bg-[#0D0E10] border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 flex-shrink-0 ${
                        isActive ? 'text-[#FF6B2B]' : 'text-[#6B6E77]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Account Footer + Permanent Immutable User Code */}
      <div className="p-3 border-t border-[#1E2026] space-y-2 flex-shrink-0">
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0D0E10] border border-[#1E2026]">
          <div className="min-w-0">
            <span className="text-[10px] uppercase tracking-wider text-[#6B6E77] block">
              Codice Personale
            </span>
            <span className="font-mono text-xs font-semibold text-[#FF6B2B] tracking-wide">
              {user.userCode}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyUserCode()}
            title="Copia il tuo codice permanente"
            aria-label="Copia il tuo codice permanente"
            className="p-1.5 rounded-md text-[#9A9DA6] hover:text-white hover:bg-[#141518] transition-colors"
          >
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-2 py-2 rounded-xl bg-[#0D0E10] border border-[#1E2026]">
          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-[#141518] border border-[#222429] flex items-center justify-center text-xs font-bold text-[#FF6B2B] flex-shrink-0 overflow-hidden">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                user.displayName.charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user.displayName}</p>
              <p className="text-[11px] text-[#6B6E77] truncate">{roleLabel}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onLogout}
            title="Esci dall'account"
            aria-label="Esci dall'account"
            className="p-1.5 rounded-md text-[#6B6E77] hover:text-rose-400 hover:bg-[#141518] transition-colors flex-shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-30">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/80"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
