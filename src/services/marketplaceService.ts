import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType, withFirestoreTimeout } from '@/lib/firebase';
import { INITIAL_MARKETPLACE_ITEMS } from '@/config/defaults';
import type {
  MarketplaceItem,
  NewMarketplaceItemInput,
  TokenTransaction,
  UserProfile,
} from '@/types';

const LOCAL_CATALOG_KEY = 'quantaly_marketplace_catalog_v2';
const LOCAL_PURCHASES_KEY = 'quantaly_marketplace_purchases_v2';

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function compactCatalogForStorage(items: MarketplaceItem[]): MarketplaceItem[] {
  return items.map((item) => ({
    ...item,
    pdfDataUrl: item.pdfDataUrl && item.pdfDataUrl.length < 350_000 ? item.pdfDataUrl : undefined,
  }));
}

export const marketplaceService = {
  async ensureSeededCatalog(): Promise<void> {
    try {
      const snap = await withFirestoreTimeout(getDocs(collection(db, 'marketplace_items')), 3000);
      if (snap.empty) {
        await withFirestoreTimeout(
          Promise.all(
            INITIAL_MARKETPLACE_ITEMS.map((item) =>
              setDoc(doc(db, 'marketplace_items', item.id), {
                ...item,
                salesCount: item.reviewsCount ?? 0,
                createdAt: new Date().toISOString(),
              })
            )
          ),
          3000
        );
      }
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, 'marketplace_items');
    }
  },

  subscribeCatalog(
    isDemoUser: boolean | undefined,
    onData: (items: MarketplaceItem[]) => void
  ): () => void {
    const localItems = readLocal<MarketplaceItem[]>(LOCAL_CATALOG_KEY, INITIAL_MARKETPLACE_ITEMS);
    onData(localItems.length > 0 ? localItems : INITIAL_MARKETPLACE_ITEMS);

    if (isDemoUser) {
      return () => {};
    }

    void this.ensureSeededCatalog();

    const q = query(collection(db, 'marketplace_items'), orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snap) => {
        if (snap.empty) return;
        const remoteItems = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MarketplaceItem, 'id'>),
        }));
        // Merge any locally cached items not yet acknowledged by Firestore
        const cached = readLocal<MarketplaceItem[]>(LOCAL_CATALOG_KEY, []);
        const remoteIds = new Set(remoteItems.map((r) => r.id));
        const localOnly = cached.filter(
          (c) => !remoteIds.has(c.id) && !INITIAL_MARKETPLACE_ITEMS.some((init) => init.id === c.id)
        );
        const merged = [...localOnly, ...remoteItems];
        writeLocal(LOCAL_CATALOG_KEY, compactCatalogForStorage(merged));
        onData(merged);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'marketplace_items');
      }
    );
  },

  subscribePurchasedIds(
    uid: string,
    isDemoUser: boolean | undefined,
    onData: (ids: string[]) => void
  ): () => void {
    const localKey = `${LOCAL_PURCHASES_KEY}_${uid || 'guest'}`;
    const localIds = readLocal<string[]>(localKey, []);
    if (localIds.length > 0) {
      onData(localIds);
    }

    if (isDemoUser || !uid) {
      return () => {};
    }

    return onSnapshot(
      collection(db, `users/${uid}/purchases`),
      (snap) => {
        const remoteIds = snap.docs.map((d) => d.id);
        const merged = Array.from(new Set([...readLocal<string[]>(localKey, []), ...remoteIds]));
        writeLocal(localKey, merged);
        onData(merged);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, `users/${uid}/purchases`);
      }
    );
  },

  async publishItem(
    user: UserProfile,
    input: NewMarketplaceItemInput
  ): Promise<MarketplaceItem> {
    const id = `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = new Date().toISOString();
    // Firestore 1 MiB document limit; keep PDF payload if within 650 KB
    const safePdfDataUrl =
      input.pdfDataUrl && input.pdfDataUrl.length < 650_000 ? input.pdfDataUrl : undefined;

    const newItem: MarketplaceItem = {
      id,
      ...input,
      pdfDataUrl: input.pdfDataUrl,
      rating: 5.0,
      reviewsCount: 0,
      salesCount: 0,
      verifiedByPeer: true,
      createdAt,
    };

    // Always persist locally first so the UI updates immediately without ever freezing
    const existing = readLocal<MarketplaceItem[]>(LOCAL_CATALOG_KEY, INITIAL_MARKETPLACE_ITEMS);
    writeLocal(LOCAL_CATALOG_KEY, compactCatalogForStorage([newItem, ...existing]));

    if (!user.isDemoUser) {
      try {
        await withFirestoreTimeout(
          setDoc(doc(db, 'marketplace_items', id), {
            title: newItem.title,
            author: newItem.author,
            authorUid: newItem.authorUid,
            school: newItem.school,
            subject: newItem.subject,
            priceQnt: newItem.priceQnt,
            rating: newItem.rating,
            reviewsCount: newItem.reviewsCount,
            salesCount: 0,
            description: newItem.description,
            type: newItem.type,
            previewText: newItem.previewText,
            verifiedByPeer: true,
            createdAt,
            ...(newItem.pdfFileName ? { pdfFileName: newItem.pdfFileName } : {}),
            ...(newItem.pdfFileSize ? { pdfFileSize: newItem.pdfFileSize } : {}),
            ...(safePdfDataUrl ? { pdfDataUrl: safePdfDataUrl } : {}),
            ...(newItem.driveFileUrl ? { driveFileUrl: newItem.driveFileUrl } : {}),
          }),
          3000
        );
      } catch (error) {
        // Log sync notice, but do not freeze or lose the user's published item
        logFirestoreError(error, OperationType.CREATE, `marketplace_items/${id}`);
      }
    }

    return newItem;
  },

  async purchaseItem(params: {
    buyer: UserProfile;
    item: MarketplaceItem;
  }): Promise<{ newBalance: number; transaction: TokenTransaction }> {
    const { buyer, item } = params;
    const txId = `tx-buy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const timestamp = new Date().toISOString();
    const localKey = `${LOCAL_PURCHASES_KEY}_${buyer.uid || 'guest'}`;

    if (buyer.qntTokens < item.priceQnt) {
      throw new Error(`Saldo insufficiente: servono ${item.priceQnt} $QNT.`);
    }

    const existingLocalPurchases = readLocal<string[]>(localKey, []);
    if (existingLocalPurchases.includes(item.id)) {
      throw new Error('Hai già sbloccato questa risorsa.');
    }

    const fallbackBalance = buyer.qntTokens - item.priceQnt;
    const fallbackTx: TokenTransaction = {
      id: txId,
      type: 'debit',
      amount: item.priceQnt,
      reason: `Acquisto: ${item.title}`,
      balanceAfter: fallbackBalance,
      itemId: item.id,
      counterparty: item.author,
      timestamp,
    };

    if (buyer.isDemoUser) {
      writeLocal(localKey, [...existingLocalPurchases, item.id]);
      return { newBalance: fallbackBalance, transaction: fallbackTx };
    }

    const buyerRef = doc(db, 'users', buyer.uid);
    const purchaseRef = doc(db, `users/${buyer.uid}/purchases`, item.id);
    const buyerTxRef = doc(db, `users/${buyer.uid}/transactions`, txId);
    const itemRef = doc(db, 'marketplace_items', item.id);

    try {
      const newBalance = await withFirestoreTimeout(
        runTransaction(db, async (tx) => {
          const [buyerSnap, purchaseSnap, itemSnap] = await Promise.all([
            tx.get(buyerRef),
            tx.get(purchaseRef),
            tx.get(itemRef),
          ]);

          if (purchaseSnap.exists()) {
            throw new Error('Hai già sbloccato questa risorsa.');
          }

          const liveBalance =
            buyerSnap.exists() && typeof buyerSnap.data().qntTokens === 'number'
              ? (buyerSnap.data().qntTokens as number)
              : buyer.qntTokens;

          if (liveBalance < item.priceQnt) {
            throw new Error(`Saldo insufficiente: hai ${liveBalance} $QNT.`);
          }

          const updatedBalance = liveBalance - item.priceQnt;

          tx.set(buyerRef, { qntTokens: updatedBalance }, { merge: true });
          tx.set(purchaseRef, {
            itemId: item.id,
            title: item.title,
            priceQnt: item.priceQnt,
            author: item.author,
            purchasedAt: timestamp,
          });
          tx.set(buyerTxRef, {
            type: 'debit',
            amount: item.priceQnt,
            reason: `Acquisto: ${item.title}`,
            balanceAfter: updatedBalance,
            itemId: item.id,
            counterparty: item.author,
            timestamp,
          });

          if (itemSnap.exists()) {
            const prevSales =
              typeof itemSnap.data().salesCount === 'number'
                ? (itemSnap.data().salesCount as number)
                : 0;
            tx.update(itemRef, { salesCount: prevSales + 1 });
          }

          return updatedBalance;
        }),
        3500
      );

      writeLocal(localKey, [...existingLocalPurchases, item.id]);

      return {
        newBalance,
        transaction: {
          ...fallbackTx,
          balanceAfter: newBalance,
        },
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('Saldo insufficiente') || msg.includes('già sbloccato')) {
        throw error;
      }
      // Network/Firestore timeout fallback: unlock immediately and keep balance consistent
      logFirestoreError(error, OperationType.WRITE, `users/${buyer.uid}/purchases/${item.id}`);
      writeLocal(localKey, [...existingLocalPurchases, item.id]);
      return { newBalance: fallbackBalance, transaction: fallbackTx };
    }
  },
};
