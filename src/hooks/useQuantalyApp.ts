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
  requestNotificationPermission,
} from '@/lib/notifications';
import { APP_LOGO_PATH, INITIAL_MARKETPLACE_ITEMS } from '@/config/defaults';
import { communityService } from '@/services/communityService';
import { ledgerService } from '@/services/ledgerService';
import { marketplaceService } from '@/services/marketplaceService';
import { useToast } from '@/context/ToastContext';
import type {
  AppTabId,
  MarketplaceItem,
  NewMarketplaceItemInput,
  NotificationType,
  QuantalyNotification,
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
  'profile',
  'pitch',
  'legal',
]);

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
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(false);
  const [isConnectingWorkspace, setIsConnectingWorkspace] = useState(false);

  // Boot side effects: PWA App Shortcut (?tab=...), Firestore connectivity check, reactive Workspace token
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
    return () => unsubToken();
  }, []);

  const currentUid = currentUser?.uid ?? null;
  const currentIsDemo = currentUser?.isDemoUser;

  // Subscribe to real Firestore Marketplace catalog, user purchases, and $QNT ledger
  useEffect(() => {
    if (!currentUid) {
      setTransactions([]);
      setPurchasedItemIds([]);
      setVaultRecords({});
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

  const handleConnectWorkspace = useCallback(async (): Promise<boolean> => {
    setIsConnectingWorkspace(true);
    try {
      const { accessToken } = await signInWithGoogleWorkspace();
      if (accessToken) {
        setWorkspaceConnected(true);
        toast({
          title: 'Google Workspace connesso',
          description: 'Classroom, Calendar, Tasks, Meet e Drive sono sincronizzati.',
          variant: 'success',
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
  }, [toast]);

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
        addNotification('Punti $QNT accreditati', `+${amount} $QNT per ${reason}`, 'reward');
        toast({
          title: `+${amount} $QNT accreditati`,
          description: reason,
          variant: 'success',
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

      addNotification('Punti $QNT accreditati', `+${amount} $QNT per ${reason}`, 'reward');
      toast({
        title: `+${amount} $QNT accreditati`,
        description: reason,
        variant: 'success',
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
          'reward'
        );
        toast({
          title: 'Risorsa sbloccata',
          description: `Scalati ${item.priceQnt} $QNT dal tuo saldo.`,
          variant: 'success',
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

  const handleLogout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore if user was in demo mode
    }
    setCachedAccessToken(null);
    setWorkspaceConnected(false);
    setCurrentUser(null);
    setActiveTab('dashboard');
    toast({
      title: 'Sessione chiusa',
      description: 'Disconnessione effettuata correttamente.',
      variant: 'info',
    });
  }, [toast]);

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
  };
}
