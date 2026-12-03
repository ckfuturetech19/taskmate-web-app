/**
 * Attendance: clock in and clock out, one record per person per day. Firestore layout, enforced by
 * ../../taskmate/firestore.rules:
 *
 *   organizations/{orgId}/attendance/{uid}_{YYYY-MM-DD}    uid, date, inAt, outAt, createdAt, updatedAt
 *
 * Clock-in and clock-out times are the server's time (serverTimestamp), so nobody can back-date them.
 */
import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { attendanceIdOf } from '../lib/orgAttendance';
import type { DataContext } from './guard';
import { toIso } from './model';

export interface AttendanceRecord {
  id: string;
  uid: string;
  date: string;
  inAt: string | null;
  outAt: string | null;
}

type Raw = Record<string, unknown>;
const EST = { serverTimestamps: 'estimate' } as const;
/** `in` queries take at most 30 values. */
const CHUNK = 30;

export const attendanceFromDoc = (id: string, d: Raw): AttendanceRecord => ({
  id,
  uid: typeof d.uid === 'string' ? d.uid : '',
  date: typeof d.date === 'string' ? d.date : '',
  inAt: toIso(d.inAt) ?? null,
  outAt: toIso(d.outAt) ?? null,
});

const attendanceCol = (c: DataContext, orgId: string) => collection(c.db, 'organizations', orgId, 'attendance');

/** The signed-in person's own records. The page shows the recent days from these. */
export function subscribeMyAttendance(
  c: DataContext,
  orgId: string,
  onData: (rows: AttendanceRecord[]) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(attendanceCol(c, orgId), where('uid', '==', c.uid)),
    (snap) => onData(snap.docs.map((d) => attendanceFromDoc(d.id, d.data(EST)))),
    onError,
  );
}

/**
 * One day's records: everyone's for owners and admins ('all'), or only the given people's (a manager's reports).
 * Managers get one query per 30 people, so the rules can check each record they read.
 */
export function subscribeDayBoard(
  c: DataContext,
  orgId: string,
  date: string,
  scope: 'all' | string[],
  onData: (rows: AttendanceRecord[]) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  const col = attendanceCol(c, orgId);
  if (scope === 'all') {
    return onSnapshot(query(col, where('date', '==', date)), (snap) => onData(snap.docs.map((d) => attendanceFromDoc(d.id, d.data(EST)))), onError);
  }
  if (scope.length === 0) {
    onData([]);
    return () => undefined;
  }
  const parts: AttendanceRecord[][] = [];
  const unsubs: Unsubscribe[] = [];
  for (let i = 0; i * CHUNK < scope.length; i++) {
    const uids = scope.slice(i * CHUNK, (i + 1) * CHUNK);
    parts[i] = [];
    unsubs.push(
      onSnapshot(
        query(col, where('uid', 'in', uids), where('date', '==', date)),
        (snap) => {
          parts[i] = snap.docs.map((d) => attendanceFromDoc(d.id, d.data(EST)));
          onData(parts.flat());
        },
        onError,
      ),
    );
  }
  return () => unsubs.forEach((u) => u());
}

/** Clock in now. Only one clock-in per day: a second one is refused before anything is written. */
export async function clockIn(c: DataContext, orgId: string, date: string): Promise<void> {
  const ref = doc(c.db, 'organizations', orgId, 'attendance', attendanceIdOf(c.uid, date));
  await runTransaction(c.db, async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists()) throw new Error('You have already clocked in today.');
    tx.set(ref, {
      uid: c.uid,
      date,
      inAt: serverTimestamp(),
      outAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

/** Clock out now. Needs a clock-in for the day, and can only happen once. */
export async function clockOut(c: DataContext, orgId: string, date: string): Promise<void> {
  const ref = doc(c.db, 'organizations', orgId, 'attendance', attendanceIdOf(c.uid, date));
  await runTransaction(c.db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Clock in first.');
    if (snap.data().outAt) throw new Error('You have already clocked out today.');
    tx.update(ref, { outAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
}
