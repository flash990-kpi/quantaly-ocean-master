import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  db,
  getFirebaseAuthHeaders,
  logFirestoreError,
  OperationType,
  withFirestoreTimeout,
} from '@/lib/firebase';
import { INITIAL_MARKETPLACE_ITEMS } from '@/config/defaults';
import { getSeedMarketplaceItemById } from '@/data/seedMarketplaceCatalog';
import { localVaultDb } from '@/lib/localVaultDb';
import type {
  MarketplaceItem,
  NewMarketplaceItemInput,
  TokenTransaction,
  UserProfile,
  VaultItemRecord,
} from '@/types';

const LOCAL_CATALOG_KEY = 'quantaly_marketplace_catalog_v4';
const LOCAL_PURCHASES_KEY = 'quantaly_marketplace_purchases_v2';
const LOCAL_VAULT_META_KEY = 'quantaly_marketplace_vault_meta_v3';
const LOCAL_HASH_INDEX_KEY = 'quantaly_marketplace_hashes_v3';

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

/**
 * Strips heavy Base64 PDF blobs and full extracted text from catalog metadata lists
 * so catalog subscriptions stay ultra-lightweight (~1 KB/item instead of ~650 KB/item).
 */
function stripCatalogHeavyFields(item: MarketplaceItem): MarketplaceItem {
  const { pdfDataUrl: _pdf, extractedText: _txt, ...lightweight } = item;
  void _pdf;
  void _txt;
  return {
    ...lightweight,
    hasPrivateContent: Boolean(item.hasPrivateContent || item.pdfDataUrl || item.extractedText),
  };
}

/**
 * Computes a deterministic SHA-256 fingerprint for demo/local duplicate prevention.
 * For authenticated users, the authoritative SHA-256 deduplication runs server-side in /api/marketplace/publish.
 */
