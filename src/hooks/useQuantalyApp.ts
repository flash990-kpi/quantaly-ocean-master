'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  auth,
  signOut,
  setCachedAccessToken,
  testFirestoreConnection,
} from '@/lib/firebase';
import {
  dispatchNativeNotification,
  registerPwaServiceWorker,
  requestNotificationPermission,
} from '@/lib/notifications';
import { APP_LOGO_PATH, INITIAL_MARKETPLACE_ITEMS } from '@/config/defaults';
import { userService } from '@/services/userService';
import { communityService } from '@/services/communityService';
import { useToast } from '@/context/ToastContext';
import type {
  AppTabId,
  MarketplaceItem,
  NewMarketplaceItemInput,
  NotificationType,
  QuantalyNotification,
  UserInvite,
  UserProfile,
} from '@/types';

const MARKETPLACE_STORAGE_KEY = 'quantaly_marketplace_catalog_v1';

export function useQuantalyApp() {
  const { toast } = useToast();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<AppTabId>('dashboard');
  const [marketplaceItems, setMarketplaceItems] = useState<MarketplaceItem[]>(
    INITIAL_MARKETPLACE_ITEMS
  );
  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [notifications, setNotifications] = useState<QuantalyNotification[]>([]);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showIosPwaNotice, setShowIosPwaNotice] = useState(false);

  // Boot side effects: PWA SW, iOS notice, Firestore connectivity check, persisted catalog
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isIos =
      /iPad|iPhone|iPod/.test(navigator.userAgent) &&
      !(window as Window & { MSStream?: unknown }).MSStream;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if (isIos && !isStandalone) {
      setShowIosPwaNotice(true);
    }

    registerPwaServiceWorker();
    void requestNotificationPermission();
    void testFirestoreConnection();

    try {
      const savedCatalog = localStorage.getItem(MARKETPLACE_STORAGE_KEY);
      if (savedCatalog) {
        const parsed = JSON.parse(savedCatalog) as MarketplaceItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMarketplaceItems(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const addNotification = useCallback(
    (title: string, body: string, type: NotificationType) => {
      const newNotif: QuantalyNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        body,
        type,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        read: false,
        icon: APP_LOGO_PATH,
      };
      setNotifications((prev) => [newNotif, ...prev]);
      void dispatchNativeNotification({ title, body, tag: newNotif.id });
    },
    []
  );

  const handleRewardTokens = useCallback(
    (amount: number, reason: string) => {
      if (amount <= 0) return;
      setCurrentUser((prev) => {
        if (!prev) return prev;
        const nextTokens = prev.qntTokens + amount;
        void userService.updateTokens(prev.uid, nextTokens, prev.isDemoUser);
        return { ...prev, qntTokens: nextTokens };
      });
      addNotification('Token $QNT Accreditati!', `+${amount} $QNT per: ${reason}`, 'reward');
      toast({
        title: `+${amount} $QNT Accreditati`,
        description: reason,
        variant: 'success',
      });
    },
    [addNotification, toast]
  );

  const handleSendInvite = useCallback(
    async (targetUidOrEmail: string, targetName: string) => {
      if (!currentUser) return;
      const created = await communityService.sendInvite(currentUser, targetUidOrEmail);
      setInvites((prev) => [...prev, created]);
      addNotification(
        'Invito Inviato',
        `Richiesta di connessione inviata a ${targetName}.`,
        'invite'
      );
      toast({
        title: 'Invito inviato',
        description: `Richiesta di connessione inviata a ${targetName}.`,
        variant: 'info',
      });
    },
    [currentUser, addNotification, toast]
  );

  const handleBuyMarketplaceItem = useCallback(
    (item: MarketplaceItem) => {
      setCurrentUser((prev) => {
        if (!prev) return prev;
        if (prev.qntTokens < item.priceQnt) return prev;
        const nextTokens = prev.qntTokens - item.priceQnt;
        void userService.updateTokens(prev.uid, nextTokens, prev.isDemoUser);
        return { ...prev, qntTokens: nextTokens };
      });
      addNotification(
        'Acquisto Completato',
        `Sbloccato "${item.title}" per ${item.priceQnt} $QNT.`,
        'reward'
      );
    },
    [addNotification]
  );

  const handlePublishMarketplaceItem = useCallback(
    (newItemData: NewMarketplaceItemInput) => {
      if (!currentUser) return;
      const newItem: MarketplaceItem = {
        id: `mp-${Date.now()}`,
        ...newItemData,
        rating: 5.0,
        reviewsCount: 1,
        verifiedByPeer: true,
      };
      setMarketplaceItems((prev) => {
        const next = [newItem, ...prev];
        try {
          // Persist metadata without oversized PDF blobs if quota is tight
          const compact = next.map((item) => ({
            ...item,
            pdfDataUrl:
              item.pdfDataUrl && item.pdfDataUrl.length < 150000 ? item.pdfDataUrl : undefined,
          }));
          localStorage.setItem(MARKETPLACE_STORAGE_KEY, JSON.stringify(compact));
        } catch {
          // ignore quota error
        }
        return next;
      });
      handleRewardTokens(50, 'Pubblicazione Appunti Marketplace');
    },
    [currentUser, handleRewardTokens]
  );

  const handleMarkNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore if user was in demo mode
    }
    setCachedAccessToken(null);
    setCurrentUser(null);
    setActiveTab('dashboard');
    toast({
      title: 'Sessione chiusa',
      description: 'Disconnessione effettuata correttamente.',
      variant: 'info',
    });
  }, [toast]);

  return {
    currentUser,
    setCurrentUser,
    activeTab,
    setActiveTab,
    marketplaceItems,
    invites,
    notifications,
    showSearchModal,
    setShowSearchModal,
    showIosPwaNotice,
    setShowIosPwaNotice,
    handleRewardTokens,
    handleSendInvite,
    handleBuyMarketplaceItem,
    handlePublishMarketplaceItem,
    handleMarkNotificationRead,
    handleLogout,
  };
}
