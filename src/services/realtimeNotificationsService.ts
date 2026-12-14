import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/lib/firebase';
import { buildConversationPairId } from '@/lib/cryptoE2E';
import { normalizeClientMiurCode } from '@/services/userService';
import type { AppTabId, EncryptedContact, NotificationType, UserProfile } from '@/types';

export interface RealtimeNotificationEvent {
  eventKey: string;
  title: string;
  body: string;
  type: NotificationType;
  targetTab: AppTabId;
}

/**
 * Real-time Firestore notification watchers strictly aligned with `firestore.rules`
 * and `firestore.indexes.json` (MIUR multi-tenant isolation + Zero-Knowledge E2EE).
 *
 * Every listener skips its initial hydration snapshot so page loads never spam
 * historical notifications; only genuine new real-time events from other users fire.
 */
export function subscribeRealtimeNotifications(
  user: UserProfile,
  onEvent: (event: RealtimeNotificationEvent) => void
): Unsubscribe {
  if (!user.uid || user.isDemoUser) {
    return () => {};
  }

  const tenantCode = normalizeClientMiurCode(user.miurCode || user.schoolCode);
  const seenEvents = new Set<string>();
  const unsubscribers: Unsubscribe[] = [];
  let cancelled = false;

  const emitOnce = (event: RealtimeNotificationEvent) => {
    if (cancelled || seenEvents.has(event.eventKey)) return;
    seenEvents.add(event.eventKey);
    if (seenEvents.size > 400) {
      const oldest = seenEvents.values().next().value;
      if (oldest) seenEvents.delete(oldest);
    }
    onEvent(event);
  };

  // Defer Watch stream attachment by one tick so React 19 StrictMode mount->cleanup->mount
  // never aborts multiple Firestore targets simultaneously (avoids Firestore 11.x ca9 assertion).
  const startTimer = setTimeout(() => {
    if (cancelled) return;

    // 1. Incoming School Chat Messages (chat_messages scoped to caller's MIUR tenant)
    {
    let initialized = false;
    const q = query(
      collection(db, 'chat_messages'),
      where('miurCode', '==', tenantCode),
      limit(80)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!initialized) {
          initialized = true;
          return;
        }
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const data = change.doc.data();
          if (data.recipientUid !== user.uid || data.senderUid === user.uid) return;
          const preview =
            data.status === 'pending_hitl_moderator'
              ? 'Hai ricevuto un nuovo messaggio nella chat di istituto (in revisione).'
              : typeof data.text === 'string' && data.text.trim().length > 0
                ? data.text.trim().slice(0, 90)
                : 'Hai ricevuto un nuovo messaggio nella chat scolastica.';
          emitOnce({
            eventKey: `chat_msg:${change.doc.id}`,
            title: 'Nuovo messaggio in Community',
            body: preview,
            type: 'message',
            targetTab: 'community',
          });
        });
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'chat_messages');
      }
    );
    unsubscribers.push(unsub);
  }

  // 2. Incoming E2EE Direct Messages (users/{uid}/e2ee_contacts -> e2ee_chats/{pairId}/messages)
  // Privacy-first: never reveals plaintext in OS notifications.
  {
    const contactMsgUnsubs = new Map<string, Unsubscribe>();
    const unsubContacts = onSnapshot(
      collection(db, `users/${user.uid}/e2ee_contacts`),
      (contactsSnap) => {
        const activeContacts = contactsSnap.docs
          .slice(0, 20)
          .map((d) => d.data() as EncryptedContact)
          .filter((c) => Boolean(c.uid) && c.uid !== user.uid);

        const activeIds = new Set(activeContacts.map((c) => c.uid));

        // Clean up removed contacts
        for (const [contactUid, unsubMsg] of contactMsgUnsubs.entries()) {
          if (!activeIds.has(contactUid)) {
            unsubMsg();
            contactMsgUnsubs.delete(contactUid);
          }
        }

        // Attach latest-message watcher for each E2EE contact
        for (const contact of activeContacts) {
          if (contactMsgUnsubs.has(contact.uid)) continue;
          const pairId = buildConversationPairId(user.uid, contact.uid);
          let initialized = false;
          const msgQuery = query(
            collection(db, `e2ee_chats/${pairId}/messages`),
            orderBy('createdAtMs', 'desc'),
            limit(1)
          );
          const unsubMsg = onSnapshot(
            msgQuery,
            (msgSnap) => {
              if (!initialized) {
                initialized = true;
                return;
              }
              msgSnap.docChanges().forEach((change) => {
                if (change.type !== 'added') return;
                const data = change.doc.data();
                if (data.senderUid === user.uid) return;
                emitOnce({
                  eventKey: `e2ee:${pairId}:${change.doc.id}`,
                  title: `Nuovo messaggio da ${contact.displayName || 'Contatto Quantaly'}`,
                  body: 'Messaggio cifrato end-to-end ricevuto. Apri Messaggi Protetti per leggerlo.',
                  type: 'message',
                  targetTab: 'chat',
                });
              });
            },
            (err) => {
              logFirestoreError(err, OperationType.LIST, `e2ee_chats/${pairId}/messages`);
            }
          );
          contactMsgUnsubs.set(contact.uid, unsubMsg);
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, `users/${user.uid}/e2ee_contacts`);
      }
    );

    unsubscribers.push(() => {
      unsubContacts();
      for (const unsubMsg of contactMsgUnsubs.values()) {
        unsubMsg();
      }
      contactMsgUnsubs.clear();
    });
  }

  // 3. New Published Quizzes (global_quizzes)
  {
    let initialized = false;
    const q = query(
      collection(db, 'global_quizzes'),
      where('status', '==', 'published'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!initialized) {
          initialized = true;
          return;
        }
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const data = change.doc.data();
          if (data.authorUid === user.uid) return;
          const title = typeof data.title === 'string' ? data.title : 'Nuovo Quiz';
          const subject = typeof data.subject === 'string' ? data.subject : 'Didattica';
          const reward = typeof data.tokenReward === 'number' ? data.tokenReward : 100;
          emitOnce({
            eventKey: `quiz:${change.doc.id}`,
            title: 'Nuovo Quiz pubblicato',
            body: `“${title}” (${subject}) — fino a +${reward} $QNT in palio.`,
            type: 'quiz',
            targetTab: 'quizzes',
          });
        });
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'global_quizzes');
      }
    );
    unsubscribers.push(unsub);
  }

  // 4. New School Google Meet Rooms (meet_rooms scoped to MIUR tenant)
  {
    let initialized = false;
    const q = query(
      collection(db, 'meet_rooms'),
      where('miurCode', '==', tenantCode),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!initialized) {
          initialized = true;
          return;
        }
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const data = change.doc.data();
          if (data.hostUid === user.uid || data.status === 'ended') return;
          const hostName = typeof data.hostName === 'string' ? data.hostName : 'Un compagno/docente';
          const roomTitle = typeof data.title === 'string' ? data.title : 'Aula Google Meet';
          emitOnce({
            eventKey: `meet:${change.doc.id}`,
            title: 'Sei invitato a una riunione',
            body: `${hostName} ha aperto “${roomTitle}” (${change.doc.id}). Tocca per entrare.`,
            type: 'call',
            targetTab: 'meet',
          });
        });
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'meet_rooms');
      }
    );
    unsubscribers.push(unsub);
  }

  // 5. Incoming Direct Invites (user_invites where toUid == currentUser.uid and status == 'pending')
  {
    let initialized = false;
    const q = query(
      collection(db, 'user_invites'),
      where('toUid', '==', user.uid),
      where('status', '==', 'pending'),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!initialized) {
          initialized = true;
          return;
        }
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const data = change.doc.data();
          if (data.fromUid === user.uid) return;
          const fromName = typeof data.fromName === 'string' ? data.fromName : 'Un utente Quantaly';
          emitOnce({
            eventKey: `invite:${change.doc.id}`,
            title: 'Nuovo invito ricevuto',
            body: `${fromName} ti ha inviato un invito di connessione su Quantaly.`,
            type: 'invite',
            targetTab: 'community',
          });
        });
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'user_invites');
      }
    );
    unsubscribers.push(unsub);
  }

  // 6. New Quantaly Awards Multiplayer Challenge Rooms (awards_rooms waiting)
  {
    let initialized = false;
    const q = query(
      collection(db, 'awards_rooms'),
      where('status', '==', 'waiting'),
      limit(20)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!initialized) {
          initialized = true;
          return;
        }
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const data = change.doc.data();
          if (data.hostUid === user.uid) return;
          const hostName = typeof data.hostName === 'string' ? data.hostName : 'Uno studente';
          emitOnce({
            eventKey: `awards_room:${change.doc.id}`,
            title: 'Nuova sfida Quantaly Awards',
            body: `${hostName} ha aperto una stanza sfida (codice ${change.doc.id}).`,
            type: 'reward',
            targetTab: 'awards',
          });
        });
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'awards_rooms');
      }
    );
    unsubscribers.push(unsub);
    }
  }, 120);

  return () => {
    cancelled = true;
    clearTimeout(startTimer);
    for (const unsub of unsubscribers) {
      try {
        unsub();
      } catch {
        // ignore listener cleanup issues
      }
    }
  };
}
