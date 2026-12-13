'use client';

import React, { useState, useEffect } from 'react';
import SidebarNav from '@/components/layout/SidebarNav';
import AppHeader from '@/components/layout/AppHeader';
import MobileBottomNav from '@/components/layout/MobileBottomNav';
import DashboardView from '@/components/features/dashboard/DashboardView';
import WorkspaceView from '@/components/features/workspace/WorkspaceView';
import MeetView from '@/components/features/meet/MeetView';
import EncryptedChatView from '@/components/features/chat/EncryptedChatView';
import CalendarView from '@/components/features/calendar/CalendarView';
import FormsView from '@/components/features/forms/FormsView';
import CommunityView from '@/components/features/community/CommunityView';
import AccessibilitySettingsView from '@/components/features/accessibility/AccessibilitySettingsView';
import MarketplaceView from '@/components/features/marketplace/MarketplaceView';
import QuizzesView from '@/components/features/quizzes/QuizzesView';
import AwardsView from '@/components/features/awards/AwardsView';
import ProfileSettings from '@/components/features/profile/ProfileSettings';
import LegalPolicyView from '@/components/features/legal/LegalPolicyView';
import UserSearchModal from '@/components/modals/UserSearchModal';
import { extractAuroraConfig, saveLocalAuroraConfig } from '@/components/ui/AuroraBackdrop';
import { DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import type {
  AppTabId,
  IrlenOverlayMode,
  MarketplaceItem,
  NewMarketplaceItemInput,
  QuantalyNotification,
  TokenTransaction,
  UserProfile,
} from '@/types';

interface AppShellProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
  activeTab: AppTabId;
  setActiveTab: (tab: AppTabId) => void;
  notifications: QuantalyNotification[];
  onMarkNotificationRead: (id: string) => void;
  marketplaceItems: MarketplaceItem[];
  purchasedItemIds: string[];
  transactions: TokenTransaction[];
  workspaceConnected: boolean;
  isConnectingWorkspace: boolean;
  onConnectWorkspace: () => Promise<boolean>;
  onRewardTokens: (amount: number, reason: string) => Promise<void> | void;
  onBuyMarketplaceItem: (item: MarketplaceItem) => Promise<boolean>;
  onPublishMarketplaceItem: (item: NewMarketplaceItemInput) => Promise<boolean>;
  onSendInvite: (targetUidOrEmail: string, targetName: string) => void;
  onLogout: () => void;
  showSearchModal: boolean;
  setShowSearchModal: (open: boolean) => void;
}

const IRLEN_OVERLAY_COLORS: Record<IrlenOverlayMode, string> = {
  none: 'transparent',
  'warm-cream': 'rgba(255, 236, 200, 0.10)',
  'soft-yellow': 'rgba(254, 240, 138, 0.10)',
  'calm-blue': 'rgba(56, 189, 248, 0.10)',
  'mint-green': 'rgba(110, 231, 183, 0.10)',
};

