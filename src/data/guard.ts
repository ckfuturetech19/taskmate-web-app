import { doc, getDocFromServer, type Firestore } from 'firebase/firestore';
import {
  decide,
  deriveEntitlement,
  EntitlementError,
  UNVERIFIED,
  type Entitlement,
  type RestrictedAction,
  type Usage,
} from '@/lib/entitlements';

export interface DataContext {
  db: Firestore;
  uid: string;
}

/**
 * Read the subscription straight from the server, bypassing the local cache, so a
 * stale or tampered client state can never grant access. Any failure => unverified.
 */
export async function fetchEntitlement(ctx: DataContext): Promise<Entitlement> {
  try {
    const snap = await getDocFromServer(doc(ctx.db, 'users', ctx.uid));
    return snap.exists() ? deriveEntitlement(snap.data()) : UNVERIFIED;
  } catch {
    return UNVERIFIED;
  }
}

/** Throws EntitlementError unless `action` is allowed for this user right now. */
export async function requireAllowed(ctx: DataContext, action: RestrictedAction, usage: Usage = {}): Promise<Entitlement> {
  const ent = await fetchEntitlement(ctx);
  const d = decide(action, ent, usage);
  if (!d.allowed) throw new EntitlementError(d);
  return ent;
}

/**
 * Serialise async work per key within this tab so two quick clicks (or two components)
 * cannot both pass a count check before either has written.
 */
const chains = new Map<string, Promise<unknown>>();
export function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  const tail = next.then(
    () => undefined,
    () => undefined,
  ).then(() => { if (chains.get(key) === tail) chains.delete(key); });
  chains.set(key, tail);
  return next;
}
