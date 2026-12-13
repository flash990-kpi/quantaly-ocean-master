'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import SidebarNav from '@/components/layout/SidebarNav';
import AppHeader from '@/components/layout/AppHeader';
import MobileBottomNav from '@/components/layout/MobileBottomNav';
import { extractAuroraConfig, saveLocalAuroraConfig } from '@/components/ui/AuroraBackdrop';
import { DEFAULT_NEURO_SETTINGS } from '@/config/defaults';
import { legalService } from '@/services/legalService';

function TabLoadingSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Caricamento sezione...">
      <div className="h-28 rounded-2xl bg-[#0D0E10] border border-[#1E2026]" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="h-36 rounded-xl bg-[#0D0E10] border border-[#1E2026]" />
        <div className="h-36 rounded-xl bg-[#0D0E10] border border-[#1E2026]" />
        <div className="h-36 rounded-xl bg-[#0D0E10] border border-[#1E2026]" />
      </div>
    </div>
  );
}

const DashboardView = dynamic(() => import('@/components/features/dashboard/DashboardView'), {
  loading: () => <TabLoadingSkeleton />,
});
const WorkspaceView = dynamic(() => import('@/components/features/workspace/WorkspaceView'), {
  loading: () => <TabLoadingSkeleton />,
});
const MeetView = dynamic(() => import('@/components/features/meet/MeetView'), {
  loading: () => <TabLoadingSkeleton />,
});
const EncryptedChatView = dynamic(() => import('@/components/features/chat/EncryptedChatView'), {
  loading: () => <TabLoadingSkeleton />,
});
const CalendarView = dynamic(() => import('@/components/features/calendar/CalendarView'), {
  loading: () => <TabLoadingSkeleton />,
});
const FormsView = dynamic(() => import('@/components/features/forms/FormsView'), {
  loading: () => <TabLoadingSkeleton />,
});
const CommunityView = dynamic(() => import('@/components/features/community/CommunityView'), {
  loading: () => <TabLoadingSkeleton />,
});
const AccessibilitySettingsView = dynamic(
  () => import('@/components/features/accessibility/AccessibilitySettingsView'),
  { loading: () => <TabLoadingSkeleton /> }
);
const MarketplaceView = dynamic(() => import('@/components/features/marketplace/MarketplaceView'), {
  loading: () => <TabLoadingSkeleton />,
});
const QuizzesView = dynamic(() => import('@/components/features/quizzes/QuizzesView'), {
  loading: () => <TabLoadingSkeleton />,
});
const AwardsView = dynamic(() => import('@/components/features/awards/AwardsView'), {
  loading: () => <TabLoadingSkeleton />,
});
const ProfileSettings = dynamic(() => import('@/components/features/profile/ProfileSettings'), {
  loading: () => <TabLoadingSkeleton />,
});
const DocumentationHubView = dynamic(
  () => import('@/components/features/docs/DocumentationHubView'),
  { loading: () => <TabLoadingSkeleton /> }
);
const LegalPolicyView = dynamic(() => import('@/components/features/legal/LegalPolicyView'), {
  loading: () => <TabLoadingSkeleton />,
});
const UserSearchModal = dynamic(() => import('@/components/modals/UserSearchModal'));
import type {
  AppTabId,
  IrlenOverlayMode,
  MarketplaceItem,
  NewMarketplaceItemInput,
  QuantalyNotification,
  TokenTransaction,
  UserProfile,
  VaultItemRecord,
} from '@/types';

