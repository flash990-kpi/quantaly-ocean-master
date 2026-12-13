import {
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
  getFirebaseAuthHeaders,
  logFirestoreError,
  OperationType,
  withFirestoreTimeout,
} from '@/lib/firebase';
import type {
  AwardsLeaderboardEntry,
  AwardsRoom,
  StemQuestion,
  TokenTransaction,
  UserProfile,
  WallSphere,
} from '@/types';

export interface StemPackResponse {
  matchId: string;
  matchToken: string;
  questions: StemQuestion[];
}

export interface WallDropResult {
  matchId?: string;
  correctCount: number;
  totalQuestions: number;
  expectedAnswers?: number[];
  spheres: WallSphere[];
  totalBonusTokens: number;
  accuracy: number;
  elapsedSeconds?: number;
  serverVerified?: boolean;
  persistedOnServer?: boolean;
  newBalance?: number;
  rewardTransaction?: TokenTransaction;
  message: string;
}

const LOCAL_LEADERBOARD_KEY = 'quantaly_awards_lb_v2';

function readLocalLeaderboard(): AwardsLeaderboardEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_LEADERBOARD_KEY);
    return raw ? (JSON.parse(raw) as AwardsLeaderboardEntry[]) : [];
  } catch {
    return [];
  }
}

function updateLocalLeaderboard(
  user: UserProfile,
  result: WallDropResult,
  violations: number,
  now: string
): AwardsLeaderboardEntry[] {
  const list = readLocalLeaderboard();
  const existingIdx = list.findIndex((e) => e.uid === user.uid);
  const prev = existingIdx >= 0 ? list[existingIdx] : null;
  const entry: AwardsLeaderboardEntry = {
    uid: user.uid,
    displayName: user.displayName,
    schoolName: user.schoolName,
    bestScore: Math.max(prev?.bestScore ?? 0, result.totalBonusTokens),
    totalAwardsQnt: (prev?.totalAwardsQnt ?? 0) + result.totalBonusTokens,
    accuracy: result.accuracy,
    matchesPlayed: (prev?.matchesPlayed ?? 0) + 1,
    violations: (prev?.violations ?? 0) + violations,
    updatedAt: now,
  };
  if (existingIdx >= 0) list[existingIdx] = entry;
  else list.push(entry);
  list.sort((a, b) => b.totalAwardsQnt - a.totalAwardsQnt);
  try {
    localStorage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  return list;
}

function generateSquadCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'QNT-';
  for (let i = 0; i < 4; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const awardsService = {
  async fetchStemPack(): Promise<StemPackResponse | null> {
    try {
      const authHeaders = await getFirebaseAuthHeaders();
      const res = await fetch('/api/awards/wall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ action: 'get_stem_pack' }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!Array.isArray(data.questions) || typeof data.matchToken !== 'string') {
        return null;
      }
      return {
        matchId: String(data.matchId || ''),
        matchToken: data.matchToken,
        questions: data.questions as StemQuestion[],
      };
    } catch {
      return null;
    }
  },

  async dropTheWall(params: {
    user: UserProfile;
    matchToken: string;
    answers: number[];
    violations: number;
    squadCode?: string;
  }): Promise<WallDropResult> {
    const { user, matchToken, answers, violations, squadCode } = params;
    const authHeaders = await getFirebaseAuthHeaders();
    const res = await fetch('/api/awards/wall', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        action: 'drop_the_wall',
        squadId: squadCode || 'solo-ranked',
        displayName: user.displayName,
        schoolName: user.schoolName,
        matchToken,
        answers,
        violations,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Impossibile verificare la sfida su The Wall');
    }

    const result: WallDropResult = {
      matchId: typeof data.matchId === 'string' ? data.matchId : undefined,
      correctCount: typeof data.correctCount === 'number' ? data.correctCount : 0,
      totalQuestions: typeof data.totalQuestions === 'number' ? data.totalQuestions : answers.length,
      expectedAnswers: Array.isArray(data.expectedAnswers) ? data.expectedAnswers : undefined,
      spheres: Array.isArray(data.spheres) ? data.spheres : [],
      totalBonusTokens: typeof data.totalBonusTokens === 'number' ? data.totalBonusTokens : 0,
      accuracy: typeof data.accuracy === 'number' ? data.accuracy : 0,
      elapsedSeconds: typeof data.elapsedSeconds === 'number' ? data.elapsedSeconds : undefined,
      serverVerified: Boolean(data.serverVerified),
      persistedOnServer: Boolean(data.persistedOnServer),
      newBalance: typeof data.newBalance === 'number' ? data.newBalance : undefined,
      rewardTransaction: data.rewardTransaction as TokenTransaction | undefined,
      message: data.message || 'The Wall verificato dal server',
    };

    // Update local UI cache only — Firestore awards/leaderboard/qntTokens writes are strictly server-authoritative
    updateLocalLeaderboard(user, result, violations, new Date().toISOString());
    return result;
  },

  subscribeLeaderboard(
    isDemoUser: boolean | undefined,
    onData: (entries: AwardsLeaderboardEntry[]) => void
  ): () => void {
    const local = readLocalLeaderboard();
    if (local.length > 0) {
      onData(local);
    }

    if (isDemoUser) {
      return () => {};
    }

    const q = query(
      collection(db, 'awards_leaderboard'),
      orderBy('totalAwardsQnt', 'desc'),
      limit(20)
    );
    return onSnapshot(
      q,
      (snap) => {
        const remote = snap.docs.map((d) => d.data() as AwardsLeaderboardEntry);
        if (remote.length > 0) {
          onData(remote);
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'awards_leaderboard');
      }
    );
  },

  async createSquadRoom(user: UserProfile): Promise<AwardsRoom> {
    const code = generateSquadCode();
    const room: AwardsRoom = {
      code,
      hostUid: user.uid,
      hostName: user.displayName,
      members: [{ uid: user.uid, name: user.displayName, ready: true }],
      status: 'waiting',
      createdAt: new Date().toISOString(),
    };

    if (!user.isDemoUser) {
      try {
        await withFirestoreTimeout(setDoc(doc(db, 'awards_rooms', code), room), 2500);
      } catch (error) {
        logFirestoreError(error, OperationType.CREATE, `awards_rooms/${code}`);
      }
    }
    return room;
  },

  async joinSquadRoom(user: UserProfile, rawCode: string): Promise<AwardsRoom> {
    const code = rawCode.trim().toUpperCase();
    if (!code) throw new Error('Inserisci un codice squadra valido.');

    if (user.isDemoUser) {
      return {
        code,
        hostUid: user.uid,
        hostName: user.displayName,
        members: [{ uid: user.uid, name: user.displayName, ready: true }],
        status: 'waiting',
        createdAt: new Date().toISOString(),
      };
    }

    const roomRef = doc(db, 'awards_rooms', code);
    const snap = await withFirestoreTimeout(getDoc(roomRef), 2500);
    if (!snap.exists()) {
      throw new Error(`Nessuna squadra trovata con codice ${code}.`);
    }

    const room = snap.data() as AwardsRoom;
    const alreadyIn = room.members.some((m) => m.uid === user.uid);
    const nextMembers = alreadyIn
      ? room.members
      : [...room.members, { uid: user.uid, name: user.displayName, ready: true }];

    if (!alreadyIn) {
      await withFirestoreTimeout(updateDoc(roomRef, { members: nextMembers }), 2500);
    }
    return { ...room, members: nextMembers };
  },

  subscribeSquadRoom(
    code: string,
    isDemoUser: boolean | undefined,
    onData: (room: AwardsRoom | null) => void
  ): () => void {
    if (!code || isDemoUser) return () => {};
    return onSnapshot(
      doc(db, 'awards_rooms', code),
      (snap) => {
        onData(snap.exists() ? (snap.data() as AwardsRoom) : null);
      },
      (error) => {
        logFirestoreError(error, OperationType.GET, `awards_rooms/${code}`);
      }
    );
  },

  async markSquadStatus(
    code: string,
    status: AwardsRoom['status'],
    isDemoUser?: boolean
  ): Promise<void> {
    if (!code || isDemoUser) return;
    try {
      await updateDoc(doc(db, 'awards_rooms', code), { status });
    } catch {
      // ignore
    }
  },
};
