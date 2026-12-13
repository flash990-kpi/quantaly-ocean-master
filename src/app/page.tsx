'use client';

import React from 'react';
import { ToastProvider } from '@/context/ToastContext';
import { useQuantalyApp } from '@/hooks/useQuantalyApp';
import WelcomeScreen from '@/components/auth/WelcomeScreen';
import AppShell from '@/components/layout/AppShell';
import PwaStatusLayer from '@/components/pwa/PwaStatusLayer';
import CookieConsentBanner from '@/components/legal/CookieConsentBanner';

function QuantalyRootContent() {
  const {
    currentUser,
    setCurrentUser,
    activeTab,
    setActiveTab,
    marketplaceItems,
    purchasedItemIds,
    vaultRecords,
    transactions,
    notifications,
    showSearchModal,
    setShowSearchModal,
    workspaceConnected,
    isConnectingWorkspace,
    handleConnectWorkspace,
    handleRewardTokens,
    handleSendInvite,
    handleBuyMarketplaceItem,
    handlePublishMarketplaceItem,
    handleSaveVaultRecord,
    handleMarkNotificationRead,
    handleLogout,
  } = useQuantalyApp();

  if (!currentUser) {
    return (
      <>
        <WelcomeScreen onLoginSuccess={setCurrentUser} />
        <PwaStatusLayer />
        <CookieConsentBanner />
      </>
    );
  }

  return (
    <>
      <AppShell
        user={currentUser}
        onUpdateUser={setCurrentUser}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        notifications={notifications}
        onMarkNotificationRead={handleMarkNotificationRead}
        marketplaceItems={marketplaceItems}
        purchasedItemIds={purchasedItemIds}
        vaultRecords={vaultRecords}
        transactions={transactions}
        workspaceConnected={workspaceConnected}
        isConnectingWorkspace={isConnectingWorkspace}
        onConnectWorkspace={handleConnectWorkspace}
        onRewardTokens={handleRewardTokens}
        onBuyMarketplaceItem={handleBuyMarketplaceItem}
        onPublishMarketplaceItem={handlePublishMarketplaceItem}
        onSaveVaultRecord={handleSaveVaultRecord}
        onSendInvite={handleSendInvite}
        onLogout={handleLogout}
        showSearchModal={showSearchModal}
        setShowSearchModal={setShowSearchModal}
      />
      <PwaStatusLayer />
      <CookieConsentBanner onOpenPolicyTab={() => setActiveTab('legal')} />
    </>
  );
}

export default function QuantalyAppPage() {
  return (
    <ToastProvider>
      <QuantalyRootContent />
    </ToastProvider>
  );
}
