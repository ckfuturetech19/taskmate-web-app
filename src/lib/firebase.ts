import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage, connectStorageEmulator } from 'firebase/storage';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';
import { firebaseConfig } from './firebase-config';

// Initialize Firebase App safely (HMR-safe)
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// Local testing only (npm run dev:auth-emulator): point sign-in at the Firebase Auth emulator so auth flows
// can be exercised with throwaway accounts, never touching the real project. Off unless explicitly enabled.
if (import.meta.env.VITE_USE_AUTH_EMULATOR === 'true') {
  try {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  } catch {
    /* already connected (HMR) */
  }
  try {
    connectFirestoreEmulator(db, '127.0.0.1', 8085);
  } catch {
    /* already connected (HMR) */
  }
  try {
    connectStorageEmulator(storage, '127.0.0.1', 9199);
  } catch {
    /* already connected (HMR) */
  }
}

// Configure Google Auth Provider
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});
googleProvider.addScope('profile');
googleProvider.addScope('email');

// Initialize Firebase Analytics only in supported browser environments
let analytics: Analytics | null = null;
const analyticsReady: Promise<Analytics | null> =
  typeof window !== 'undefined'
    ? isSupported()
        .then((supported) => {
          if (supported) {
            analytics = getAnalytics(app);
            return analytics;
          }
          return null;
        })
        .catch(() => null)
    : Promise.resolve(null);

export const getFirebaseAnalytics = () => analyticsReady;

export { app, auth, db, storage, googleProvider, analytics };
export default app;
