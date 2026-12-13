/**
 * Quantaly Local-First IndexedDB Vault (v3.0)
 * Moves heavy unlocked PDF blobs, permanently converted BES/DSA PDFs, and extracted texts
 * out of localStorage (5 MB ceiling) into IndexedDB (hundreds of MB, 0ms offline study).
 */

const DB_NAME = 'quantaly_local_vault_v3';
const DB_VERSION = 1;
const STORE_VAULT_BLOBS = 'vault_blobs';
const STORE_MARKETPLACE_CONTENTS = 'marketplace_contents';

export interface StoredVaultBlob {
  key: string; // `${uid}::${itemId}`
  uid: string;
  itemId: string;
  extractedText?: string;
  originalPdfDataUrl?: string;
  convertedPdfDataUrl?: string;
  convertedPdfFileName?: string;
  convertedPageCount?: number;
  convertedProfileSummary?: string;
  convertedAt?: string;
  updatedAt: number;
}

export interface StoredPrivateContent {
  itemId: string;
  pdfDataUrl?: string;
  extractedText?: string;
  cachedAt: number;
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_VAULT_BLOBS)) {
          const store = db.createObjectStore(STORE_VAULT_BLOBS, { keyPath: 'key' });
          store.createIndex('by_uid', 'uid', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_MARKETPLACE_CONTENTS)) {
          db.createObjectStore(STORE_MARKETPLACE_CONTENTS, { keyPath: 'itemId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export const localVaultDb = {
  async saveVaultBlob(blob: Omit<StoredVaultBlob, 'key' | 'updatedAt'>): Promise<void> {
    const db = await openVaultDb();
    if (!db) return;
    const key = `${blob.uid}::${blob.itemId}`;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_VAULT_BLOBS, 'readwrite');
        const store = tx.objectStore(STORE_VAULT_BLOBS);
        const getReq = store.get(key);
        getReq.onsuccess = () => {
          const prev = (getReq.result as StoredVaultBlob | undefined) || {
            key,
            uid: blob.uid,
            itemId: blob.itemId,
            updatedAt: Date.now(),
          };
          store.put({
            ...prev,
            ...blob,
            key,
            updatedAt: Date.now(),
          });
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async listVaultBlobsForUser(uid: string): Promise<Record<string, StoredVaultBlob>> {
    const db = await openVaultDb();
    if (!db || !uid) return {};
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_VAULT_BLOBS, 'readonly');
        const store = tx.objectStore(STORE_VAULT_BLOBS);
        const idx = store.index('by_uid');
        const req = idx.getAll(uid);
        req.onsuccess = () => {
          const map: Record<string, StoredVaultBlob> = {};
          for (const row of (req.result as StoredVaultBlob[]) || []) {
            map[row.itemId] = row;
          }
          resolve(map);
        };
        req.onerror = () => resolve({});
      } catch {
        resolve({});
      }
    });
  },

  async savePrivateContent(content: Omit<StoredPrivateContent, 'cachedAt'>): Promise<void> {
    const db = await openVaultDb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_MARKETPLACE_CONTENTS, 'readwrite');
        tx.objectStore(STORE_MARKETPLACE_CONTENTS).put({
          ...content,
          cachedAt: Date.now(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async getPrivateContent(itemId: string): Promise<StoredPrivateContent | null> {
    const db = await openVaultDb();
    if (!db || !itemId) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_MARKETPLACE_CONTENTS, 'readonly');
        const req = tx.objectStore(STORE_MARKETPLACE_CONTENTS).get(itemId);
        req.onsuccess = () => resolve((req.result as StoredPrivateContent) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  },

  async clearAll(): Promise<void> {
    const db = await openVaultDb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction([STORE_VAULT_BLOBS, STORE_MARKETPLACE_CONTENTS], 'readwrite');
        tx.objectStore(STORE_VAULT_BLOBS).clear();
        tx.objectStore(STORE_MARKETPLACE_CONTENTS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },
};
