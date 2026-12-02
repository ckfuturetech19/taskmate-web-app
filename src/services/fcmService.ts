import {
  getMessaging,
  getToken,
  onMessage,
  deleteToken,
  isSupported,
  Messaging,
} from 'firebase/messaging';
import { saveWebFcmToken, clearWebFcmToken } from '@/data/fcmToken';
import { default as firebaseApp, db } from '@/lib/firebase';
// [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY || '';

class FCMService {
  private messaging: Messaging | null = null;
  private currentToken: string | null = null;
  private foregroundListenerAttached = false;

  /** Can this browser receive web push at all? (no Notification API, no service worker, or iOS Safari outside an installed app) */
  async canUsePush(): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) return false;
    return isSupported().catch(() => false);
  }

  getCurrentToken(): string | null {
    return this.currentToken;
  }

  async initialize(): Promise<boolean> {
    try {
      if (typeof window === 'undefined') return false;
      if (!('Notification' in window)) return false;
      if (!('serviceWorker' in navigator)) return false;

      const supported = await isSupported().catch(() => false);
      if (!supported) {
        console.log('Firebase Messaging is not supported in this browser');
        return false;
      }

      if (!this.messaging) {
        this.messaging = getMessaging(firebaseApp);
      }

      // Register service worker if not already registered
      await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      return true;
    } catch (error) {
      console.error('Error initializing FCM Service:', error);
      return false;
    }
  }

  async requestPermissionAndSaveToken(userId: string): Promise<string | null> {
    try {
      const initialized = this.messaging ? true : await this.initialize();
      if (!initialized || !this.messaging) return null;

      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') return null;

      if (!VAPID_KEY) {
        console.warn('Missing VITE_FIREBASE_VAPID_KEY; skipping web push token registration');
        return null;
      }

      const registration = await navigator.serviceWorker.ready;
      const token = await getToken(this.messaging, {
        vapidKey: VAPID_KEY,
        serviceWorkerRegistration: registration,
      });

      if (token) {
        this.currentToken = token;

        // Save to users/{uid}.webFcmToken: the field the reminder Cloud Functions read
        try {
          await saveWebFcmToken(db, userId, token);
        } catch (firestoreError) {
          console.warn('Could not persist FCM token to Firestore:', firestoreError);
          this.currentToken = null; // not stored, so do not pretend reminders will arrive
          return null;
        }

        // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
        // await api.put('/users/profile', { webFcmToken: token });
        // console.log('FCM Web Token saved to backend');

        this.setupForegroundHandler();
      }
      return token;
    } catch (error) {
      console.error('Error in FCM requestPermissionAndSaveToken:', error);
      return null;
    }
  }

  async requestPermissionAndGetToken(userId: string): Promise<string | null> {
    return this.requestPermissionAndSaveToken(userId);
  }

  private setupForegroundHandler() {
    if (!this.messaging || this.foregroundListenerAttached) return;
    this.foregroundListenerAttached = true;

    onMessage(this.messaging, (payload) => {
      console.log('Foreground message:', payload);
    });
  }

  async deleteToken(userId?: string) {
    try {
      if (this.messaging) {
        await deleteToken(this.messaging);
      }

      if (userId) {
        try {
          await clearWebFcmToken(db, userId);
        } catch (firestoreError) {
          console.warn('Could not clear FCM token in Firestore:', firestoreError);
        }
      }

      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // await api.put('/users/profile', { webFcmToken: null });

      this.currentToken = null;
    } catch (error) {
      console.error('Error deleting FCM token:', error);
    }
  }
}

export const fcmService = new FCMService();
