import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';

export type DataProviderMode = 'mock' | 'firebase';

const rawProvider = import.meta.env.VITE_DATA_PROVIDER;
export const DATA_PROVIDER: DataProviderMode =
  rawProvider === 'firebase' ? 'firebase' : 'mock';

const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
const storageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim();
const messagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim();
const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();
const measurementId = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim();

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

let analyticsPromise: Promise<Analytics | null> | null = null;

/**
 * Lazily initializes Firebase Analytics only in supported browser environments.
 */
export function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (!firebaseApp || typeof window === 'undefined' || !measurementId) {
    return Promise.resolve(null);
  }

  if (!analyticsPromise) {
    analyticsPromise = isSupported()
      .then((supported) => (supported && firebaseApp ? getAnalytics(firebaseApp) : null))
      .catch(() => null);
  }

  return analyticsPromise;
}
