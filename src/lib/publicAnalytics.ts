/**
 * Analytics for the public marketing pages, loaded AFTER the page is interactive, and started only once the visitor accepts
 * analytics (lib/consent.ts). Uses only firebase/app + firebase/analytics (no Auth, no Firestore). When the visitor later
 * enters the app, lib/firebase.ts reuses the same Firebase app instance.
 */
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAnalytics, isSupported, setAnalyticsCollectionEnabled, type Analytics } from 'firebase/analytics';
import { firebaseConfig } from './firebase-config';
import { analyticsAllowed, onConsentChange } from './consent';

let instance: Analytics | null = null;
let starting: Promise<void> | null = null;

const start = (): void => {
  if (!analyticsAllowed()) return;
  if (instance) {
    setAnalyticsCollectionEnabled(instance, true);
    return;
  }
  starting ??= isSupported()
    .then((supported) => {
      if (!supported) return;
      const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
      instance = getAnalytics(app);
    })
    .catch(() => undefined);
};

start();
onConsentChange((choice) => {
  if (choice.analytics) start();
  else if (instance) setAnalyticsCollectionEnabled(instance, false);
});