interface AppShellProps {
  user: UserProfile;
  onUpdateUser: (updated: UserProfile) => void;
  activeTab: AppTabId;
  setActiveTab: (tab: AppTabId) => void;
  notifications: QuantalyNotification[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onSelectNotification?: (notif: QuantalyNotification) => void;
  onSendTestNotification?: () => void;
  marketplaceItems: MarketplaceItem[];
  purchasedItemIds: string[];
  vaultRecords: Record<string, VaultItemRecord>;
  transactions: TokenTransaction[];
  workspaceConnected: boolean;
  isConnectingWorkspace: boolean;
  onConnectWorkspace: () => Promise<boolean>;
  onRewardTokens: (
    amount: number,
    reason: string,
    serverSynced?: { newBalance?: number; transaction?: TokenTransaction }
  ) => Promise<void> | void;
  onBuyMarketplaceItem: (item: MarketplaceItem) => Promise<boolean>;
  onPublishMarketplaceItem: (item: NewMarketplaceItemInput) => Promise<boolean>;
  onSaveVaultRecord: (record: VaultItemRecord) => Promise<VaultItemRecord>;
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
  onMarkAllNotificationsRead,
  onSelectNotification,
  onSendTestNotification,
  marketplaceItems,
  purchasedItemIds,
  vaultRecords,
  transactions,
  workspaceConnected,
  isConnectingWorkspace,
  onConnectWorkspace,
  onRewardTokens,
  onBuyMarketplaceItem,
  onPublishMarketplaceItem,
  onSaveVaultRecord,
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
  const auroraScope = neuro.auroraScope;
  const auroraPrimaryColor = neuro.auroraPrimaryColor;
  const auroraSecondaryColor = neuro.auroraSecondaryColor;
  const auroraScale = neuro.auroraScale;
  const auroraIntensity = neuro.auroraIntensity;
  const reducedMotion = neuro.reducedMotion;

  useEffect(() => {
    saveLocalAuroraConfig(
      extractAuroraConfig({
        auroraEnabled,
        auroraScope,
        auroraPrimaryColor,
        auroraSecondaryColor,
        auroraScale,
        auroraIntensity,
        reducedMotion,
      })
    );
  }, [
    auroraEnabled,
    auroraScope,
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
      className={`q-shell-canvas min-h-screen bg-[#000000] text-[#F5F5F7] flex relative ${accessibilityClasses}`}
    >
      {/* WCAG 2.1 AA 2.4.1 / L. 4/2004 Keyboard Skip-Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#FF6B2B] focus:text-white focus:text-xs focus:font-semibold"
      >
        Salta al contenuto principale
      </a>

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
          onMarkAllNotificationsRead={onMarkAllNotificationsRead}
          onSelectNotification={onSelectNotification}
          onSendTestNotification={onSendTestNotification}
          onOpenSearch={() => setShowSearchModal(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenMarketplaceLedger={() => setActiveTab('marketplace')}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8 focus:outline-none"
        >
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
              vaultRecords={vaultRecords}
              transactions={transactions}
              onBuy={onBuyMarketplaceItem}
              onPublish={onPublishMarketplaceItem}
              onSaveVaultRecord={onSaveVaultRecord}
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
              onSendTestNotification={onSendTestNotification}
            />
          )}

          {activeTab === 'pitch' && (
            <DocumentationHubView onOpenPrivacyInApp={() => setActiveTab('legal')} />
          )}

          {activeTab === 'legal' && <LegalPolicyView user={user} />}
        </main>

        {/* Persistent Legal, Accessibility (L. 4/2004) & Cookie Review Footer (Garante Par. 7.1 & Art. 7(3) GDPR) */}
        <footer className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-4 mb-16 lg:mb-0 border-t border-[#1E2026] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6B6E77]">
          <span>
            Quantaly EdTech v3.1 · Tenant MIUR:{' '}
            <strong className="font-mono text-[#9A9DA6]">
              {user.miurCode || user.schoolCode || 'BETA-SANDBOX'}
            </strong>
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('pitch')}
              className="text-[#9A9DA6] hover:text-white transition-colors"
            >
              Hub Documentazione
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('legal')}
              className="text-[#9A9DA6] hover:text-white transition-colors"
            >
              Privacy &amp; Cookie Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('legal')}
              className="text-[#9A9DA6] hover:text-white transition-colors"
            >
              Dichiarazione di Accessibilità (L. 4/2004)
            </button>
            <button
              type="button"
              onClick={() => legalService.openCookieConsentBanner()}
              className="text-[#FF6B2B] hover:text-[#FF7E45] font-medium transition-colors"
            >
              Rivedi le tue scelte sui cookie
            </button>
          </div>
        </footer>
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
          currentUserMiurCode={user.miurCode || user.schoolCode || 'BETA-SANDBOX'}
          onClose={() => setShowSearchModal(false)}
          onSendInvite={onSendInvite}
        />
      )}
    </div>
  );
}
