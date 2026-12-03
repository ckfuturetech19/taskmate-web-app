/**
 * Pure helpers for changing one occurrence of a repeating event (master prompt, section 4 "Recurrence").
 * "This event" writes an exception; "This and following" ends the series before the occurrence and
 * optionally starts a new one; "All events" edits the series itself. Nothing here touches Firestore.
 */
import { expandRecurrence, dayNumber, formatPlainDate, parsePlainDate, type RecurrenceRule } from './calendarEngine';
import type { CalendarEvent, StoredRecurrence } from './calendarEvents';

export type Scope = 'this' | 'following' | 'all';

export function addPlainDays(value: string, n: number): string {
  const p = parsePlainDate(value);
  if (!p) return value;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + n));
  return formatPlainDate({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export function dayCountBetween(a: string, b: string): number {
  const pa = parsePlainDate(a);
  const pb = parsePlainDate(b);
  if (!pa || !pb) return 0;
  return Math.round((Date.UTC(pb.year, pb.month - 1, pb.day) - Date.UTC(pa.year, pa.month - 1, pa.day)) / 86_400_000);
}

function ruleOf(rec: StoredRecurrence): RecurrenceRule {
  return {
    freq: rec.freq,
    interval: Math.max(1, rec.interval || 1),
    byDay: rec.byDay,
    count: rec.count,
    until: rec.until ? parsePlainDate(rec.until) ?? undefined : undefined,
  };
}

/** How many occurrences of the series come before `originalDate` (the rule's count still applies). */
export function countBefore(ev: CalendarEvent, originalDate: string): number {
  const rec = ev.recurrence;
  if (!rec) return 0;
  const start = parsePlainDate(ev.startDate);
  const upTo = parsePlainDate(addPlainDays(originalDate, -1));
  if (!start || !upTo) return 0;
  if (dayNumber(upTo) < dayNumber(start)) return 0;
  return expandRecurrence(start, ruleOf(rec), start, upTo).length;
}

/** The series rule after it is ended just before `originalDate`. `empty` means nothing is left. */
export function truncateSeries(ev: CalendarEvent, originalDate: string): { empty: boolean; recurrence: StoredRecurrence | null } {
  const rec = ev.recurrence;
  if (!rec) return { empty: false, recurrence: null };
  const before = countBefore(ev, originalDate);
  if (before === 0) return { empty: true, recurrence: rec };
  if (rec.count) return { empty: false, recurrence: { ...rec, count: before } };
  return { empty: false, recurrence: { ...rec, until: addPlainDays(originalDate, -1) } };
}

/** The rule for a new series that starts at `originalDate`: the rest of the count, or the same open-ended rule. */
export function followOnRecurrence(ev: CalendarEvent, originalDate: string): StoredRecurrence | null {
  const rec = ev.recurrence;
  if (!rec) return null;
  if (rec.count) {
    const remaining = rec.count - countBefore(ev, originalDate);
    return remaining > 0 ? { ...rec, count: remaining } : null;
  }
  return rec;
}
