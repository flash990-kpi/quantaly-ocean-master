import { doc, setDoc } from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/lib/firebase';
import type { StemQuestion, WallSphere } from '@/types';

export interface WallDropResult {
  spheres: WallSphere[];
  totalBonusTokens: number;
  message: string;
}

export const awardsService = {
  async fetchStemQuestion(): Promise<StemQuestion | null> {
    try {
      const res = await fetch('/api/awards/wall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get_stem_question' }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.question ?? null;
    } catch {
      return null;
    }
  },

  async dropTheWall(userUid: string, isDemoUser?: boolean): Promise<WallDropResult> {
    const res = await fetch('/api/awards/wall', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'drop_the_wall',
        userUid,
        squadId: 'squad-neural-01',
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Impossibile calcolare The Wall');
    }

    const result: WallDropResult = {
      spheres: Array.isArray(data.spheres) ? data.spheres : [],
      totalBonusTokens: typeof data.totalBonusTokens === 'number' ? data.totalBonusTokens : 0,
      message: data.message || 'The Wall completato',
    };

    if (userUid && !isDemoUser) {
      try {
        await setDoc(doc(db, `users/${userUid}/awards`, `event-${Date.now()}`), {
          spheres: result.spheres,
          totalBonusTokens: result.totalBonusTokens,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        logFirestoreError(error, OperationType.CREATE, `users/${userUid}/awards`);
      }
    }

    return result;
  },
};
