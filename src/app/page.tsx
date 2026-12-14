'use client';

import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from '@/lib/firebase';
import { auth } from '@/lib/firebase';
import { derivePermanentUserCode } from '@/lib/cryptoE2E';
import { DEFAULT_NEURO_SETTINGS, DEFAULT_SCHOOL_NAME } from '@/config/defaults';
import { userService } from '@/services/userService';
import { ToastProvider } from '@/context/ToastContext';
import { useQuantalyApp } from '@/hooks/useQuantalyApp';
import ObsidianLandingPage from '@/components/landing/ObsidianLandingPage';
import WelcomeScreen from '@/components/auth/WelcomeScreen';
import FirstMagicMoment from '@/components/features/onboarding/FirstMagicMoment';
import AppShell from '@/components/layout/AppShell';
import PwaStatusLayer from '@/components/pwa/PwaStatusLayer';
import CookieConsentBanner from '@/components/legal/CookieConsentBanner';
import type { UserProfile } from '@/types';

function magicMomentKey(uid: string): string {
  return `quantaly_magic_moment_seen_${uid}`;
}

function hasSeenMagicMoment(uid: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(magicMomentKey(uid)) === '1';
  } catch {
    return true;
  }
}

function markMagicMomentSeen(uid: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(magicMomentKey(uid), '1');
  } catch {
    // ignore storage quota errors
  }
}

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
    studentNotices,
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
    handleMarkAllNotificationsRead,
    handleSelectNotification,
    handleSendTestNotification,
    handleAcknowledgeStudentNotice,
    handleLogout,
  } = useQuantalyApp();

  const [authView, setAuthView] = useState<'landing' | 'login' | 'register'>('landing');
  const [showMagicMoment, setShowMagicMoment] = useState(false);

  // Respect direct deep-links like /?auth=login or /?auth=register from public pages
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const authParam = params.get('auth');
    if (authParam === 'login' || authParam === '1') {
      setAuthView('login');
    } else if (authParam === 'register') {
      setAuthView('register');
    }
  }, []);

  // Silently hydrate returning authenticated Firebase users directly into the app
  useEffect(() => {
    if (currentUser) return;
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || !active) return;
      try {
        const synced = await userService.syncProfile({
          uid: fbUser.uid,
          userCode: derivePermanentUserCode(fbUser.uid),
          email: fbUser.email || 'utente@quantaly.edu',
          displayName:
            fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Utente Quantaly'),
          photoURL: fbUser.photoURL || undefined,
          schoolName: DEFAULT_SCHOOL_NAME,
          schoolCode: 'BETA-SANDBOX',
          miurCode: 'BETA-SANDBOX',
          role: 'student',
          qntTokens: 250,
          level: 1,
          badges: ['Membro Quantaly'],
          neuroSettings: { ...DEFAULT_NEURO_SETTINGS },
        });
        if (active) {
          setCurrentUser(synced);
        }
      } catch {
        // Fallback: stay on landing/login screen
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [currentUser, setCurrentUser]);

  const handleLoginSuccess = (profile: UserProfile) => {
    setCurrentUser(profile);
    if (!hasSeenMagicMoment(profile.uid)) {
      setShowMagicMoment(true);
    }
  };

  if (!currentUser) {
    if (authView === 'landing') {
      return (
        <>
          <ObsidianLandingPage onStartAuth={(mode) => setAuthView(mode)} />
          <PwaStatusLayer />
        </>
      );
    }
    return (
      <>
        <WelcomeScreen
          initialMode={authView}
          onLoginSuccess={handleLoginSuccess}
          onBackToLanding={() => setAuthView('landing')}
        />
        <PwaStatusLayer />
        <CookieConsentBanner />
      </>
    );
  }

  if (showMagicMoment) {
    return (
      <>
        <FirstMagicMoment
          firstName={currentUser.displayName.split(' ')[0] || 'Studente'}
          onComplete={() => {
            markMagicMomentSeen(currentUser.uid);
            setShowMagicMoment(false);
          }}
        />
        <PwaStatusLayer />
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
        studentNotices={studentNotices}
        onAcknowledgeStudentNotice={handleAcknowledgeStudentNotice}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onSelectNotification={handleSelectNotification}
        onSendTestNotification={handleSendTestNotification}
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
