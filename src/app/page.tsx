'use client';

import React from 'react';
import { ToastProvider } from '@/context/ToastContext';
import { useQuantalyApp } from '@/hooks/useQuantalyApp';
import WelcomeScreen from '@/components/auth/WelcomeScreen';
import AppShell from '@/components/layout/AppShell';

function QuantalyRootContent() {
  const {
    currentUser,
    setCurrentUser,
    activeTab,
    setActiveTab,
    marketplaceItems,
    purchasedItemIds,
    transactions,
    notifications,
    showSearchModal,
    setShowSearchModal,
    showIosPwaNotice,
    setShowIosPwaNotice,
    workspaceConnected,
    isConnectingWorkspace,
    handleConnectWorkspace,
    handleRewardTokens,
    handleSendInvite,
    handleBuyMarketplaceItem,
    handlePublishMarketplaceItem,
    handleMarkNotificationRead,
    handleLogout,
  } = useQuantalyApp();

  if (!currentUser) {
    return <WelcomeScreen onLoginSuccess={setCurrentUser} />;
  }

  return (
    <AppShell
      user={currentUser}
      onUpdateUser={setCurrentUser}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      notifications={notifications}
      onMarkNotificationRead={handleMarkNotificationRead}
      marketplaceItems={marketplaceItems}
      purchasedItemIds={purchasedItemIds}
      transactions={transactions}
      workspaceConnected={workspaceConnected}
      isConnectingWorkspace={isConnectingWorkspace}
      onConnectWorkspace={handleConnectWorkspace}
      onRewardTokens={handleRewardTokens}
      onBuyMarketplaceItem={handleBuyMarketplaceItem}
      onPublishMarketplaceItem={handlePublishMarketplaceItem}
      onSendInvite={handleSendInvite}
      onLogout={handleLogout}
      showSearchModal={showSearchModal}
      setShowSearchModal={setShowSearchModal}
      showIosPwaNotice={showIosPwaNotice}
      setShowIosPwaNotice={setShowIosPwaNotice}
    />
  );
}

export default function QuantalyAppPage() {
  return (
    <ToastProvider>
      <QuantalyRootContent />
    </ToastProvider>
  );
}