export default function AppShell({
  user,
  onUpdateUser,
  activeTab,
  setActiveTab,
  notifications,
  onMarkNotificationRead,
  marketplaceItems,
  purchasedItemIds,
  transactions,
  workspaceConnected,
  isConnectingWorkspace,
  onConnectWorkspace,
  onRewardTokens,
  onBuyMarketplaceItem,
  onPublishMarketplaceItem,
  onSendInvite,
  onLogout,
  showSearchModal,
  setShowSearchModal,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rulerY, setRulerY] = useState<number>(280);

  const neuro = {
    ...DEFAULT_NEURO_SETTINGS,
    ...(user.neuroSettings || {}),
  };

  // Sync user's Aurora Borealis settings into live AuroraBackdrop components
  const auroraEnabled = neuro.auroraEnabled;
  const auroraPrimaryColor = neuro.auroraPrimaryColor;
  const auroraSecondaryColor = neuro.auroraSecondaryColor;
  const auroraScale = neuro.auroraScale;
  const auroraIntensity = neuro.auroraIntensity;
  const reducedMotion = neuro.reducedMotion;

  useEffect(() => {
    saveLocalAuroraConfig(
      extractAuroraConfig({
        auroraEnabled,
        auroraPrimaryColor,
        auroraSecondaryColor,
        auroraScale,
        auroraIntensity,
        reducedMotion,
      })
    );
  }, [
    auroraEnabled,
    auroraPrimaryColor,
    auroraSecondaryColor,
    auroraScale,
    auroraIntensity,
    reducedMotion,
  ]);

  // Live cursor-following Reading Ruler for BES/DSA focus masking
  useEffect(() => {
    if (!neuro.readingLineMask) return;
    const handlePointerMove = (e: PointerEvent) => {
      setRulerY(e.clientY);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [neuro.readingLineMask]);

  const resolvedFontClass =
    neuro.fontFamily === 'dyslexic' || neuro.dyslexicFont
      ? 'font-dyslexic'
      : neuro.fontFamily === 'lexend'
        ? 'font-lexend-mode'
        : neuro.fontFamily === 'atkinson'
          ? 'font-atkinson-mode'
          : '';

  const contrastClass =
    neuro.contrastMode === 'high-contrast'
      ? 'high-contrast-mode'
      : neuro.contrastMode === 'sepia'
        ? 'sepia-mode'
        : neuro.contrastMode === 'soft-cream'
          ? 'soft-cream-mode'
          : neuro.contrastMode === 'monochrome'
            ? 'monochrome-mode'
            : '';

  const accessibilityClasses = [
    'bes-typography-scope',
    resolvedFontClass,
    contrastClass,
    neuro.focusHighlight ? 'focus-highlight-mode' : '',
    neuro.reducedMotion ? 'reduced-motion-mode' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const dynamicBesVars = {
    '--bes-font-scale': `${neuro.fontScale ?? 100}%`,
    '--bes-letter-spacing': `${neuro.letterSpacing ?? 0}em`,
    '--bes-word-spacing': `${neuro.wordSpacing ?? 0}em`,
    '--bes-line-height': `${neuro.lineHeight ?? 1.55}`,
  } as React.CSSProperties;

  const irlenTint = IRLEN_OVERLAY_COLORS[neuro.colorOverlay || 'none'];

  return (
    <div
      style={dynamicBesVars}
      className={`min-h-screen bg-[#000000] text-white flex relative ${accessibilityClasses}`}
    >
      <SidebarNav
        user={user}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onLogout={onLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 lg:pl-[256px]">
        <AppHeader
          user={user}
          activeTab={activeTab}
          notifications={notifications}
          workspaceConnected={workspaceConnected}
          isConnectingWorkspace={isConnectingWorkspace}
          onConnectWorkspace={onConnectWorkspace}
          onMarkNotificationRead={onMarkNotificationRead}
          onOpenSearch={() => setShowSearchModal(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenMarketplaceLedger={() => setActiveTab('marketplace')}
        />

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8">
          {activeTab === 'dashboard' && (
            <DashboardView
              user={user}
              workspaceConnected={workspaceConnected}
              isConnectingWorkspace={isConnectingWorkspace}
              onConnectWorkspace={onConnectWorkspace}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'workspace' && (
            <WorkspaceView
              user={user}
              workspaceConnected={workspaceConnected}
              isConnectingWorkspace={isConnectingWorkspace}
              onConnectWorkspace={onConnectWorkspace}
            />
          )}

          {activeTab === 'meet' && (
            <MeetView
              user={user}
              workspaceConnected={workspaceConnected}
              isConnectingWorkspace={isConnectingWorkspace}
              onConnectWorkspace={onConnectWorkspace}
            />
          )}

          {activeTab === 'chat' && <EncryptedChatView user={user} />}

          {activeTab === 'calendar' && (
            <CalendarView
              workspaceConnected={workspaceConnected}
              isConnectingWorkspace={isConnectingWorkspace}
              onConnectWorkspace={onConnectWorkspace}
            />
          )}

          {activeTab === 'forms' && (
            <FormsView
              workspaceConnected={workspaceConnected}
              isConnectingWorkspace={isConnectingWorkspace}
              onConnectWorkspace={onConnectWorkspace}
            />
          )}

          {activeTab === 'community' && (
            <CommunityView
              user={user}
              onSendInvite={onSendInvite}
              onOpenMeet={() => setActiveTab('meet')}
            />
          )}

          {activeTab === 'accessibility' && (
            <AccessibilitySettingsView user={user} onUpdateUser={onUpdateUser} />
          )}

          {activeTab === 'marketplace' && (
            <MarketplaceView
              user={user}
              items={marketplaceItems}
              purchasedIds={purchasedItemIds}
              transactions={transactions}
              onBuy={onBuyMarketplaceItem}
              onPublish={onPublishMarketplaceItem}
            />
          )}

          {activeTab === 'quizzes' && (
            <QuizzesView user={user} onRewardTokens={onRewardTokens} />
          )}

          {activeTab === 'awards' && (
            <AwardsView user={user} onRewardTokens={onRewardTokens} />
          )}

          {activeTab === 'profile' && (
            <ProfileSettings
              user={user}
              onUpdateUser={onUpdateUser}
              onLogout={onLogout}
              onOpenLegal={() => setActiveTab('legal')}
            />
          )}

          {activeTab === 'legal' && <LegalPolicyView user={user} />}
        </main>
      </div>

      {/* Smartphone Thumb-Zone Bottom Navigation (< lg) */}
      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenMenu={() => setMobileMenuOpen(true)}
      />

      {/* Irlen Visual Stress Color Overlay (non-blocking) */}
      {neuro.colorOverlay && neuro.colorOverlay !== 'none' && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[70] pointer-events-none"
          style={{ backgroundColor: irlenTint }}
        />
      )}

      {/* Cursor-following BES/DSA Reading Ruler / Focus Mask */}
      {neuro.readingLineMask && (
        <div aria-hidden="true" className="fixed inset-0 z-[75] pointer-events-none">
          <div
            className="absolute inset-x-0 top-0 bg-black/55"
            style={{ height: `${Math.max(0, rulerY - 42)}px` }}
          />
          <div
            className="absolute inset-x-0 border-y border-[#FF6B2B]/65"
            style={{ top: `${Math.max(0, rulerY - 42)}px`, height: '84px' }}
          />
          <div
            className="absolute inset-x-0 bottom-0 bg-black/55"
            style={{ top: `${Math.max(84, rulerY + 42)}px` }}
          />
        </div>
      )}

      {showSearchModal && (
        <UserSearchModal
          currentUserUid={user.uid}
          onClose={() => setShowSearchModal(false)}
          onSendInvite={onSendInvite}
        />
      )}
    </div>
  );
}
