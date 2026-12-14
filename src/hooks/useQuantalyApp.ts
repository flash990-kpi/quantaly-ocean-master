'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  auth,
  getCachedAccessToken,
  getFirebaseAuthHeaders,
  signInWithGoogleWorkspace,
  signOut,
  setCachedAccessToken,
  subscribeAccessToken,
  testFirestoreConnection,
} from '@/lib/firebase';
import {
  dispatchNativeNotification,
  playNotificationChime,
  requestNotificationPermission,
} from '@/lib/notifications';
import { APP_LOGO_PATH, INITIAL_MARKETPLACE_ITEMS } from '@/config/defaults';
import { communityService } from '@/services/communityService';
import { ledgerService } from '@/services/ledgerService';
import { marketplaceService } from '@/services/marketplaceService';
import { subscribeRealtimeNotifications } from '@/services/realtimeNotificationsService';
import { CAMPUS_NOTICES_UPDATED_EVENT, campusService } from '@/services/campusService';
import { useToast } from '@/context/ToastContext';
import type {
  AppTabId,
  MarketplaceItem,
  NewMarketplaceItemInput,
  NotificationType,
  QuantalyNotification,
  SchoolStudentNotice,
  TokenTransaction,
  UserInvite,
  UserProfile,
  VaultItemRecord,
} from '@/types';

const VALID_SHORTCUT_TABS: ReadonlySet<string> = new Set([
  'dashboard',
  'workspace',
  'meet',
  'calendar',
  'forms',
  'chat',
  'community',
  'accessibility',
  'marketplace',
  'quizzes',
  'awards',
  'campus',
  'profile',
  'pitch',
  'legal',
]);

export interface AddNotificationOptions {
  targetTab?: AppTabId;
  showToast?: boolean;
  playSound?: boolean;
  actionLabel?: string;
}