async function computeContentHash(material: string): Promise<string> {
  const normalized = material.trim();
  if (!normalized || typeof crypto === 'undefined' || !crypto.subtle) {
    return '';
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const marketplaceService = {
  subscribeCatalog(
    isDemoUser: boolean | undefined,
    onData: (items: MarketplaceItem[]) => void
  ): () => void {
    const lightSeeds = INITIAL_MARKETPLACE_ITEMS.map(stripCatalogHeavyFields);
    const localItems = readLocal<MarketplaceItem[]>(LOCAL_CATALOG_KEY, lightSeeds);
    const mergedInitial =
      localItems.length > 0
        ? [
            ...localItems,
            ...lightSeeds.filter((seed) => !localItems.some((item) => item.id === seed.id)),
          ]
        : lightSeeds;
    onData(mergedInitial);

    if (isDemoUser) {
      return () => {};
    }

    // Bounded query (limit 60) fetching strictly lightweight metadata (zero Base64 PDF egress)
    const q = query(collection(db, 'marketplace_items'), orderBy('createdAt', 'desc'), limit(60));
    return onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          onData(lightSeeds);
          return;
        }
        const remoteItems = snap.docs.map((d) => {
          const raw = { id: d.id, ...(d.data() as Omit<MarketplaceItem, 'id'>) };
          return stripCatalogHeavyFields(raw);
        });
        const merged =
          remoteItems.length > 0
            ? [
                ...remoteItems,
                ...lightSeeds.filter((seed) => !remoteItems.some((r) => r.id === seed.id)),
              ]
            : lightSeeds;
        writeLocal(LOCAL_CATALOG_KEY, merged);
        onData(merged);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'marketplace_items');
      }
    );
  },

  /**
   * Fetches paywall-gated private PDF & extracted text from `marketplace_contents/{itemId}`
   * ONLY after ownership/purchase is verified by Firestore Security Rules, with IndexedDB caching.
   * For official Quantaly curated seed packs (`seed-*`), resolves their bundled didactic text offline-first.
   */
  async fetchUnlockedContent(
    itemId: string,
    isDemoUser: boolean | undefined
  ): Promise<{ pdfDataUrl?: string; extractedText?: string } | null> {
    if (!itemId) return null;

    // 1. Check Local-First IndexedDB cache first (0ms offline hit)
    const cached = await localVaultDb.getPrivateContent(itemId);
    if (cached && (cached.pdfDataUrl || cached.extractedText)) {
      return {
        pdfDataUrl: cached.pdfDataUrl,
        extractedText: cached.extractedText,
      };
    }

    // 2. Resolve curated launch catalog packs offline-first
    const seedItem = getSeedMarketplaceItemById(itemId);
    if (seedItem && (seedItem.extractedText || seedItem.previewText)) {
      const seedText = seedItem.extractedText || seedItem.previewText;
      await localVaultDb.savePrivateContent({
        itemId,
        extractedText: seedText,
      });
      return { extractedText: seedText };
    }

    if (isDemoUser) return null;

    try {
      const contentSnap = await withFirestoreTimeout(
        getDoc(doc(db, 'marketplace_contents', itemId)),
        3500
      );
      if (contentSnap.exists()) {
        const d = contentSnap.data() as { pdfDataUrl?: string; extractedText?: string };
        if (d.pdfDataUrl || d.extractedText) {
          await localVaultDb.savePrivateContent({
            itemId,
            pdfDataUrl: d.pdfDataUrl,
            extractedText: d.extractedText,
          });
          return {
            pdfDataUrl: d.pdfDataUrl,
            extractedText: d.extractedText,
          };
        }
      }
    } catch (error) {
      logFirestoreError(error, OperationType.GET, `marketplace_contents/${itemId}`);
    }

    return null;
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

  subscribeVaultRecords(
    uid: string,
    isDemoUser: boolean | undefined,
    onData: (records: Record<string, VaultItemRecord>) => void
  ): () => void {
    const localMetaKey = `${LOCAL_VAULT_META_KEY}_${uid || 'guest'}`;
    const localMeta = readLocal<Record<string, VaultItemRecord>>(localMetaKey, {});

    const hydrateAndEmit = async (baseMap: Record<string, VaultItemRecord>) => {
      const idbBlobs = await localVaultDb.listVaultBlobsForUser(uid || 'guest');
      const hydrated: Record<string, VaultItemRecord> = { ...baseMap };
      for (const [itemId, blob] of Object.entries(idbBlobs)) {
        const prev = hydrated[itemId];
        hydrated[itemId] = {
          ...(prev || {
            itemId,
            title: 'Risorsa sbloccata',
            purchasedAt: new Date(blob.updatedAt).toISOString(),
          }),
          extractedText: blob.extractedText || prev?.extractedText,
          convertedPdfDataUrl: blob.convertedPdfDataUrl || prev?.convertedPdfDataUrl,
          convertedPdfFileName: blob.convertedPdfFileName || prev?.convertedPdfFileName,
          convertedPageCount: blob.convertedPageCount ?? prev?.convertedPageCount,
          convertedProfileSummary: blob.convertedProfileSummary || prev?.convertedProfileSummary,
          convertedAt: blob.convertedAt || prev?.convertedAt,
        };
      }
      onData(hydrated);
    };

    void hydrateAndEmit(localMeta);

    if (isDemoUser || !uid) {
      return () => {};
    }

    return onSnapshot(
      collection(db, `users/${uid}/purchases`),
      (snap) => {
        const cached = readLocal<Record<string, VaultItemRecord>>(localMetaKey, {});
        const merged: Record<string, VaultItemRecord> = { ...cached };
        snap.docs.forEach((d) => {
          const remote = d.data() as Partial<VaultItemRecord>;
          const prev = merged[d.id];
          merged[d.id] = {
            itemId: d.id,
            title: remote.title || prev?.title || 'Risorsa sbloccata',
            subject: remote.subject || prev?.subject,
            type: remote.type || prev?.type,
            author: remote.author || prev?.author,
            priceQnt: remote.priceQnt ?? prev?.priceQnt,
            purchasedAt: remote.purchasedAt || prev?.purchasedAt || new Date().toISOString(),
            extractedText: remote.extractedText || prev?.extractedText,
            convertedAt: remote.convertedAt || prev?.convertedAt,
            convertedProfileSummary:
              remote.convertedProfileSummary || prev?.convertedProfileSummary,
            convertedPdfFileName: remote.convertedPdfFileName || prev?.convertedPdfFileName,
            convertedPdfDataUrl: remote.convertedPdfDataUrl || prev?.convertedPdfDataUrl,
            convertedPageCount: remote.convertedPageCount ?? prev?.convertedPageCount,
            convertedSettings: remote.convertedSettings || prev?.convertedSettings,
          };
        });
        const compactMeta: Record<string, VaultItemRecord> = {};
        for (const [k, rec] of Object.entries(merged)) {
          const { convertedPdfDataUrl: _pdf, ...metaOnly } = rec;
          void _pdf;
          compactMeta[k] = metaOnly;
        }
        writeLocal(localMetaKey, compactMeta);
        void hydrateAndEmit(merged);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, `users/${uid}/purchases`);
      }
    );
  },

  /**
   * Persists locally converted BES/DSA accessible PDFs and metadata strictly on-device
   * (IndexedDB + compact localStorage index). Firestore `users/{uid}/purchases` is
   * server-authoritative and read-only from the client in Quantaly v3.1.
   */
  async saveVaultRecord(
    uid: string,
    _isDemoUser: boolean | undefined,
    record: VaultItemRecord
  ): Promise<VaultItemRecord> {
    void _isDemoUser;
    const ownerKey = uid || 'guest';
    const localMetaKey = `${LOCAL_VAULT_META_KEY}_${ownerKey}`;
    const existing = readLocal<Record<string, VaultItemRecord>>(localMetaKey, {});
    const mergedRecord: VaultItemRecord = {
      ...(existing[record.itemId] || {}),
      ...record,
    };

    await localVaultDb.saveVaultBlob({
      uid: ownerKey,
      itemId: mergedRecord.itemId,
      extractedText: mergedRecord.extractedText,
      convertedPdfDataUrl: mergedRecord.convertedPdfDataUrl,
      convertedPdfFileName: mergedRecord.convertedPdfFileName,
      convertedPageCount: mergedRecord.convertedPageCount,
      convertedProfileSummary: mergedRecord.convertedProfileSummary,
      convertedAt: mergedRecord.convertedAt,
    });

    const { convertedPdfDataUrl: _pdf, ...compactMetaOnly } = mergedRecord;
    void _pdf;
    writeLocal(localMetaKey, {
      ...existing,
      [record.itemId]: compactMetaOnly,
    });

    return mergedRecord;
  },

  /**
   * Publishes a Marketplace item via Server-Authoritative `POST /api/marketplace/publish`
   * (Firebase ID Token verified + SHA-256 anti-duplicate + +50 $QNT via Admin SDK).
   */
  async publishItem(
    user: UserProfile,
    input: NewMarketplaceItemInput
  ): Promise<{
    item: MarketplaceItem;
    newBalance: number;
    rewardTransaction: TokenTransaction;
  }> {
    if (user.isDemoUser) {
      const id = `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const createdAt = new Date().toISOString();
      const hashSource =
        input.pdfDataUrl ||
        input.extractedText ||
        `${input.title}::${input.previewText}::${input.description}`;
      const contentHash = await computeContentHash(hashSource);

      if (contentHash) {
        const localHashes = readLocal<string[]>(LOCAL_HASH_INDEX_KEY, []);
        if (localHashes.includes(contentHash)) {
          throw new Error(
            'Questo documento risulta già pubblicato nel Marketplace (controllo anti-duplicati SHA-256).'
          );
        }
        writeLocal(LOCAL_HASH_INDEX_KEY, [...localHashes.slice(-200), contentHash]);
      }

      const hasPrivateContent = Boolean(input.pdfDataUrl || input.extractedText);
      if (hasPrivateContent) {
        await localVaultDb.savePrivateContent({
          itemId: id,
          pdfDataUrl: input.pdfDataUrl,
          extractedText: input.extractedText,
        });
      }

      const item: MarketplaceItem = {
        id,
        title: input.title,
        author: input.author,
        authorUid: input.authorUid,
        school: input.school,
        subject: input.subject,
        priceQnt: input.priceQnt,
        rating: 5.0,
        reviewsCount: 0,
        salesCount: 0,
        description: input.description,
        type: input.type,
        previewText: input.previewText.slice(0, 240),
        pdfFileName: input.pdfFileName,
        pdfFileSize: input.pdfFileSize,
        driveFileUrl: input.driveFileUrl,
        contentHash: contentHash || undefined,
        hasPrivateContent,
        verifiedByPeer: true,
        createdAt,
      };

      const existing = readLocal<MarketplaceItem[]>(LOCAL_CATALOG_KEY, INITIAL_MARKETPLACE_ITEMS);
      writeLocal(LOCAL_CATALOG_KEY, [item, ...existing]);

      const newBalance = user.qntTokens + 50;
      const rewardTransaction: TokenTransaction = {
        id: `tx-pub-demo-${Date.now()}`,
        type: 'credit',
        amount: 50,
        reason: `Pubblicazione appunti "${item.title}"`,
        balanceAfter: newBalance,
        itemId: item.id,
        timestamp: createdAt,
      };
      return { item, newBalance, rewardTransaction };
    }

    const authHeaders = await getFirebaseAuthHeaders();
    const res = await fetch('/api/marketplace/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        title: input.title,
        author: input.author,
        school: input.school,
        subject: input.subject,
        priceQnt: input.priceQnt,
        description: input.description,
        type: input.type,
        previewText: input.previewText,
        pdfFileName: input.pdfFileName,
        pdfFileSize: input.pdfFileSize,
        driveFileUrl: input.driveFileUrl,
        pdfDataUrl: input.pdfDataUrl,
        extractedText: input.extractedText,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Pubblicazione rifiutata dal server (${res.status})`);
    }

    const createdItem = stripCatalogHeavyFields(data.item as MarketplaceItem);

    if (input.pdfDataUrl || input.extractedText) {
      await localVaultDb.savePrivateContent({
        itemId: createdItem.id,
        pdfDataUrl: input.pdfDataUrl,
        extractedText: input.extractedText,
      });
    }

    const existing = readLocal<MarketplaceItem[]>(LOCAL_CATALOG_KEY, INITIAL_MARKETPLACE_ITEMS);
    writeLocal(LOCAL_CATALOG_KEY, [createdItem, ...existing.filter((i) => i.id !== createdItem.id)]);

    return {
      item: createdItem,
      newBalance: typeof data.newBalance === 'number' ? data.newBalance : user.qntTokens + 50,
      rewardTransaction: data.rewardTransaction as TokenTransaction,
    };
  },

  /**
   * Executes an atomic purchase strictly via Server-Authoritative `POST /api/marketplace/buy`
   * (Firebase ID Token verified + Admin SDK transaction + distributed sales shards).
   */
  async purchaseItem(params: {
    buyer: UserProfile;
    item: MarketplaceItem;
  }): Promise<{ newBalance: number; transaction: TokenTransaction }> {
    const { buyer, item } = params;
    const localKey = `${LOCAL_PURCHASES_KEY}_${buyer.uid || 'guest'}`;

    const existingLocalPurchases = readLocal<string[]>(localKey, []);
    if (existingLocalPurchases.includes(item.id)) {
      throw new Error('Hai già sbloccato questa risorsa.');
    }

    const recordLocalVaultEntry = (purchasedAt: string) => {
      const vaultKey = `${LOCAL_VAULT_META_KEY}_${buyer.uid || 'guest'}`;
      const existingVault = readLocal<Record<string, VaultItemRecord>>(vaultKey, {});
      writeLocal(vaultKey, {
        ...existingVault,
        [item.id]: {
          ...(existingVault[item.id] || {}),
          itemId: item.id,
          title: item.title,
          subject: item.subject,
          type: item.type,
          author: item.author,
          priceQnt: item.priceQnt,
          purchasedAt,
        },
      });
    };

    if (buyer.isDemoUser) {
      if (buyer.qntTokens < item.priceQnt) {
        throw new Error(`Saldo insufficiente: servono ${item.priceQnt} $QNT.`);
      }
      const timestamp = new Date().toISOString();
      const newBalance = buyer.qntTokens - item.priceQnt;
      const demoTx: TokenTransaction = {
        id: `tx-buy-demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'debit',
        amount: item.priceQnt,
        reason: `Acquisto: ${item.title}`,
        balanceAfter: newBalance,
        itemId: item.id,
        counterparty: item.author,
        timestamp,
      };
      writeLocal(localKey, [...existingLocalPurchases, item.id]);
      recordLocalVaultEntry(timestamp);
      return { newBalance, transaction: demoTx };
    }

    const authHeaders = await getFirebaseAuthHeaders();
    const res = await fetch('/api/marketplace/buy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ itemId: item.id }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Transazione rifiutata dal server (${res.status})`);
    }

    const purchasedAt = typeof data.purchasedAt === 'string' ? data.purchasedAt : new Date().toISOString();
    writeLocal(localKey, Array.from(new Set([...existingLocalPurchases, item.id])));
    recordLocalVaultEntry(purchasedAt);

    return {
      newBalance: typeof data.newBalance === 'number' ? data.newBalance : buyer.qntTokens - item.priceQnt,
      transaction: data.transaction as TokenTransaction,
    };
  },
};
