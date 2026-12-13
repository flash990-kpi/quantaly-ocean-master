import {
  addDoc,
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType, withFirestoreTimeout } from '@/lib/firebase';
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
    onMessages: (messages: ChatMessage[]) => void
  ): Unsubscribe {
    const q = query(collection(db, 'chat_messages'), orderBy('timestamp', 'asc'), limit(100));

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
              text:
                data.status === 'pending_hitl_moderator'
                  ? '[MESSAGGIO IN ATTESA DI APPROVAZIONE MODERATORE HITL]'
                  : data.text,
              encryptedPayload: data.encryptedPayload || '',
              rawTimestamp: rawTs,
              timestamp: rawTs
                ? new Date(rawTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Ora',
              status: data.status,
            });
          }
        });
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
    text: string,
    isDemoUser?: boolean
  ): Promise<SendModeratedMessageResult> {
    const res = await fetch('/api/moderation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderUid, recipientUid, text }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Errore durante la moderazione del messaggio');
    }

    const rawTimestamp: string = data.message?.timestamp || new Date().toISOString();
    let docId: string = data.id || `msg-${Date.now()}`;

    if (!isDemoUser) {
      try {
        const ref = await withFirestoreTimeout(
          addDoc(collection(db, 'chat_messages'), {
            senderUid,
            recipientUid,
            text: data.message.text,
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
        text: data.message.text,
        encryptedPayload: data.message.encryptedPayload,
        rawTimestamp,
        timestamp: new Date(rawTimestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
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