export function useQuantalyApp() {
  const { toast } = useToast();
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<AppTabId>('dashboard');
  const [marketplaceItems, setMarketplaceItems] = useState<MarketplaceItem[]>(
    INITIAL_MARKETPLACE_ITEMS
  );
  const [purchasedItemIds, setPurchasedItemIds] = useState<string[]>([]);
  const [vaultRecords, setVaultRecords] = useState<Record<string, VaultItemRecord>>({});
  const [transactions, setTransactions] = useState<TokenTransaction[]>([]);
  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [notifications, setNotifications] = useState<QuantalyNotification[]>([]);
  const [studentNotices, setStudentNotices] = useState<SchoolStudentNotice[]>([]);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(false);
  const [isConnectingWorkspace, setIsConnectingWorkspace] = useState(false);

  // Boot side effects: PWA App Shortcut (?tab=...), Service Worker notification deep-links, Firestore check
  useEffect(() => {
    if (typeof window === 'undefined') return;

    setWorkspaceConnected(Boolean(getCachedAccessToken()));

    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    if (requestedTab && VALID_SHORTCUT_TABS.has(requestedTab)) {
      setActiveTab(requestedTab as AppTabId);
    }

    void requestNotificationPermission();
    void testFirestoreConnection();

    const unsubToken = subscribeAccessToken((token) => {
      setWorkspaceConnected(Boolean(token));
    });

    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; tab?: string } | null;
      if (data?.type === 'NOTIFICATION_NAVIGATE' && data.tab && VALID_SHORTCUT_TABS.has(data.tab)) {
        setActiveTab(data.tab as AppTabId);
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      unsubToken();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  const addNotification = useCallback(
    (
      title: string,
      body: string,
      type: NotificationType,
      options: AddNotificationOptions = {}
    ) => {
      const { targetTab, showToast = false, playSound = false, actionLabel } = options;
      const newNotif: QuantalyNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        body,
        type,
        timestamp: new Date().toLocaleTimeString('it-IT', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        read: false,
        icon: APP_LOGO_PATH,
        targetTab,
      };

      setNotifications((prev) => [newNotif, ...prev].slice(0, 40));

      if (playSound) {
        playNotificationChime();
      }

      void dispatchNativeNotification({
        title,
        body,
        tag: newNotif.id,
        icon: APP_LOGO_PATH,
        targetTab,
        onClick: targetTab ? () => setActiveTab(targetTab) : undefined,
      });

      if (showToast) {
        toast({
          title,
          description: body,
          variant: type === 'reward' ? 'success' : 'info',
          iconSrc: APP_LOGO_PATH,
          actionLabel:
            actionLabel ||
            (targetTab === 'chat'
              ? 'Apri Messaggi'
              : targetTab === 'quizzes'
                ? 'Vai al Quiz'
                : targetTab === 'meet'
                  ? 'Apri Riunione'
                  : targetTab === 'community'
                    ? 'Apri Community'
                    : targetTab === 'awards'
                      ? 'Vai agli Awards'
                      : targetTab === 'campus'
                        ? 'Apri Polo & Tornei'
                        : undefined),
          onClick: targetTab ? () => setActiveTab(targetTab) : undefined,
        });
      }
    },
    [toast]
  );

  const currentUid = currentUser?.uid ?? null;
  const currentIsDemo = currentUser?.isDemoUser;
  const currentDisplayName = currentUser?.displayName ?? '';
  const currentMiurCode = currentUser?.miurCode ?? currentUser?.schoolCode ?? 'BETA-SANDBOX';

  // Welcome / Login notification with Quantaly app logo (once per session per authenticated user)
  useEffect(() => {
    if (!currentUid || typeof window === 'undefined') return;
    const loginNotifKey = `quantaly_login_notified_v1_${currentUid}`;
    try {
      if (sessionStorage.getItem(loginNotifKey)) return;
      sessionStorage.setItem(loginNotifKey, '1');
    } catch {
      // Proceed even if sessionStorage is restricted
    }

    const firstName = currentDisplayName.trim().split(/\s+/)[0] || 'Studente';
    addNotification(
      'Accesso effettuato su Quantaly',
      `Bentornato ${firstName}! Notifiche attive per messaggi, nuovi quiz, inviti e riunioni.`,
      'login',
      {
        targetTab: 'dashboard',
        showToast: true,
        playSound: true,
      }
    );
  }, [currentUid, currentDisplayName, addNotification]);

  // Real-time Firestore notification watchers (E2EE messages, school chat, quizzes, Meet rooms, invites, Awards)
  useEffect(() => {
    if (!currentUid || !currentUser || currentIsDemo) return;
    return subscribeRealtimeNotifications(currentUser, (evt) => {
      addNotification(evt.title, evt.body, evt.type, {
        targetTab: evt.targetTab,
        showToast: true,
        playSound: true,
      });
    });
    // Re-subscribe only when identity or MIUR tenant changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUid, currentIsDemo, currentMiurCode, addNotification]);

  // Targeted Student Notices (First Card on THIS specific user's Dashboard + OS/PWA Push Notification)
  useEffect(() => {
    if (!currentUid || currentIsDemo || typeof window === 'undefined') {
      setStudentNotices([]);
      return;
    }

    const storageKey = `quantaly_pushed_notices_v1_${currentUid}`;
    const loadSeen = (): Set<string> => {
      try {
        const raw = sessionStorage.getItem(storageKey);
        if (!raw) return new Set();
        const arr = JSON.parse(raw) as unknown;
        return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === 'string')) : new Set();
      } catch {
        return new Set();
      }
    };
    const saveSeen = (set: Set<string>) => {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(Array.from(set).slice(-120)));
      } catch {
        // ignore storage quota
      }
    };

    let active = true;
    const seenIds = loadSeen();

    const syncNotices = async () => {
      if (!active) return;
      try {
        const list = await campusService.fetchMyNotices();
        if (!active) return;
        setStudentNotices(list);

        let updatedSeen = false;
        for (const notice of list) {
          if (!seenIds.has(notice.id)) {
            seenIds.add(notice.id);
            updatedSeen = true;
            addNotification(
              notice.title,
              notice.message,
              notice.category === 'fee_accepted' ||
                notice.category === 'voucher_redeemed' ||
                notice.category === 'waiver_approved' ||
                notice.category === 'access_restored'
                ? 'reward'
                : 'message',
              {
                targetTab: notice.actionTab || 'campus',
                showToast: true,
                playSound: true,
                actionLabel: 'Apri Polo & Tornei',
              }
            );
          }
        }
        if (updatedSeen) saveSeen(seenIds);
      } catch {
        // Silent fallback when preview Admin SDK is unconfigured
      }
    };

    void syncNotices();

    const onUpdatedEvent = () => void syncNotices();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void syncNotices();
    };
    window.addEventListener(CAMPUS_NOTICES_UPDATED_EVENT, onUpdatedEvent);
    document.addEventListener('visibilitychange', onVisibility);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncNotices();
      }
    }, 25_000);

    return () => {
      active = false;
      window.removeEventListener(CAMPUS_NOTICES_UPDATED_EVENT, onUpdatedEvent);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [currentUid, currentIsDemo, currentMiurCode, addNotification]);

  const handleAcknowledgeStudentNotice = useCallback(async (noticeId: string) => {
    setStudentNotices((prev) => prev.filter((n) => n.id !== noticeId));
    try {
      await campusService.acknowledgeNotice(noticeId);
    } catch {
      // Keep UI responsive; next sync will reconcile if needed
    }
  }, []);

  // Subscribe to real Firestore Marketplace catalog, user purchases, and $QNT ledger
  useEffect(() => {
    if (!currentUid) {
      setTransactions([]);
      setPurchasedItemIds([]);
      setVaultRecords({});
      setNotifications([]);
      return;
    }

    const unsubCatalog = marketplaceService.subscribeCatalog(currentIsDemo, setMarketplaceItems);
    const unsubPurchases = marketplaceService.subscribePurchasedIds(
      currentUid,
      currentIsDemo,
      setPurchasedItemIds
    );
    const unsubVault = marketplaceService.subscribeVaultRecords(
      currentUid,
      currentIsDemo,
      setVaultRecords
    );
    const unsubLedger = ledgerService.subscribeTransactions(
      currentUid,
      currentIsDemo,
      setTransactions
    );

    // Idempotently organize & seed official Firestore collections on first authenticated session
    if (!currentIsDemo && typeof window !== 'undefined') {
      const bootFlag = 'quantaly_firestore_bootstrapped_v31';
      if (!sessionStorage.getItem(bootFlag)) {
        sessionStorage.setItem(bootFlag, '1');
        void (async () => {
          try {
            const headers = await getFirebaseAuthHeaders();
            if (!headers.Authorization) return;
            await fetch('/api/admin/bootstrap-firestore', {
              method: 'POST',
              headers,
            });
          } catch {
            // Silent non-blocking bootstrap
          }
        })();
      }
    }

    return () => {
      unsubCatalog();
      unsubPurchases();
      unsubVault();
      unsubLedger();
    };
  }, [currentUid, currentIsDemo]);

  const handleConnectWorkspace = useCallback(async (): Promise<boolean> => {
    setIsConnectingWorkspace(true);
    try {
      const { accessToken } = await signInWithGoogleWorkspace();
      if (accessToken) {
        setWorkspaceConnected(true);
        addNotification(
          'Google Workspace connesso',
          'Classroom, Calendar, Tasks, Meet e Drive sono sincronizzati.',
          'calendar',
          { targetTab: 'workspace' }
        );
        toast({
          title: 'Google Workspace connesso',
          description: 'Classroom, Calendar, Tasks, Meet e Drive sono sincronizzati.',
          variant: 'success',
          iconSrc: APP_LOGO_PATH,
        });
        return true;
      }
      toast({
        title: 'Permessi incompleti',
        description: 'Concedi l’accesso a Google Workspace nel popup per sincronizzare i dati.',
        variant: 'warning',
      });
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Connessione Google Workspace annullata.';
      toast({
        title: 'Connessione non riuscita',
        description: msg,
        variant: 'error',
      });
      return false;
    } finally {
      setIsConnectingWorkspace(false);
    }
  }, [addNotification, toast]);

  const handleRewardTokens = useCallback(
    async (
      amount: number,
      reason: string,
      serverSynced?: { newBalance?: number; transaction?: TokenTransaction }
    ) => {
      if (amount <= 0 || !currentUser) return;

      if (serverSynced?.newBalance !== undefined || !currentUser.isDemoUser) {
        const nextBalance = serverSynced?.newBalance ?? currentUser.qntTokens + amount;
        const tx: TokenTransaction = serverSynced?.transaction ?? {
          id: `tx-srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'credit',
          amount,
          reason,
          balanceAfter: nextBalance,
          timestamp: new Date().toISOString(),
        };
        ledgerService.recordLocalTransaction(currentUser.uid, tx);
        setCurrentUser((prev) => (prev ? { ...prev, qntTokens: nextBalance } : prev));
        setTransactions((prev) => (prev.some((t) => t.id === tx.id) ? prev : [tx, ...prev]));
        addNotification('Punti $QNT accreditati', `+${amount} $QNT per ${reason}`, 'reward', {
          targetTab: 'marketplace',
        });
        toast({
          title: `+${amount} $QNT accreditati`,
          description: reason,
          variant: 'success',
          iconSrc: APP_LOGO_PATH,
        });
        return;
      }

      const { newBalance, transaction } = await ledgerService.creditTokens({
        uid: currentUser.uid,
        currentBalance: currentUser.qntTokens,
        amount,
        reason,
        isDemoUser: currentUser.isDemoUser,
      });

      setCurrentUser((prev) => (prev ? { ...prev, qntTokens: newBalance } : prev));
      setTransactions((prev) =>
        prev.some((t) => t.id === transaction.id) ? prev : [transaction, ...prev]
      );

      addNotification('Punti $QNT accreditati', `+${amount} $QNT per ${reason}`, 'reward', {
        targetTab: 'marketplace',
      });
      toast({
        title: `+${amount} $QNT accreditati`,
        description: reason,
        variant: 'success',
        iconSrc: APP_LOGO_PATH,
      });
    },
    [currentUser, addNotification, toast]
  );

  const handleSendInvite = useCallback(
    async (targetUidOrEmail: string, targetName: string) => {
      if (!currentUser) return;
      const created = await communityService.sendInvite(currentUser, targetUidOrEmail);
      setInvites((prev) => [...prev, created]);
      addNotification(
        'Invito inviato',
        `Richiesta di connessione inviata a ${targetName}.`,
        'invite',
        { targetTab: 'community' }
      );
      toast({
        title: 'Invito inviato',
        description: `Richiesta di connessione inviata a ${targetName}.`,
        variant: 'info',
        iconSrc: APP_LOGO_PATH,
      });
    },
    [currentUser, addNotification, toast]
  );

  const handleBuyMarketplaceItem = useCallback(
    async (item: MarketplaceItem): Promise<boolean> => {
      if (!currentUser) return false;
      try {
        const { newBalance, transaction } = await marketplaceService.purchaseItem({
          buyer: currentUser,
          item,
        });
        ledgerService.recordLocalTransaction(currentUser.uid, transaction);
        setCurrentUser((prev) => (prev ? { ...prev, qntTokens: newBalance } : prev));
        setPurchasedItemIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
        setVaultRecords((prev) => ({
          ...prev,
          [item.id]: {
            ...(prev[item.id] || {}),
            itemId: item.id,
            title: item.title,
            subject: item.subject,
            type: item.type,
            author: item.author,
            priceQnt: item.priceQnt,
            purchasedAt: transaction.timestamp,
            ...(item.extractedText ? { extractedText: item.extractedText } : {}),
          },
        }));
        setTransactions((prev) =>
          prev.some((t) => t.id === transaction.id) ? prev : [transaction, ...prev]
        );
        addNotification(
          'Acquisto completato',
          `Sbloccato "${item.title}" per ${item.priceQnt} $QNT.`,
          'reward',
          { targetTab: 'marketplace' }
        );
        toast({
          title: 'Risorsa sbloccata',
          description: `Scalati ${item.priceQnt} $QNT dal tuo saldo.`,
          variant: 'success',
          iconSrc: APP_LOGO_PATH,
        });
        return true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Acquisto non riuscito.';
        toast({
          title: 'Transazione rifiutata',
          description: msg,
          variant: 'error',
        });
        return false;
      }
    },
    [currentUser, addNotification, toast]
  );

  const handlePublishMarketplaceItem = useCallback(
    async (newItemData: NewMarketplaceItemInput): Promise<boolean> => {
      if (!currentUser) return false;
      try {
        const { item: created, newBalance, rewardTransaction } = await marketplaceService.publishItem(
          currentUser,
          newItemData
        );
        setMarketplaceItems((prev) =>
          prev.some((item) => item.id === created.id) ? prev : [created, ...prev]
        );
        await handleRewardTokens(50, `Pubblicazione appunti "${created.title}"`, {
          newBalance,
          transaction: rewardTransaction,
        });
        return true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Pubblicazione non riuscita.';
        toast({
          title: 'Errore pubblicazione',
          description: msg,
          variant: 'error',
        });
        return false;
      }
    },
    [currentUser, handleRewardTokens, toast]
  );

  const handleMarkNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const handleSelectNotification = useCallback((notif: QuantalyNotification) => {
    setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
    if (notif.targetTab && VALID_SHORTCUT_TABS.has(notif.targetTab)) {
      setActiveTab(notif.targetTab);
    }
  }, []);

  const handleSendTestNotification = useCallback(() => {
    addNotification(
      'Notifiche Quantaly attive',
      'Riceverai avvisi con il logo Quantaly per nuovi messaggi, quiz, inviti e riunioni.',
      'login',
      {
        targetTab: 'dashboard',
        showToast: true,
        playSound: true,
      }
    );
  }, [addNotification]);

  const handleLogout = useCallback(async () => {
    if (currentUser?.uid && typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(`quantaly_login_notified_v1_${currentUser.uid}`);
      } catch {
        // ignore
      }
    }
    try {
      await signOut(auth);
    } catch {
      // ignore if user was in demo mode
    }
    campusService.clearActivePassSession();
    setCachedAccessToken(null);
    setWorkspaceConnected(false);
    setStudentNotices([]);
    setCurrentUser(null);
    setActiveTab('dashboard');
    toast({
      title: 'Sessione chiusa',
      description: 'Disconnessione effettuata correttamente.',
      variant: 'info',
    });
  }, [currentUser?.uid, toast]);

  const handleSaveVaultRecord = useCallback(
    async (record: VaultItemRecord): Promise<VaultItemRecord> => {
      if (!currentUser) return record;
      const saved = await marketplaceService.saveVaultRecord(
        currentUser.uid,
        currentUser.isDemoUser,
        record
      );
      setVaultRecords((prev) => ({
        ...prev,
        [saved.itemId]: saved,
      }));
      return saved;
    },
    [currentUser]
  );

  return {
    currentUser,
    setCurrentUser,
    activeTab,
    setActiveTab,
    marketplaceItems,
    purchasedItemIds,
    vaultRecords,
    transactions,
    invites,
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
  };
}
