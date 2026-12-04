import { doc, getDoc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';

/**
 * Creates `users/{uid}` for an account that does not have one yet, with no plan fields, so the account reads as Free.
 * Plan fields (isPro, proEndDate, ...) belong to the server and the rules refuse them from clients, and an existing
 * document is never written here. Without this document the entitlement gate reads the account as unverified and
 * refuses every write with "Your subscription could not be verified".
 */
export async function ensureUserDoc(
  db: Firestore,
  uid: string,
  info: { email?: string | null; displayName?: string | null },
): Promise<void> {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;
  await setDoc(
    ref,
    {
      email: info.email ?? '',
      displayName: info.displayName ?? '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
