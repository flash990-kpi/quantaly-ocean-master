import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/lib/firebase';
import { DEFAULT_SCHOOL_NAME } from '@/config/defaults';
import type { NeuroSettings, UserProfile } from '@/types';

export interface PublicUserSummary {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  schoolName: string;
  role: UserProfile['role'];
  qntTokens: number;
  level: number;
  badges: string[];
  status?: string;
  bio?: string;
  displayAge?: number;
  country?: string;
  language?: string;
}

export const userService = {
  async syncProfile(baseUser: UserProfile): Promise<UserProfile> {
    if (!baseUser.email) return baseUser;
    const sanitizedEmail = baseUser.email.toLowerCase().trim();
    const deterministicUid =
      baseUser.uid || `usr-${sanitizedEmail.replace(/[^a-z0-9]/g, '_')}`;

    if (baseUser.isDemoUser) {
      return { ...baseUser, uid: deterministicUid, email: sanitizedEmail };
    }

    try {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', sanitizedEmail), limit(1));
      const snap = await getDocs(q);

      if (!snap.empty) {
        const existingDoc = snap.docs[0];
        const data = existingDoc.data();
        return {
          ...baseUser,
          uid: existingDoc.id,
          email: sanitizedEmail,
          displayName: data.displayName || baseUser.displayName,
          photoURL: data.photoURL || baseUser.photoURL,
          schoolName: data.schoolName || baseUser.schoolName,
          role: data.role || baseUser.role,
          status: data.status || baseUser.status,
          birthDate: data.birthDate || baseUser.birthDate,
          country: data.country || baseUser.country,
          language: data.language || baseUser.language,
          displayAge: data.displayAge ?? baseUser.displayAge,
          bio: data.bio || baseUser.bio,
          qntTokens: typeof data.qntTokens === 'number' ? data.qntTokens : baseUser.qntTokens,
          level: typeof data.level === 'number' ? data.level : baseUser.level,
          badges: Array.isArray(data.badges) ? data.badges : baseUser.badges,
          neuroSettings: data.neuroSettings || baseUser.neuroSettings,
        };
      }

      const userRef = doc(db, 'users', deterministicUid);
      await setDoc(
        userRef,
        {
          displayName: baseUser.displayName,
          displayAge: baseUser.displayAge ?? null,
          email: sanitizedEmail,
          photoURL: baseUser.photoURL || '',
          status: baseUser.status || '🚀 Pronto a collaborare',
          qntTokens: baseUser.qntTokens || 250,
          level: baseUser.level || 1,
          schoolName: baseUser.schoolName || DEFAULT_SCHOOL_NAME,
          role: baseUser.role || 'student',
          badges: baseUser.badges || ['Studente Accreditato'],
        },
        { merge: true }
      );

      return { ...baseUser, uid: deterministicUid, email: sanitizedEmail };
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, `users/${deterministicUid}`);
      return { ...baseUser, uid: deterministicUid, email: sanitizedEmail };
    }
  },

  async updateProfile(user: UserProfile): Promise<boolean> {
    if (!user.uid || user.isDemoUser) return true;
    try {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          displayName: user.displayName,
          status: user.status ?? '',
          birthDate: user.birthDate ?? '',
          country: user.country ?? 'Italia',
          language: user.language ?? 'Italiano',
          displayAge: user.displayAge ?? null,
          photoURL: user.photoURL ?? '',
          bio: user.bio ?? '',
          email: user.email,
          qntTokens: user.qntTokens,
          level: user.level,
        },
        { merge: true }
      );
      return true;
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      return false;
    }
  },

  async updateNeuroSettings(uid: string, neuroSettings: NeuroSettings, isDemoUser?: boolean): Promise<boolean> {
    if (!uid || isDemoUser) return true;
    try {
      await setDoc(doc(db, 'users', uid), { neuroSettings }, { merge: true });
      return true;
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      return false;
    }
  },

  async updateTokens(uid: string, qntTokens: number, isDemoUser?: boolean): Promise<boolean> {
    if (!uid || isDemoUser) return true;
    try {
      await setDoc(doc(db, 'users', uid), { qntTokens }, { merge: true });
      return true;
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      return false;
    }
  },

  async recordPurchase(
    buyerUid: string,
    itemId: string,
    payload: {
      itemTitle: string;
      priceQnt: number;
      driveFileUrl?: string;
      pdfFileName?: string;
      purchasedAt: string;
    },
    isDemoUser?: boolean
  ): Promise<boolean> {
    if (!buyerUid || isDemoUser) return true;
    try {
      await setDoc(doc(db, `users/${buyerUid}/purchases`, itemId), {
        itemId,
        ...payload,
      });
      return true;
    } catch (error) {
      logFirestoreError(error, OperationType.CREATE, `users/${buyerUid}/purchases/${itemId}`);
      return false;
    }
  },

  async listUsers(excludeUid?: string, maxResults = 25): Promise<PublicUserSummary[]> {
    try {
      const q = query(collection(db, 'users'), limit(maxResults));
      const snap = await getDocs(q);
      const list: PublicUserSummary[] = [];
      snap.forEach((docSnap) => {
        if (excludeUid && docSnap.id === excludeUid) return;
        const data = docSnap.data();
        list.push({
          uid: docSnap.id,
          email: data.email || 'utente@quantaly.it',
          displayName: data.displayName || 'Utente Quantaly',
          photoURL: data.photoURL || undefined,
          schoolName: data.schoolName || DEFAULT_SCHOOL_NAME,
          role: data.role || 'student',
          qntTokens: typeof data.qntTokens === 'number' ? data.qntTokens : 250,
          level: typeof data.level === 'number' ? data.level : 1,
          badges: Array.isArray(data.badges) ? data.badges : ['Studente Accreditato'],
          status: data.status,
          bio: data.bio,
          displayAge: data.displayAge,
          country: data.country || 'Italia',
          language: data.language || 'Italiano',
        });
      });
      return list;
    } catch (error) {
      logFirestoreError(error, OperationType.LIST, 'users');
      return [];
    }
  },
};
