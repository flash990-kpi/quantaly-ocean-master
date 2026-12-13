import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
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

  async creditTokens(params: {
    uid: string;
    currentBalance: number;
    amount: number;
    reason: string;
    itemId?: string;
    counterparty?: string;
    isDemoUser?: boolean;
  }): Promise<{ newBalance: number; transaction: TokenTransaction }> {
    const { uid, currentBalance, amount, reason, itemId, counterparty, isDemoUser } = params;
    const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const timestamp = new Date().toISOString();
    const fallbackBalance = currentBalance + amount;

    const baseTx: TokenTransaction = {
      id: txId,
      type: 'credit',
      amount,
      reason,
      balanceAfter: fallbackBalance,
      itemId,
      counterparty,
      timestamp,
    };

    if (isDemoUser || !uid) {
      this.recordLocalTransaction(uid, baseTx);
      return { newBalance: fallbackBalance, transaction: baseTx };
    }

    try {
      const userRef = doc(db, 'users', uid);
      const txRef = doc(db, `users/${uid}/transactions`, txId);

      const newBalance = await withFirestoreTimeout(
        runTransaction(db, async (tx) => {
          const userSnap = await tx.get(userRef);
          const existingTokens =
            userSnap.exists() && typeof userSnap.data().qntTokens === 'number'
              ? (userSnap.data().qntTokens as number)
              : currentBalance;
          const computed = existingTokens + amount;
          tx.set(userRef, { qntTokens: computed }, { merge: true });
          tx.set(txRef, {
            type: 'credit',
            amount,
            reason,
            balanceAfter: computed,
            ...(itemId ? { itemId } : {}),
            ...(counterparty ? { counterparty } : {}),
            timestamp,
          });
          return computed;
        }),
        3000
      );

      const finalTx: TokenTransaction = { ...baseTx, balanceAfter: newBalance };
      this.recordLocalTransaction(uid, finalTx);
      return { newBalance, transaction: finalTx };
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, `users/${uid}/transactions/${txId}`);
      this.recordLocalTransaction(uid, baseTx);
      void withFirestoreTimeout(
        setDoc(doc(db, 'users', uid), { qntTokens: fallbackBalance }, { merge: true }),
        2000
      ).catch(() => {});
      return { newBalance: fallbackBalance, transaction: baseTx };
    }
  },
};
