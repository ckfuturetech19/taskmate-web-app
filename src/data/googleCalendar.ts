import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, where, type Unsubscribe } from 'firebase/firestore';
import { db } from '@/lib/firebase';

/** Sync state written by Cloud Functions to users/{uid}/calendar_sync/status. */
export interface GoogleSyncStatus {
  connected: boolean;
  lastSyncedAt?: string | null;
  lastSyncError?: string | null;
}

/** A Google event (not created in TaskMate) mirrored read-only into users/{uid}/google_events. */
export interface GoogleMirrorEvent {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  startMs: number;
  endMs: number;
  allDay: boolean;
  htmlLink: string | null;
  /** True for a public holiday from Google's holiday calendar (synced by the server), false for a user's own Google event. */
  holiday?: boolean;
}

/** Stale threshold for automatic sync when the calendar opens (matches the Flutter app). */
export const AUTO_SYNC_AFTER_MS = 5 * 60 * 1000;

export function watchGoogleSyncStatus(uid: string, onData: (s: GoogleSyncStatus) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid, 'calendar_sync', 'status'),
    (snap) => onData((snap.data() as GoogleSyncStatus | undefined) ?? { connected: false }),
    () => onData({ connected: false }),
  );
}

/** Mirrored Google events whose start falls in [start, end). */
export async function fetchGoogleEvents(uid: string, start: Date, end: Date): Promise<GoogleMirrorEvent[]> {
  const q = query(
    collection(db, 'users', uid, 'google_events'),
    where('startMs', '>=', start.getTime()),
    where('startMs', '<', end.getTime()),
    orderBy('startMs'),
    limit(500),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const x = d.data();
    const startMs = Number(x.startMs ?? 0);
    return {
      id: d.id,
      title: (x.title as string) || '(No title)',
      description: (x.description as string | null) ?? null,
      location: (x.location as string | null) ?? null,
      startMs,
      endMs: Number(x.endMs ?? startMs + 30 * 60 * 1000),
      allDay: x.allDay === true,
      htmlLink: (x.htmlLink as string | null) ?? null,
      holiday: x.source === 'holiday',
    };
  });
}

/** Calls a Google Calendar Cloud Function. Errors carry the server's user-facing message. */
export async function callGoogleFunction<T = Record<string, unknown>>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  const [{ getFunctions, httpsCallable }, { default: app }] = await Promise.all([
    import('firebase/functions'),
    import('@/lib/firebase'),
  ]);
  const fns = getFunctions(app, 'us-central1');
  try {
    const res = await httpsCallable<Record<string, unknown>, T>(fns, name)(data);
    return res.data;
  } catch (err) {
    const message = (err as { message?: string })?.message;
    throw new Error(message || 'Google Calendar request failed. Try again.');
  }
}
