import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType, withFirestoreTimeout } from '@/lib/firebase';
import type { TokenTransaction } from '@/types';

const LOCAL_LEDGER_PREFIX = 'quantaly_ledger_v2_';

function readLocalLedger(uid: string): TokenTransaction[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_LEDGER_PREFIX}${uid || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TokenTransaction[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalLedger(uid: string, items: TokenTransaction[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      `${LOCAL_LEDGER_PREFIX}${uid || 'guest'}`,
      JSON.stringify(items.slice(0, 100))
    );
  } catch {
    // ignore storage quota errors
  }
}

export const ledgerService = {
  recordLocalTransaction(uid: string, tx: TokenTransaction): void {
    const existing = readLocalLedger(uid);
    if (!existing.some((item) => item.id === tx.id)) {
      writeLocalLedger(uid, [tx, ...existing]);
    }
  },

  async listTransactions(uid: string, isDemoUser?: boolean): Promise<TokenTransaction[]> {
    const local = readLocalLedger(uid);
    if (isDemoUser || !uid) {
      return local;
    }
    try {
      const q = query(
        collection(db, `users/${uid}/transactions`),
        orderBy('timestamp', 'desc'),
        limit(50)
      );
      const snap = await withFirestoreTimeout(getDocs(q), 3000);
      const remote = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TokenTransaction, 'id'>),
      }));
      return remote.length > 0 ? remote : local;
    } catch (error) {
      logFirestoreError(error, OperationType.LIST, `users/${uid}/transactions`);
      return local;
    }
  },

  subscribeTransactions(
    uid: string,
    isDemoUser: boolean | undefined,
    onData: (txs: TokenTransaction[]) => void
  ): () => void {
    const local = readLocalLedger(uid);
    if (local.length > 0) {
      onData(local);
    }

    if (isDemoUser || !uid) {
      return () => {};
    }

    const q = query(
      collection(db, `users/${uid}/transactions`),
      orderBy('timestamp', 'desc'),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        const remote = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TokenTransaction, 'id'>),
        }));
        const remoteIds = new Set(remote.map((r) => r.id));
        const localOnly = readLocalLedger(uid).filter((l) => !remoteIds.has(l.id));
        const merged = [...localOnly, ...remote];
        writeLocalLedger(uid, merged);
        onData(merged);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, `users/${uid}/transactions`);
      }
    );
  },

  /**
   * Demo-mode local ledger credit only.
   * For authenticated Firebase users, all `$QNT` credits/debits are strictly executed
   * server-side via Firebase Admin SDK (`/api/marketplace/buy`, `/api/marketplace/publish`, `/api/awards/wall`).
   */
  async creditTokens(params: {
    uid: string;
    currentBalance: number;
    amount: number;
    reason: string;
    itemId?: string;
    counterparty?: string;
    isDemoUser?: boolean;
  }): Promise<{ newBalance: number; transaction: TokenTransaction }> {
    const { uid, currentBalance, amount, reason, itemId, counterparty } = params;
    const txId = `tx-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const timestamp = new Date().toISOString();
    const nextBalance = currentBalance + amount;

    const tx: TokenTransaction = {
      id: txId,
      type: 'credit',
      amount,
      reason,
      balanceAfter: nextBalance,
      itemId,
      counterparty,
      timestamp,
    };

    this.recordLocalTransaction(uid, tx);
    return { newBalance: nextBalance, transaction: tx };
  },
};
