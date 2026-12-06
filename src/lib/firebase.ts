import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage';

export type DataProviderMode = 'mock' | 'firebase';

const hasImportMetaEnv = typeof import.meta !== 'undefined' && Boolean(import.meta.env);

const rawProvider = hasImportMetaEnv
  ? import.meta.env.VITE_DATA_PROVIDER
  : process.env.VITE_DATA_PROVIDER;
export const DATA_PROVIDER: DataProviderMode =
  rawProvider === 'firebase' ? 'firebase' : 'mock';

const rawUseEmulators = hasImportMetaEnv
  ? import.meta.env.VITE_USE_FIREBASE_EMULATORS
  : process.env.VITE_USE_FIREBASE_EMULATORS;
const isDevEnv = hasImportMetaEnv ? Boolean(import.meta.env.DEV) : process.env.NODE_ENV !== 'production';

export const USE_FIREBASE_EMULATORS = rawUseEmulators === 'true' && isDevEnv;

const apiKey = (hasImportMetaEnv ? import.meta.env.VITE_FIREBASE_API_KEY : process.env.VITE_FIREBASE_API_KEY)?.trim();
const authDomain = (hasImportMetaEnv ? import.meta.env.VITE_FIREBASE_AUTH_DOMAIN : process.env.VITE_FIREBASE_AUTH_DOMAIN)?.trim();
const projectId = (hasImportMetaEnv ? import.meta.env.VITE_FIREBASE_PROJECT_ID : process.env.VITE_FIREBASE_PROJECT_ID)?.trim();
const storageBucket = (hasImportMetaEnv ? import.meta.env.VITE_FIREBASE_STORAGE_BUCKET : process.env.VITE_FIREBASE_STORAGE_BUCKET)?.trim();
const messagingSenderId = (hasImportMetaEnv ? import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID : process.env.VITE_FIREBASE_MESSAGING_SENDER_ID)?.trim();
const appId = (hasImportMetaEnv ? import.meta.env.VITE_FIREBASE_APP_ID : process.env.VITE_FIREBASE_APP_ID)?.trim();
const measurementId = (hasImportMetaEnv ? import.meta.env.VITE_FIREBASE_MEASUREMENT_ID : process.env.VITE_FIREBASE_MEASUREMENT_ID)?.trim();

export const isFirebaseConfigured = Boolean(apiKey && projectId && appId);

const firebaseConfig = {
  apiKey,
  authDomain,
  projectId,
  storageBucket,
  messagingSenderId,
  appId,
  measurementId,
};

let firebaseAppInstance: FirebaseApp | null = null;

if (isFirebaseConfigured) {
  try {
    firebaseAppInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  } catch {
    firebaseAppInstance = null;
  }
}

export const firebaseApp: FirebaseApp | null = firebaseAppInstance;
export const firebaseAuth: Auth | null = firebaseApp ? getAuth(firebaseApp) : null;
export const firebaseDb: Firestore | null = firebaseApp ? getFirestore(firebaseApp) : null;
export const firebaseStorage: FirebaseStorage | null = firebaseApp ? getStorage(firebaseApp) : null;

const globalWithEmulatorFlag = globalThis as typeof globalThis & {
  __BRIGHTPATH_EMULATORS_CONNECTED__?: boolean;
};

if (
  USE_FIREBASE_EMULATORS &&
  firebaseApp &&
  firebaseAuth &&
  firebaseDb &&
  firebaseStorage &&
  !globalWithEmulatorFlag.__BRIGHTPATH_EMULATORS_CONNECTED__
) {
  connectAuthEmulator(firebaseAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(firebaseDb, '127.0.0.1', 8080);
  connectStorageEmulator(firebaseStorage, '127.0.0.1', 9199);
  globalWithEmulatorFlag.__BRIGHTPATH_EMULATORS_CONNECTED__ = true;
}

export function assertFirebaseAuth(): Auth {
  if (!firebaseAuth) {
    throw new Error(
      'Firebase Auth is not configured. Check your VITE_FIREBASE_* environment variables.',
    );
  }
  return firebaseAuth;
}

export function assertFirebaseDb(): Firestore {
  if (!firebaseDb) {
    throw new Error(
      'Cloud Firestore is not configured. Check your VITE_FIREBASE_* environment variables.',
    );
  }
  return firebaseDb;
}

export function assertFirebaseStorage(): FirebaseStorage {
  if (!firebaseStorage) {
    throw new Error(
      'Firebase Storage is not configured. Check your VITE_FIREBASE_* environment variables.',
    );
  }
  return firebaseStorage;
}

/**
 * Creates an isolated secondary Firebase Auth app instance so an authenticated
 * Parent can provision a supervised Student login (PO-01) without replacing
 * the Parent's active session.
 */
export function createSecondaryAuthClient(appNameSuffix = Date.now().toString(36)): {
  app: FirebaseApp;
  auth: Auth;
} {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase is not configured.');
  }
  const app = initializeApp(firebaseConfig, `secondary-auth-${appNameSuffix}`);
  const auth = getAuth(app);
  if (USE_FIREBASE_EMULATORS) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  return { app, auth };
}

let analyticsPromise: Promise<Analytics | null> | null = null;

/**
 * Lazily initializes Firebase Analytics only in supported browser environments.
 */
export function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (!firebaseApp || typeof window === 'undefined' || !measurementId || USE_FIREBASE_EMULATORS) {
    return Promise.resolve(null);
  }

  if (!analyticsPromise) {
    analyticsPromise = isSupported()
      .then((supported) => (supported && firebaseApp ? getAnalytics(firebaseApp) : null))
      .catch(() => null);
  }

  return analyticsPromise;
}
