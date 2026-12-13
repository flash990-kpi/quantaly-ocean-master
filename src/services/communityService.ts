import {
  addDoc,
  collection,
  getDocs,
  limit,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  getFirebaseAuthHeaders,
  logFirestoreError,
  OperationType,
  withFirestoreTimeout,
} from '@/lib/firebase';
import { precheckToxicityLocal } from '@/lib/hybridAiRouter';
import { normalizeClientMiurCode } from '@/services/userService';
import type { ChatMessage, UserInvite, UserProfile } from '@/types';

export interface SendModeratedMessageResult {
  id: string;
  isToxic: boolean;
  flaggedReason: string;
  message: ChatMessage;
}

export const communityService = {
  subscribeToConversation(
    currentUid: string,
    peerUid: string,
    onMessages: (messages: ChatMessage[]) => void,
    miurCode?: string
  ): Unsubscribe {
    const tenantCode = normalizeClientMiurCode(miurCode);
    // Scoped strictly to caller's MIUR tenant (no composite index required; sorted client-side by rawTimestamp)
    const q = query(
      collection(db, 'chat_messages'),
      where('miurCode', '==', tenantCode),
      limit(150)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const msgs: ChatMessage[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const isPair =
            (data.senderUid === currentUid && data.recipientUid === peerUid) ||
            (data.senderUid === peerUid && data.recipientUid === currentUid);

          if (isPair) {
            const rawTs = typeof data.timestamp === 'string' ? data.timestamp : '';
            msgs.push({
              id: docSnap.id,
              senderUid: data.senderUid,
              recipientUid: data.recipientUid,
              miurCode: typeof data.miurCode === 'string' ? data.miurCode : tenantCode,
              text:
                data.status === 'pending_hitl_moderator'
                  ? '[MESSAGGIO IN ATTESA DI APPROVAZIONE MODERATORE HITL]'
                  : data.text,
              encryptedPayload: data.encryptedPayload || '',
              rawTimestamp: rawTs,
              timestamp: rawTs
                ? new Date(rawTs).toLocaleTimeString('it-IT', {
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'Europe/Rome',
                  })
                : 'Ora',
              status: data.status,
            });
          }
        });
        msgs.sort((a, b) => (a.rawTimestamp || '').localeCompare(b.rawTimestamp || ''));
        onMessages(msgs);
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'chat_messages');
      }
    );
  },

  async sendModeratedMessage(
    senderUid: string,
    recipientUid: string,
    rawText: string,
    isDemoUser?: boolean,
    miurCode?: string
  ): Promise<SendModeratedMessageResult> {
    const text = rawText.trim().slice(0, 1000);
    const tenantCode = normalizeClientMiurCode(miurCode);

    // Tier-0 0ms local toxicity pre-filter avoids unnecessary cloud LLM round-trips
    const localPrecheck = precheckToxicityLocal(text);
    let data: {
      id?: string;
      status: 'published' | 'pending_hitl_moderator';
      isToxic: boolean;
      flaggedReason: string;
      message: { text: string; encryptedPayload: string; timestamp: string };
    };

    if (localPrecheck.flagged) {
      const nowIso = new Date().toISOString();
      data = {
        id: `msg-${Date.now()}`,
        status: 'pending_hitl_moderator',
        isToxic: true,
        flaggedReason: localPrecheck.reason,
        message: {
          text: '[MESSAGGIO IN ATTESA DI APPROVAZIONE HITL MODERATORE]',
          encryptedPayload: `LOCAL-TIER0-${Date.now()}`,
          timestamp: nowIso,
        },
      };
    } else if (isDemoUser) {
      const nowIso = new Date().toISOString();
      data = {
        id: `msg-demo-${Date.now()}`,
        status: 'published',
        isToxic: false,
        flaggedReason: '',
        message: {
          text,
          encryptedPayload: `DEMO-OK-${Date.now()}`,
          timestamp: nowIso,
        },
      };
    } else {
      const authHeaders = await getFirebaseAuthHeaders();
      const res = await fetch('/api/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ recipientUid, text }),
      });

      data = await res.json();
      if (!res.ok) {
        throw new Error(
          (data as unknown as { error?: string }).error ||
            'Errore durante la moderazione del messaggio'
        );
      }
    }

    const rawTimestamp: string = data.message?.timestamp || new Date().toISOString();
    let docId: string = data.id || `msg-${Date.now()}`;
    const safeText = (data.message?.text || text).slice(0, 1000);

    if (!isDemoUser) {
      try {
        const ref = await withFirestoreTimeout(
          addDoc(collection(db, 'chat_messages'), {
            senderUid,
            recipientUid,
            miurCode: tenantCode,
            text: safeText,
            encryptedPayload: data.message.encryptedPayload,
            status: data.status,
            flaggedReason: data.flaggedReason || '',
            timestamp: rawTimestamp,
          }),
          2500
        );
        docId = ref.id;
      } catch (error) {
        logFirestoreError(error, OperationType.CREATE, 'chat_messages');
      }
    }

    return {
      id: docId,
      isToxic: Boolean(data.isToxic),
      flaggedReason: data.flaggedReason || '',
      message: {
        id: docId,
        senderUid,
        recipientUid,
        miurCode: tenantCode,
        text: safeText,
        encryptedPayload: data.message.encryptedPayload,
        rawTimestamp,
        timestamp: new Date(rawTimestamp).toLocaleTimeString('it-IT', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Europe/Rome',
        }),
        status: data.status,
      },
    };
  },

  async sendInvite(fromUser: UserProfile, toUid: string): Promise<UserInvite> {
    const payload = {
      fromUid: fromUser.uid,
      fromName: fromUser.displayName,
      fromEmail: fromUser.email,
      toUid,
      status: 'pending' as const,
      timestamp: new Date().toISOString(),
    };

    let inviteId = `inv-${Date.now()}`;
    if (!fromUser.isDemoUser) {
      try {
        const docRef = await withFirestoreTimeout(
          addDoc(collection(db, 'user_invites'), payload),
          2500
        );
        inviteId = docRef.id;
      } catch (error) {
        logFirestoreError(error, OperationType.CREATE, 'user_invites');
      }
    }

    return { id: inviteId, ...payload };
  },

  async getInviteStatus(
    currentUid: string,
    targetUid: string
  ): Promise<'none' | 'pending' | 'accepted'> {
    if (currentUid === targetUid) return 'accepted';

    try {
      const invitesRef = collection(db, 'user_invites');
      const q1 = query(
        invitesRef,
        where('fromUid', '==', currentUid),
        where('toUid', '==', targetUid),
        limit(1)
      );
      const q2 = query(
        invitesRef,
        where('fromUid', '==', targetUid),
        where('toUid', '==', currentUid),
        limit(1)
      );

      const [snap1, snap2] = await withFirestoreTimeout(
        Promise.all([getDocs(q1), getDocs(q2)]),
        2500
      );

      if (!snap1.empty) {
        return snap1.docs[0].data().status === 'accepted' ? 'accepted' : 'pending';
      }
      if (!snap2.empty) {
        return snap2.docs[0].data().status === 'accepted' ? 'accepted' : 'pending';
      }
      return 'none';
    } catch (error) {
      logFirestoreError(error, OperationType.LIST, 'user_invites');
      return 'none';
    }
  },
};
