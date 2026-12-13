import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/lib/firebase';
import { DEFAULT_SCHOOL_NAME } from '@/config/defaults';
import { derivePermanentUserCode, ensureUserKeyPair } from '@/lib/cryptoE2E';
import type { NeuroSettings, UserProfile } from '@/types';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Firestore operation timed out')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export interface PublicUserSummary {
  uid: string;
  userCode: string;
  publicKeyJwk?: string;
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
    const fallbackCode = baseUser.userCode || derivePermanentUserCode(deterministicUid);

    let publicKeyJwk = baseUser.publicKeyJwk;
    try {
      const kp = await ensureUserKeyPair(deterministicUid);
      publicKeyJwk = kp.publicKeyJwkString;
    } catch {
      // Web Crypto unavailable
    }

    if (baseUser.isDemoUser) {
      return {
        ...baseUser,
        uid: deterministicUid,
        userCode: fallbackCode,
        publicKeyJwk,
        email: sanitizedEmail,
      };
    }

    const userRef = doc(db, 'users', deterministicUid);

    try {
      const existingSnap = await withTimeout(getDoc(userRef), 3500);

      if (existingSnap.exists()) {
        const data = existingSnap.data();
        const immutableCode = (data.userCode as string) || fallbackCode;
        const resolvedProfile: UserProfile = {
          ...baseUser,
          uid: existingSnap.id,
          userCode: immutableCode,
          publicKeyJwk: publicKeyJwk || (data.publicKeyJwk as string) || undefined,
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

        // Ensure permanent userCode + publicKeyJwk are indexed in users & user_codes
        if (!data.userCode || (publicKeyJwk && data.publicKeyJwk !== publicKeyJwk)) {
          void withTimeout(
            Promise.all([
              setDoc(
                userRef,
                {
                  userCode: immutableCode,
                  ...(publicKeyJwk ? { publicKeyJwk } : {}),
                },
                { merge: true }
              ),
              setDoc(
                doc(db, 'user_codes', immutableCode),
                {
                  uid: existingSnap.id,
                  userCode: immutableCode,
                  displayName: resolvedProfile.displayName,
                  schoolName: resolvedProfile.schoolName,
                  role: resolvedProfile.role,
                  photoURL: resolvedProfile.photoURL || '',
                  ...(publicKeyJwk ? { publicKeyJwk } : {}),
                },
                { merge: true }
              ),
            ]),
            2500
          ).catch(() => {});
        }

        return resolvedProfile;
      }

      // First registration: persist immutable userCode + ECDH public key
      void withTimeout(
        Promise.all([
          setDoc(
            userRef,
            {
              userCode: fallbackCode,
              ...(publicKeyJwk ? { publicKeyJwk } : {}),
              displayName: baseUser.displayName,
              displayAge: baseUser.displayAge ?? null,
              email: sanitizedEmail,
              photoURL: baseUser.photoURL || '',
              status: baseUser.status || 'Disponibile',
              qntTokens: baseUser.qntTokens || 250,
              level: baseUser.level || 1,
              schoolName: baseUser.schoolName || DEFAULT_SCHOOL_NAME,
              role: baseUser.role || 'student',
              badges: baseUser.badges || ['Studente Accreditato'],
            },
            { merge: true }
          ),
          setDoc(
            doc(db, 'user_codes', fallbackCode),
            {
              uid: deterministicUid,
              userCode: fallbackCode,
              displayName: baseUser.displayName,
              schoolName: baseUser.schoolName || DEFAULT_SCHOOL_NAME,
              role: baseUser.role || 'student',
              photoURL: baseUser.photoURL || '',
              ...(publicKeyJwk ? { publicKeyJwk } : {}),
            },
            { merge: true }
          ),
        ]),
        3000
      ).catch((err) => {
        logFirestoreError(err, OperationType.WRITE, `users/${deterministicUid}`);
      });

      return {
        ...baseUser,
        uid: deterministicUid,
        userCode: fallbackCode,
        publicKeyJwk,
        email: sanitizedEmail,
      };
    } catch (error) {
      logFirestoreError(error, OperationType.GET, `users/${deterministicUid}`);
      return {
        ...baseUser,
        uid: deterministicUid,
        userCode: fallbackCode,
        publicKeyJwk,
        email: sanitizedEmail,
      };
    }
  },

  async updateProfile(user: UserProfile): Promise<boolean> {
    if (!user.uid || user.isDemoUser) return true;
    try {
      await withTimeout(
        setDoc(
          doc(db, 'users', user.uid),
          {
            displayName: user.displayName,
            schoolName: user.schoolName,
            role: user.role,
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
        ),
        2500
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
      await withTimeout(setDoc(doc(db, 'users', uid), { neuroSettings }, { merge: true }), 2500);
      return true;
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      return false;
    }
  },

  async updateTokens(uid: string, qntTokens: number, isDemoUser?: boolean): Promise<boolean> {
    if (!uid || isDemoUser) return true;
    try {
      await withTimeout(setDoc(doc(db, 'users', uid), { qntTokens }, { merge: true }), 2500);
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
      await withTimeout(
        setDoc(doc(db, `users/${buyerUid}/purchases`, itemId), {
          itemId,
          ...payload,
        }),
        2500
      );
      return true;
    } catch (error) {
      logFirestoreError(error, OperationType.CREATE, `users/${buyerUid}/purchases/${itemId}`);
      return false;
    }
  },

  async listUsers(excludeUid?: string, maxResults = 25): Promise<PublicUserSummary[]> {
    try {
      const q = query(collection(db, 'users'), limit(maxResults));
      const snap = await withTimeout(getDocs(q), 3000);
      const list: PublicUserSummary[] = [];
      snap.forEach((docSnap) => {
        if (excludeUid && docSnap.id === excludeUid) return;
        const data = docSnap.data();
        list.push({
          uid: docSnap.id,
          userCode: (data.userCode as string) || derivePermanentUserCode(docSnap.id),
          publicKeyJwk: (data.publicKeyJwk as string) || undefined,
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
