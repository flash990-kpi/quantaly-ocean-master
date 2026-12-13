'use client';

import React from 'react';
import { Smartphone } from 'lucide-react';
import type {
  AppTabId,
  MarketplaceItem,
  NewMarketplaceItemInput,
  QuantalyNotification,
  UserProfile,
} from '@/types';
import { APP_VERSION } from '@/config/defaults';
import { useScreenSize } from '@/hooks/useScreenSize';
import AppHeader from './AppHeader';
import UserSearchModal from '@/components/modals/UserSearchModal';

import DashboardView from '@/components/features/dashboard/DashboardView';
import WorkspaceView from '@/components/features/workspace/WorkspaceView';
import MeetView from '@/components/features/meet/MeetView';
import CalendarView from '@/components/features/calendar/CalendarView';
import FormsView from '@/components/features/forms/FormsView';
import CommunityView from '@/components/features/community/CommunityView';
import AccessibilitySettingsView from '@/components/features/accessibility/AccessibilitySettingsView';
import MarketplaceView from '@/components/features/marketplace/MarketplaceView';
import QuizzesView from '@/components/features/quizzes/QuizzesView';
import AwardsView from '@/components/features/awards/AwardsView';
import ProfileSettings from '@/components/features/profile/ProfileSettings';

interface AppShellProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
  activeTab: AppTabId;
  setActiveTab: (tab: AppTabId) => void;
  notifications: QuantalyNotification[];
  onMarkNotificationRead: (id: string) => void;
  marketplaceItems: MarketplaceItem[];
  onRewardTokens: (amount: number, reason: string) => void;
  onBuyMarketplaceItem: (item: MarketplaceItem) => void;
  onPublishMarketplaceItem: (newItem: NewMarketplaceItemInput) => void;
  onSendInvite: (targetEmail: string, targetName: string) => void;
  onLogout: () => void;
  showSearchModal: boolean;
  setShowSearchModal: (open: boolean) => void;
  showIosPwaNotice: boolean;
  setShowIosPwaNotice: (open: boolean) => void;
}

export default function AppShell({
  user,
  onUpdateUser,
  activeTab,
  setActiveTab,
  notifications,
  onMarkNotificationRead,
  marketplaceItems,
  onRewardTokens,
  onBuyMarketplaceItem,
  onPublishMarketplaceItem,
  onSendInvite,
  onLogout,
  showSearchModal,
  setShowSearchModal,
  showIosPwaNotice,
  setShowIosPwaNotice,
}: AppShellProps) {
  const screenSize = useScreenSize();
  const neuro = user.neuroSettings;

  // Apply user accessibility / neuroSettings globally to the active DOM shell
  const contrastClass =
    neuro?.contrastMode === 'high-contrast'
      ? 'high-contrast-mode'
      : neuro?.contrastMode === 'sepia'
        ? 'sepia-mode'
        : neuro?.contrastMode === 'monochrome'
          ? 'grayscale'
          : '';

  const dyslexicClass = neuro?.dyslexicFont ? 'font-dyslexic' : '';

  const neuroInlineStyle: React.CSSProperties = {
    ...(neuro?.letterSpacing ? { letterSpacing: `${neuro.letterSpacing}px` } : {}),
    ...(neuro?.lineHeight ? { lineHeight: neuro.lineHeight } : {}),
  };

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardView user={user} onRewardTokens={onRewardTokens} />;
      case 'workspace':
        return <WorkspaceView user={user} onRewardTokens={onRewardTokens} />;
      case 'meet':
        return <MeetView user={user} onRewardTokens={onRewardTokens} />;
      case 'calendar':
        return <CalendarView onRewardTokens={onRewardTokens} />;
      case 'forms':
        return <FormsView user={user} onRewardTokens={onRewardTokens} />;
      case 'community':
        return <CommunityView user={user} onRewardTokens={onRewardTokens} />;
      case 'accessibility':
        return (
          <AccessibilitySettingsView
            user={user}
            onUpdateUser={onUpdateUser}
            onRewardTokens={onRewardTokens}
          />
        );
      case 'marketplace':
        return (
          <MarketplaceView
            items={marketplaceItems}
            user={user}
            onBuyItem={onBuyMarketplaceItem}
            onPublishItem={onPublishMarketplaceItem}
          />
        );
      case 'quizzes':
        return <QuizzesView user={user} onRewardTokens={onRewardTokens} />;
      case 'awards':
        return <AwardsView user={user} onRewardTokens={onRewardTokens} />;
      case 'profile':
        return <ProfileSettings user={user} onUpdateUser={onUpdateUser} />;
    }
  };

  return (
    <div
      className={`min-h-screen bg-[#050710] text-slate-100 flex flex-col justify-between transition-colors ${contrastClass} ${dyslexicClass}`}
      style={neuroInlineStyle}
    >
      <AppHeader
        user={user}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        notifications={notifications}
        onMarkNotificationRead={onMarkNotificationRead}
        onOpenSearch={() => setShowSearchModal(true)}
        onLogout={onLogout}
        screenSize={screenSize}
      />

      {user.isDemoUser && (
        <div className="bg-amber-950/40 border-b border-amber-500/30 px-4 py-2 text-center text-[11px] text-amber-200">
          <strong>Modalità Demo Locale:</strong> Stai esplorando Quantaly senza account Firebase collegato. I dati restano salvati solo in questa sessione.
        </div>
      )}

      {showIosPwaNotice && (
        <div className="bg-gradient-to-r from-purple-950 via-slate-900 to-cyan-950 p-3 text-center text-xs text-cyan-300 border-b border-cyan-800 flex items-center justify-center gap-2">
          <Smartphone className="w-4 h-4 text-cyan-400 flex-shrink-0" />
          <span>
            <strong>Safari / iOS Push Notification:</strong> Per attivare le notifiche push native,
            aggiungi Quantaly alla Schermata Home del tuo iPhone/iPad come PWA!
          </span>
          <button
            type="button"
            onClick={() => setShowIosPwaNotice(false)}
            className="text-slate-400 hover:text-white font-bold ml-2"
            aria-label="Chiudi avviso iOS"
          >
            ✕
          </button>
        </div>
      )}

      <main
        className={`flex-1 pt-3 sm:pt-5 pb-16 transition-all duration-300 ${screenSize.paddingClass}`}
        style={screenSize.scale !== 100 ? { zoom: `${screenSize.scale}%` } : undefined}
      >
        <div className="max-w-7xl mx-auto w-full min-w-0 space-y-6">{renderActiveView()}</div>
      </main>

      {showSearchModal && (
        <UserSearchModal
          currentUserUid={user.uid}
          onClose={() => setShowSearchModal(false)}
          onSendInvite={onSendInvite}
        />
      )}

      <footer className="border-t border-slate-900 py-3 text-center text-[11px] text-slate-500 bg-[#050710]">
        <p>Quantaly Enterprise EdTech {APP_VERSION} • Apprendimento Adattivo & Inclusione DSA/BES</p>
      </footer>
    </div>
  );
}
