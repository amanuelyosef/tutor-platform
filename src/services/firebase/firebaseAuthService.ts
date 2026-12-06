import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, writeBatch } from 'firebase/firestore';
import { BRAND_CONFIG } from '@/config/brand';
import { assertFirebaseAuth, assertFirebaseDb, firebaseAuth } from '@/lib/firebase';
import type { IAuthService, RegisterPayload } from '@/services/interfaces/authService';
import type { ParentProfile, User } from '@/types/domain';
import { formatEthiopianPhone, stripUndefined, toUser } from './firebaseHelpers';

function mapFirebaseAuthError(error: unknown, fallback: string): Error {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code?: string }).code ?? '');
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/user-not-found':
      case 'auth/wrong-password':
        return new Error('Invalid email or password.');
      case 'auth/email-already-in-use':
        return new Error('An account with this email address already exists.');
      case 'auth/weak-password':
        return new Error('Password must be at least 8 characters long.');
      case 'auth/invalid-email':
        return new Error('Please enter a valid email address.');
      case 'auth/too-many-requests':
        return new Error('Too many failed attempts. Please wait a moment and try again.');
      default:
        break;
    }
  }
  return error instanceof Error ? error : new Error(fallback);
}

async function fetchUserProfileDoc(uid: string): Promise<User | null> {
  const db = assertFirebaseDb();
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) {
    return null;
  }
  return toUser(snap.id, snap.data());
}

/**
 * Subscribes to live Firebase Auth state changes and hydrates the corresponding
 * `users/{uid}` Firestore record. Used by `AuthContext` in Firebase mode.
 */
export function subscribeToFirebaseAuth(callback: (user: User | null) => void): () => void {
  const auth = firebaseAuth;
  if (!auth) {
    callback(null);
    return () => undefined;
  }

  return onAuthStateChanged(auth, async (fbUser) => {
    if (!fbUser) {
      callback(null);
      return;
    }
    try {
      const profile = await fetchUserProfileDoc(fbUser.uid);
      if (!profile || profile.status === 'SUSPENDED') {
        await signOut(auth);
        callback(null);
        return;
      }
      callback(profile);
    } catch {
      callback(null);
    }
  });
}

export const firebaseAuthService: IAuthService = {
  async getCurrentUser(): Promise<User | null> {
    const auth = assertFirebaseAuth();
    await auth.authStateReady();
    const fbUser = auth.currentUser;
    if (!fbUser) {
      return null;
    }
    const profile = await fetchUserProfileDoc(fbUser.uid);
    if (!profile || profile.status === 'SUSPENDED') {
      await signOut(auth);
      return null;
    }
    return profile;
  },

  async login(email: string, password: string): Promise<User> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new Error('Please enter both your email address and password.');
    }

    const auth = assertFirebaseAuth();
    let uid: string;
    try {
      const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
      uid = cred.user.uid;
    } catch (err) {
      throw mapFirebaseAuthError(err, 'Unable to sign in.');
    }

    const profile = await fetchUserProfileDoc(uid);
    if (!profile) {
      await signOut(auth);
      throw new Error('User profile record was not found. Please contact platform support.');
    }
    if (profile.status === 'SUSPENDED') {
      await signOut(auth);
      throw new Error('This account has been suspended. Please contact platform support.');
    }

    return profile;
  },

  async register(payload: RegisterPayload): Promise<User> {
    if (payload.role !== 'PARENT' && payload.role !== 'TUTOR') {
      throw new Error(
        'Self-registration is restricted to Parent and Tutor accounts. Students are added by Parents.',
      );
    }

    const fullName = payload.fullName.trim();
    const normalizedEmail = payload.email.trim().toLowerCase();
    const subCity = payload.subCity.trim() || 'Bole';

    if (!fullName || !normalizedEmail || !payload.password) {
      throw new Error('Please complete all required registration fields.');
    }
    if (payload.password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    const auth = assertFirebaseAuth();
    const db = assertFirebaseDb();
    const formattedPhone = formatEthiopianPhone(payload.phone);

    let credUser;
    try {
      const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, payload.password);
      credUser = cred.user;
    } catch (err) {
      throw mapFirebaseAuthError(err, 'Unable to create account.');
    }

    const uid = credUser.uid;
    const nowIso = new Date().toISOString();

    const newUser: User = {
      id: uid,
      email: normalizedEmail,
      phone: formattedPhone,
      role: payload.role,
      status: 'ACTIVE',
      fullName,
      createdAt: nowIso,
    };

    try {
      await updateProfile(credUser, { displayName: fullName });

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), stripUndefined({ ...newUser }));

      if (payload.role === 'PARENT') {
        const parentProfile: ParentProfile = {
          id: uid,
          userId: uid,
          fullName,
          city: BRAND_CONFIG.defaultCity,
          subCity,
          preferredContact: 'PHONE',
        };
        batch.set(doc(db, 'parents', uid), stripUndefined({ ...parentProfile }));
      } else {
        batch.set(
          doc(db, 'tutors', uid),
          stripUndefined({
            id: uid,
            userId: uid,
            fullName,
            bio: `New tutor applicant based in ${subCity}, ${BRAND_CONFIG.defaultCity}. Complete your profile and upload credentials for Admin verification.`,
            yearsExperience: 1,
            deliveryMode: 'PHYSICAL',
            serviceAreas: [subCity],
            hourlyRateEtb: 600,
            verificationStatus: 'PENDING',
            curriculumIds: [],
            subjectIds: [],
            isNewTutor: true,
            verifiedQualificationCount: 0,
            verifiedCredentials: [],
          }),
        );
        batch.set(
          doc(db, 'tutors', uid, 'private', 'contact'),
          stripUndefined({
            phone: formattedPhone,
            email: normalizedEmail,
          }),
        );
      }

      await batch.commit();
      return newUser;
    } catch (err) {
      try {
        await deleteUser(credUser);
      } catch {
        // Ignore rollback failure
      }
      throw err instanceof Error ? err : new Error('Failed to initialize account profile.');
    }
  },

  async logout(): Promise<void> {
    const auth = assertFirebaseAuth();
    await signOut(auth);
  },

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      throw new Error('Please enter a valid email address.');
    }

    const auth = assertFirebaseAuth();
    try {
      await sendPasswordResetEmail(auth, normalizedEmail);
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err) {
        const code = String((err as { code?: string }).code ?? '');
        if (code !== 'auth/user-not-found') {
          throw mapFirebaseAuthError(err, 'Unable to send password reset email.');
        }
      }
    }

    return {
      message: `If an account is registered under ${normalizedEmail}, password reset instructions have been sent.`,
    };
  },

  async switchDemoPersona(_userId: string): Promise<User> {
    throw new Error(
      'Demo persona switching is disabled in Firebase mode. Please sign in with your account credentials.',
    );
  },
};
