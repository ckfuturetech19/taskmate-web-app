import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getAnalytics, isSupported, Analytics } from 'firebase/analytics';
import { firebaseConfig } from './firebase-config';

// Initialize Firebase App safely (HMR-safe)
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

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

export { app, auth, db, googleProvider, analytics };
export default app;
