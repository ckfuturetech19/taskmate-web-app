/**
 * Attendance: clock in and clock out, one record per person per day. Pure helpers; the Firestore rules
 * (../../taskmate/firestore.rules) decide who may write each part, and clock times are always the server's.
 */

export const ATTENDANCE_MAX_MINUTES = 24 * 60;

export type AttendanceState = 'not-in' | 'in' | 'out';

/** A local calendar day as YYYY-MM-DD. Days follow the person's own clock and time zone. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The record id: one per person per day, so a second clock-in on the same day has nowhere to go. */
export function attendanceIdOf(uid: string, day: string): string {
  return `${uid}_${day}`;
}

/** Whole minutes between two instants: never negative, and never more than a day. */
export function workedMinutes(inAt: Date, outAt: Date): number {
  const m = Math.round((outAt.getTime() - inAt.getTime()) / 60000);
  return Math.min(ATTENDANCE_MAX_MINUTES, Math.max(0, m));
}

/** Minutes so far for a record: until clock out if there is one, otherwise until `now`. */
export function recordMinutes(inAt: Date | null, outAt: Date | null, now: Date): number {
  if (!inAt) return 0;
  return workedMinutes(inAt, outAt ?? now);
}

/**
 * The minutes a day's record counts toward a week: its length when it is finished, its length so far when it is today,
 * and nothing for an earlier day with no clock out (its end is unknown).
 */
export function countedMinutes(rec: { date: string; inAt: string | null; outAt: string | null } | undefined, today: string, now: Date): number {
  if (!rec?.inAt) return 0;
  if (!rec.outAt && rec.date !== today) return 0;
  return recordMinutes(new Date(rec.inAt), rec.outAt ? new Date(rec.outAt) : null, now);
}

export function stateOf(rec: { inAt: string | null; outAt: string | null } | undefined): AttendanceState {
  if (!rec || !rec.inAt) return 'not-in';
  return rec.outAt ? 'out' : 'in';
}

/** "7h 05m" and "0h 40m". */
export function formatMinutes(m: number): string {
  const v = Math.max(0, Math.round(m));
  return `${Math.floor(v / 60)}h ${String(v % 60).padStart(2, '0')}m`;
}

/** The day itself and the days before it, newest first. */
export function lastDays(today: Date, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)));
  return out;
}
