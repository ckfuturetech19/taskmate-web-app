import { doc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';

/**
 * Where the web push token lives: users/{uid}.webFcmToken.
 * This is the field the reminder Cloud Functions read (`user.fcmToken || user.webFcmToken` in
 * reminders/reminderEngine.ts, recurring/recurringEngine.ts, milestones/milestoneEngine.ts).
 * (The web app used to write user_profiles/{uid}, which no function reads, so web reminders
 * were never delivered.) Rules: the owner may update their own users doc; the token field is
 * not one of the protected billing/role fields.
 */
export const saveWebFcmToken = (db: Firestore, uid: string, token: string) =>
  setDoc(doc(db, 'users', uid), { webFcmToken: token, webFcmTokenUpdatedAt: serverTimestamp() }, { merge: true });

export const clearWebFcmToken = (db: Firestore, uid: string) =>
  setDoc(doc(db, 'users', uid), { webFcmToken: null, webFcmTokenUpdatedAt: serverTimestamp() }, { merge: true });
