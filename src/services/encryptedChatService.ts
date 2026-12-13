import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType, withFirestoreTimeout } from '@/lib/firebase';
import {
  buildConversationPairId,
  decryptMessageE2EE,
  encryptMessageE2EE,
  ensureUserKeyPair,
  normalizeUserCode,
} from '@/lib/cryptoE2E';
import { DEFAULT_SCHOOL_NAME } from '@/config/defaults';
import type { EncryptedContact, EncryptedDirectMessage, UserProfile } from '@/types';

const CONTACTS_CACHE_PREFIX = 'quantaly_e2ee_contacts_v1_';
const MSGS_CACHE_PREFIX = 'quantaly_e2ee_msgs_v1_';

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

export const encryptedChatService = {
  async ensureIdentityRegistered(user: UserProfile): Promise<string> {
    const { publicKeyJwkString } = await ensureUserKeyPair(user.uid);
    if (!user.isDemoUser) {
      void withFirestoreTimeout(
        Promise.all([
          setDoc(
            doc(db, 'users', user.uid),
            {
              userCode: user.userCode,
              publicKeyJwk: publicKeyJwkString,
            },
            { merge: true }
          ),
          setDoc(
            doc(db, 'user_codes', user.userCode),
            {
              uid: user.uid,
              userCode: user.userCode,
              displayName: user.displayName,
              schoolName: user.schoolName,
              role: user.role,
              photoURL: user.photoURL || '',
              publicKeyJwk: publicKeyJwkString,
            },
            { merge: true }
          ),
        ]),
        2500
      ).catch((err) => {
        logFirestoreError(err, OperationType.WRITE, `user_codes/${user.userCode}`);
      });
    }
    return publicKeyJwkString;
  },

  subscribeContacts(
    uid: string,
    isDemoUser: boolean | undefined,
    onData: (contacts: EncryptedContact[]) => void
  ): () => void {
    const cacheKey = `${CONTACTS_CACHE_PREFIX}${uid}`;
    const local = readLocal<EncryptedContact[]>(cacheKey, []);
    if (local.length > 0) onData(local);

    if (isDemoUser || !uid) return () => {};

    return onSnapshot(
      collection(db, `users/${uid}/e2ee_contacts`),
      (snap) => {
        const remote = snap.docs.map((d) => d.data() as EncryptedContact);
        const remoteIds = new Set(remote.map((r) => r.uid));
        const localOnly = readLocal<EncryptedContact[]>(cacheKey, []).filter(
          (c) => !remoteIds.has(c.uid)
        );
        const merged = [...localOnly, ...remote];
        writeLocal(cacheKey, merged);
        onData(merged);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, `users/${uid}/e2ee_contacts`);
      }
    );
  },

  async addContactByCode(user: UserProfile, rawCode: string): Promise<EncryptedContact> {
    const code = normalizeUserCode(rawCode);
    if (!code || code.length < 7) {
      throw new Error('Inserisci un codice utente valido (es. QNT-7K4M92).');
    }
    if (code === user.userCode) {
      throw new Error('Non puoi aggiungere il tuo stesso codice utente.');
    }

    let found: EncryptedContact | null = null;

    if (!user.isDemoUser) {
      try {
        // 1. Direct lookup on user_codes/{code}
        const codeSnap = await withFirestoreTimeout(getDoc(doc(db, 'user_codes', code)), 2500);
        if (codeSnap.exists()) {
          const d = codeSnap.data();
          found = {
            uid: d.uid,
            userCode: d.userCode || code,
            displayName: d.displayName || 'Utente Quantaly',
            schoolName: d.schoolName || DEFAULT_SCHOOL_NAME,
            role: d.role || 'student',
            photoURL: d.photoURL || undefined,
            publicKeyJwk: d.publicKeyJwk || undefined,
            addedAt: new Date().toISOString(),
          };
        } else {
          // 2. Query users collection by userCode
          const q = query(collection(db, 'users'), where('userCode', '==', code), limit(1));
          const qSnap = await withFirestoreTimeout(getDocs(q), 2500);
          if (!qSnap.empty) {
            const d = qSnap.docs[0].data();
            found = {
              uid: qSnap.docs[0].id,
              userCode: d.userCode || code,
              displayName: d.displayName || 'Utente Quantaly',
              schoolName: d.schoolName || DEFAULT_SCHOOL_NAME,
              role: d.role || 'student',
              photoURL: d.photoURL || undefined,
              publicKeyJwk: d.publicKeyJwk || undefined,
              addedAt: new Date().toISOString(),
            };
          }
        }
      } catch (err) {
        logFirestoreError(err, OperationType.GET, `user_codes/${code}`);
      }
    }

    if (!found) {
      throw new Error(
        `Nessun utente registrato con codice ${code}. Verifica che il contatto abbia effettuato l'accesso almeno una volta.`
      );
    }

    const cacheKey = `${CONTACTS_CACHE_PREFIX}${user.uid}`;
    const existing = readLocal<EncryptedContact[]>(cacheKey, []);
    const updated = existing.some((c) => c.uid === found!.uid)
      ? existing.map((c) => (c.uid === found!.uid ? found! : c))
      : [found, ...existing];
    writeLocal(cacheKey, updated);

    if (!user.isDemoUser) {
      const firestoreContactPayload: Record<string, string> = {
        uid: found.uid,
        userCode: found.userCode,
        displayName: found.displayName,
        schoolName: found.schoolName,
        role: found.role,
        photoURL: found.photoURL || '',
        addedAt: found.addedAt,
      };
      if (found.publicKeyJwk) {
        firestoreContactPayload.publicKeyJwk = found.publicKeyJwk;
      }
      try {
        void withFirestoreTimeout(
          setDoc(
            doc(db, `users/${user.uid}/e2ee_contacts`, found.uid),
            firestoreContactPayload,
            { merge: true }
          ),
          2500
        ).catch((err) => {
          logFirestoreError(
            err,
            OperationType.WRITE,
            `users/${user.uid}/e2ee_contacts/${found!.uid}`
          );
        });
      } catch (err) {
        logFirestoreError(
          err,
          OperationType.WRITE,
          `users/${user.uid}/e2ee_contacts/${found.uid}`
        );
      }
    }

    return found;
  },

  subscribeMessages(params: {
    myUid: string;
    peer: EncryptedContact;
    isDemoUser?: boolean;
    onData: (messages: EncryptedDirectMessage[]) => void;
  }): () => void {
    const { myUid, peer, isDemoUser, onData } = params;
    const pairId = buildConversationPairId(myUid, peer.uid);
    const cacheKey = `${MSGS_CACHE_PREFIX}${pairId}`;

    const decryptAll = async (rawList: EncryptedDirectMessage[]) => {
      const resolved = await Promise.all(
        rawList.map(async (msg) => {
          if (msg.decryptedText) return msg;
          try {
            const peerKey =
              msg.senderUid === myUid ? peer.publicKeyJwk : msg.senderPublicKeyJwk || peer.publicKeyJwk;
            const plain = await decryptMessageE2EE({
              ciphertextB64: msg.ciphertextB64,
              ivB64: msg.ivB64,
              myUid,
              senderUid: msg.senderUid,
              pairId,
              peerPublicKeyJwk: peerKey,
              ephemeralPublicKeyJwk: msg.ephemeralPublicKeyJwk,
            });
            return { ...msg, decryptedText: plain };
          } catch {
            return {
              ...msg,
              decryptedText: '[Messaggio cifrato con chiave di un altro dispositivo]',
              decryptionError: true,
            };
          }
        })
      );
      onData(resolved);
    };

    const cached = readLocal<EncryptedDirectMessage[]>(cacheKey, []);
    if (cached.length > 0) {
      void decryptAll(cached);
    } else {
      onData([]);
    }

    if (isDemoUser) return () => {};

    const q = query(
      collection(db, `e2ee_chats/${pairId}/messages`),
      orderBy('createdAtMs', 'asc'),
      limit(120)
    );

    return onSnapshot(
      q,
      (snap) => {
        const remote = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<EncryptedDirectMessage, 'id'>),
        }));
        if (remote.length > 0) {
          void decryptAll(remote);
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, `e2ee_chats/${pairId}/messages`);
      }
    );
  },

  async sendEncryptedMessage(params: {
    user: UserProfile;
    peer: EncryptedContact;
    plaintext: string;
  }): Promise<EncryptedDirectMessage> {
    const { user, peer, plaintext } = params;
    const trimmed = plaintext.trim();
    if (!trimmed) throw new Error('Messaggio vuoto.');

    const pairId = buildConversationPairId(user.uid, peer.uid);
    const {
      ciphertextB64,
      ivB64,
      senderPublicKeyJwk,
      ephemeralPublicKeyJwk,
      protocolVersion,
    } = await encryptMessageE2EE({
      plaintext: trimmed,
      myUid: user.uid,
      pairId,
      peerPublicKeyJwk: peer.publicKeyJwk,
    });

    const now = new Date();
    const firestorePayload = {
      pairId,
      senderUid: user.uid,
      recipientUid: peer.uid,
      ciphertextB64,
      ivB64,
      senderPublicKeyJwk,
      ephemeralPublicKeyJwk,
      protocolVersion,
      algorithm: 'ECDH-P256-AES-256-GCM' as const,
      createdAtMs: now.getTime(),
      timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    let msgId = `e2ee-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`;

    if (!user.isDemoUser) {
      try {
        const ref = await withFirestoreTimeout(
          addDoc(collection(db, `e2ee_chats/${pairId}/messages`), firestorePayload),
          2500
        );
        msgId = ref.id;
      } catch (err) {
        logFirestoreError(err, OperationType.CREATE, `e2ee_chats/${pairId}/messages`);
      }
    }

    const fullMsg: EncryptedDirectMessage = {
      id: msgId,
      ...firestorePayload,
      decryptedText: trimmed,
    };

    const cacheKey = `${MSGS_CACHE_PREFIX}${pairId}`;
    const existing = readLocal<EncryptedDirectMessage[]>(cacheKey, []);
    // Store encrypted payload in cache (without plaintext persisted in storage)
    const storable: EncryptedDirectMessage = { id: msgId, ...firestorePayload };
    writeLocal(cacheKey, [...existing.filter((m) => m.id !== msgId), storable].slice(-120));

    return fullMsg;
  },
};
