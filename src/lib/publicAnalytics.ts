/**
 * Analytics for the public marketing pages, loaded AFTER the page is interactive.
 * Uses only firebase/app + firebase/analytics (no Auth, no Firestore). When the visitor later
 * enters the app, lib/firebase.ts reuses the same Firebase app instance.
 */
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { firebaseConfig } from './firebase-config';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
isSupported()
  .then((ok) => ok && getAnalytics(app))
  .catch(() => undefined);
