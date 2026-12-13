import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, logFirestoreError, OperationType } from '@/lib/firebase';
import { DEFAULT_SCHOOL_NAME } from '@/config/defaults';
import { derivePermanentUserCode, ensureUserKeyPair, generateSecureUserCode } from '@/lib/cryptoE2E';
import type { NeuroSettings, UserProfile } from '@/types';

export const DEFAULT_MIUR_CODE = 'BETA-SANDBOX';

export function normalizeClientMiurCode(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return DEFAULT_MIUR_CODE;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (cleaned.length < 4 || cleaned.length > 16) return DEFAULT_MIUR_CODE;
  return cleaned;
}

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
  miurCode: string;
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
    const resolvedInputMiur = normalizeClientMiurCode(baseUser.miurCode || baseUser.schoolCode);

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
        miurCode: resolvedInputMiur,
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
        const resolvedMiur = normalizeClientMiurCode(
          (data.miurCode as string) || (data.schoolCode as string) || resolvedInputMiur
        );
        const resolvedProfile: UserProfile = {
          ...baseUser,
          uid: existingSnap.id,
          userCode: immutableCode,
          publicKeyJwk: publicKeyJwk || (data.publicKeyJwk as string) || undefined,
          email: sanitizedEmail,
          displayName: data.displayName || baseUser.displayName,
          photoURL: data.photoURL || baseUser.photoURL,
          schoolName: data.schoolName || baseUser.schoolName,
          schoolCode: (data.schoolCode as string) || baseUser.schoolCode || resolvedMiur,
          miurCode: resolvedMiur,
          role: data.role || baseUser.role,
          status: data.status || baseUser.status,
          birthDate: data.birthDate || baseUser.birthDate,
          country: data.country || baseUser.country,
          language: data.language || baseUser.language,
          displayAge: data.displayAge ?? baseUser.displayAge,
          ageBracket: (data.ageBracket as UserProfile['ageBracket']) || baseUser.ageBracket,
          parentalConsentDeclared:
            typeof data.parentalConsentDeclared === 'boolean'
              ? data.parentalConsentDeclared
              : baseUser.parentalConsentDeclared,
          ageVerifiedAt: (data.ageVerifiedAt as string) || baseUser.ageVerifiedAt,
          bio: data.bio || baseUser.bio,
          qntTokens: typeof data.qntTokens === 'number' ? data.qntTokens : baseUser.qntTokens,
          level: typeof data.level === 'number' ? data.level : baseUser.level,
          badges: Array.isArray(data.badges) ? data.badges : baseUser.badges,
          neuroSettings: data.neuroSettings || baseUser.neuroSettings,
        };

        // Backfill missing immutable userCode, publicKeyJwk, miurCode, or age gate compliance fields
        // Strictly never touches qntTokens, role, or uid (blocked by Firestore Rules v3.1)
        const needsBackfill =
          !data.userCode ||
          !data.miurCode ||
          (publicKeyJwk && data.publicKeyJwk !== publicKeyJwk) ||
          (!data.ageBracket && Boolean(baseUser.ageBracket));

        if (needsBackfill) {
          void withTimeout(
            Promise.all([
              setDoc(
                userRef,
                {
                  userCode: immutableCode,
                  miurCode: resolvedMiur,
                  ...(publicKeyJwk ? { publicKeyJwk } : {}),
                  ...(resolvedProfile.ageBracket ? { ageBracket: resolvedProfile.ageBracket } : {}),
                  ...(typeof resolvedProfile.parentalConsentDeclared === 'boolean'
                    ? { parentalConsentDeclared: resolvedProfile.parentalConsentDeclared }
                    : {}),
                  ...(resolvedProfile.ageVerifiedAt
                    ? { ageVerifiedAt: resolvedProfile.ageVerifiedAt }
                    : {}),
                },
                { merge: true }
              ),
              setDoc(
                doc(db, 'user_codes', immutableCode),
                {
                  uid: existingSnap.id,
                  userCode: immutableCode,
                  miurCode: resolvedMiur,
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

      // First registration: claim a collision-free CSPRNG 8-char code (QNT-XXXX-XXXX)
      let assignedCode = generateSecureUserCode();
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          const checkSnap = await withTimeout(getDoc(doc(db, 'user_codes', assignedCode)), 1500);
          if (!checkSnap.exists()) break;
          assignedCode = generateSecureUserCode();
        } catch {
          break;
        }
      }

      const initialRole: UserProfile['role'] =
        baseUser.role === 'teacher' || baseUser.role === 'headmaster' ? baseUser.role : 'student';

      void withTimeout(
        Promise.all([
          setDoc(
            userRef,
            {
              userCode: assignedCode,
              ...(publicKeyJwk ? { publicKeyJwk } : {}),
              displayName: baseUser.displayName,
              displayAge: baseUser.displayAge ?? null,
              email: sanitizedEmail,
              photoURL: baseUser.photoURL || '',
              status: baseUser.status || 'Disponibile',
              qntTokens: 250,
              level: 1,
              schoolName: baseUser.schoolName || DEFAULT_SCHOOL_NAME,
              schoolCode: baseUser.schoolCode || resolvedInputMiur,
              miurCode: resolvedInputMiur,
              role: initialRole,
              badges: baseUser.badges || ['Studente Accreditato'],
              ...(baseUser.ageBracket ? { ageBracket: baseUser.ageBracket } : {}),
              ...(typeof baseUser.parentalConsentDeclared === 'boolean'
                ? { parentalConsentDeclared: baseUser.parentalConsentDeclared }
                : {}),
              ...(baseUser.ageVerifiedAt ? { ageVerifiedAt: baseUser.ageVerifiedAt } : {}),
            },
            { merge: true }
          ),
          setDoc(
            doc(db, 'user_codes', assignedCode),
            {
              uid: deterministicUid,
              userCode: assignedCode,
              miurCode: resolvedInputMiur,
              displayName: baseUser.displayName,
              schoolName: baseUser.schoolName || DEFAULT_SCHOOL_NAME,
              role: initialRole,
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
        userCode: assignedCode,
        miurCode: resolvedInputMiur,
        schoolCode: baseUser.schoolCode || resolvedInputMiur,
        role: initialRole,
        qntTokens: 250,
        publicKeyJwk,
        email: sanitizedEmail,
      };
    } catch (error) {
      logFirestoreError(error, OperationType.GET, `users/${deterministicUid}`);
      return {
        ...baseUser,
        uid: deterministicUid,
        userCode: fallbackCode,
        miurCode: resolvedInputMiur,
        publicKeyJwk,
        email: sanitizedEmail,
      };
    }
  },

  /**
   * Updates editable user profile fields.
   * Strictly omits `qntTokens`, `role`, and `uid` (server-authoritative protected fields in Firestore Rules v3.1).
   */
  async updateProfile(user: UserProfile): Promise<boolean> {
    if (!user.uid || user.isDemoUser) return true;
    const normalizedMiur = normalizeClientMiurCode(user.schoolCode || user.miurCode);
    try {
      await withTimeout(
        setDoc(
          doc(db, 'users', user.uid),
          {
            displayName: user.displayName,
            schoolName: user.schoolName,
            schoolCode: user.schoolCode ?? normalizedMiur,
            miurCode: normalizedMiur,
            status: user.status ?? '',
            birthDate: user.birthDate ?? '',
            country: user.country ?? 'Italia',
            language: user.language ?? 'Italiano',
            displayAge: user.displayAge ?? null,
            photoURL: user.photoURL ?? '',
            bio: user.bio ?? '',
            email: user.email,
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

  async updateNeuroSettings(
    uid: string,
    neuroSettings: NeuroSettings,
    isDemoUser?: boolean
  ): Promise<boolean> {
    if (!uid || isDemoUser) return true;
    try {
      await withTimeout(setDoc(doc(db, 'users', uid), { neuroSettings }, { merge: true }), 2500);
      return true;
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      return false;
    }
  },

  /**
   * Lists directory users strictly scoped to the caller's MIUR school tenant (`miurCode`),
   * matching Firestore Rules v3.1 multi-tenancy isolation.
   */
  async listUsers(
    excludeUid?: string,
    maxResults = 25,
    miurCode?: string
  ): Promise<PublicUserSummary[]> {
    const tenantCode = normalizeClientMiurCode(miurCode);
    try {
      const q = query(
        collection(db, 'users'),
        where('miurCode', '==', tenantCode),
        limit(maxResults)
      );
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
          miurCode: normalizeClientMiurCode(data.miurCode as string),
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
