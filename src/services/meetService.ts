import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  db,
  getCachedAccessToken,
  getFirebaseAuthHeaders,
  logFirestoreError,
  OperationType,
  withFirestoreTimeout,
} from '@/lib/firebase';
import { calendarService, meetService as workspaceMeetApi } from '@/lib/workspaceService';
import { normalizeClientMiurCode } from '@/services/userService';
import type { MeetRoom, MeetRoomMessage, UserProfile } from '@/types';

const LOCAL_ROOMS_KEY = 'quantaly_meet_rooms_cache_v1';
const LOCAL_ROOM_MESSAGES_PREFIX = 'quantaly_meet_msgs_cache_';

function readLocalRooms(): Record<string, MeetRoom> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LOCAL_ROOMS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, MeetRoom>) : {};
  } catch {
    return {};
  }
}

function saveLocalRoom(room: MeetRoom): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readLocalRooms();
    existing[room.code] = room;
    localStorage.setItem(LOCAL_ROOMS_KEY, JSON.stringify(existing));
  } catch {
    // ignore storage quota errors
  }
}

function readLocalRoomMessages(roomCode: string): MeetRoomMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_ROOM_MESSAGES_PREFIX}${roomCode}`);
    return raw ? (JSON.parse(raw) as MeetRoomMessage[]) : [];
  } catch {
    return [];
  }
}

function appendLocalRoomMessage(roomCode: string, msg: MeetRoomMessage): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readLocalRoomMessages(roomCode);
    if (!existing.some((m) => m.id === msg.id)) {
      localStorage.setItem(
        `${LOCAL_ROOM_MESSAGES_PREFIX}${roomCode}`,
        JSON.stringify([...existing, msg].slice(-100))
      );
    }
  } catch {
    // ignore
  }
}

function generateLocalMeetCode(): string {
  const segment = (len: number) => {
    const chars = 'abcdefghijkmnopqrstuvwxyz';
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  };
  return `${segment(3)}-${segment(4)}-${segment(3)}`;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/meet\.google\.com\//i, '')
    .split('?')[0]
    .replace(/[^a-z0-9-]/g, '');
}

export const meetRoomService = {
  /**
   * Creates a live room in ~1 second strictly within the Google Meet ecosystem:
   * 1. Calls Google Meet API v2 (or Calendar Meet fallback) when Google Workspace OAuth is active.
   * 2. Persists room metadata to Firestore with a strict timeout AND caches locally so the studio opens immediately.
   */
  async createSyncedRoom(user: UserProfile, title?: string): Promise<MeetRoom> {
    let code = '';
    let meetUri = '';
    let syncedWithGoogleMeet = false;

    const hasWorkspaceToken = Boolean(getCachedAccessToken());

    if (hasWorkspaceToken) {
      try {
        const space = await withFirestoreTimeout(workspaceMeetApi.createSpace(), 4000);
        if (space.meetingCode && space.meetingUri) {
          code = normalizeRoomCode(space.meetingCode);
          meetUri = space.meetingUri;
          syncedWithGoogleMeet = true;
        }
      } catch {
        try {
          const calEvent = await withFirestoreTimeout(
            calendarService.createMeetSession(title || `Aula Quantaly di ${user.displayName}`),
            4000
          );
          const uri =
            calEvent?.hangoutLink ||
            calEvent?.conferenceData?.entryPoints?.find((e) => e.uri?.includes('meet.google.com'))
              ?.uri;
          if (uri) {
            code = normalizeRoomCode(uri);
            meetUri = uri;
            syncedWithGoogleMeet = true;
          }
        } catch {
          // Proceed with instant room code
        }
      }
    }

    if (!code) {
      code = generateLocalMeetCode();
      meetUri = `https://meet.google.com/${code}`;
    }

    const miurCode = normalizeClientMiurCode(user.miurCode || user.schoolCode);
    const room: MeetRoom = {
      code,
      title: title?.trim() || `Aula di ${user.displayName}`,
      hostUid: user.uid,
      hostName: user.displayName,
      miurCode,
      meetUri,
      syncedWithGoogleMeet,
      status: 'live',
      createdAt: new Date().toISOString(),
    };

    saveLocalRoom(room);

    if (!user.isDemoUser) {
      // Write to Firestore with a short timeout so the room ALWAYS opens immediately
      void withFirestoreTimeout(setDoc(doc(db, 'meet_rooms', code), room), 2500).catch((error) => {
        logFirestoreError(error, OperationType.CREATE, `meet_rooms/${code}`);
      });
    }

    return room;
  },

  async joinRoomByCode(user: UserProfile, rawCode: string): Promise<MeetRoom> {
    const code = normalizeRoomCode(rawCode);
    if (!code || code.length < 3) {
      throw new Error('Inserisci un codice stanza valido (es. abc-defg-hij).');
    }

    const localCache = readLocalRooms();
    if (!user.isDemoUser) {
      try {
        const snap = await withFirestoreTimeout(getDoc(doc(db, 'meet_rooms', code)), 2500);
        if (snap.exists()) {
          const found = snap.data() as MeetRoom;
          saveLocalRoom(found);
          return found;
        }
      } catch (error) {
        logFirestoreError(error, OperationType.GET, `meet_rooms/${code}`);
        if (localCache[code]) return localCache[code];
      }
    } else if (localCache[code]) {
      return localCache[code];
    }

    const miurCode = normalizeClientMiurCode(user.miurCode || user.schoolCode);
    const externalRoom: MeetRoom = {
      code,
      title: `Aula ${code}`,
      hostUid: user.uid,
      hostName: user.displayName,
      miurCode,
      meetUri: `https://meet.google.com/${code}`,
      syncedWithGoogleMeet: true,
      status: 'live',
      createdAt: new Date().toISOString(),
    };

    saveLocalRoom(externalRoom);

    if (!user.isDemoUser) {
      void withFirestoreTimeout(setDoc(doc(db, 'meet_rooms', code), externalRoom), 2500).catch(
        (error) => {
          logFirestoreError(error, OperationType.CREATE, `meet_rooms/${code}`);
        }
      );
    }

    return externalRoom;
  },

  async endRoom(user: UserProfile, code: string): Promise<void> {
    if (user.isDemoUser || !code) return;
    try {
      await withFirestoreTimeout(updateDoc(doc(db, 'meet_rooms', code), { status: 'ended' }), 2000);
    } catch {
      // ignore if user is not host or offline
    }
  },

  subscribeRoomMessages(
    roomCode: string,
    isDemoUser: boolean | undefined,
    onData: (messages: MeetRoomMessage[]) => void
  ): () => void {
    if (!roomCode) {
      onData([]);
      return () => {};
    }

    const cached = readLocalRoomMessages(roomCode);
    if (cached.length > 0) {
      onData(cached);
    }

    if (isDemoUser) {
      return () => {};
    }

    const q = query(
      collection(db, `meet_rooms/${roomCode}/messages`),
      orderBy('createdAtMs', 'asc'),
      limit(100)
    );

    return onSnapshot(
      q,
      (snap) => {
        const remote = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MeetRoomMessage, 'id'>),
        }));
        if (remote.length > 0) {
          onData(remote);
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, `meet_rooms/${roomCode}/messages`);
      }
    );
  },

  async sendRoomMessage(
    roomCode: string,
    user: UserProfile,
    text: string
  ): Promise<{ blocked: boolean; reason?: string; message?: MeetRoomMessage }> {
    const trimmed = text.trim().slice(0, 1000);
    if (!trimmed) return { blocked: true, reason: 'Messaggio vuoto.' };
    const miurCode = normalizeClientMiurCode(user.miurCode || user.schoolCode);

    if (!user.isDemoUser) {
      try {
        const authHeaders = await getFirebaseAuthHeaders();
        const modRes = await withFirestoreTimeout(
          fetch('/api/moderation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify({
              recipientUid: roomCode,
              text: trimmed,
            }),
          }),
          3000
        );
        if (modRes.ok) {
          const modData = await modRes.json();
          if (modData.isToxic) {
            return {
              blocked: true,
              reason:
                modData.flaggedReason ||
                'Il messaggio viola le linee guida della classe ed è stato bloccato.',
            };
          }
        }
      } catch {
        // Proceed if moderation endpoint times out
      }
    }

    const now = new Date();
    const payload: Omit<MeetRoomMessage, 'id'> = {
      roomCode,
      miurCode,
      senderUid: user.uid,
      senderName: user.displayName,
      senderRole: user.role,
      text: trimmed,
      timestamp: now.toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Rome',
      }),
      createdAtMs: now.getTime(),
    };

    const optimisticMsg: MeetRoomMessage = {
      id: `msg-${now.getTime()}-${Math.random().toString(36).slice(2, 5)}`,
      ...payload,
    };

    appendLocalRoomMessage(roomCode, optimisticMsg);

    if (!user.isDemoUser) {
      try {
        const ref = await withFirestoreTimeout(
          addDoc(collection(db, `meet_rooms/${roomCode}/messages`), payload),
          2500
        );
        return { blocked: false, message: { id: ref.id, ...payload } };
      } catch (error) {
        logFirestoreError(error, OperationType.CREATE, `meet_rooms/${roomCode}/messages`);
      }
    }

    return { blocked: false, message: optimisticMsg };
  },
};
