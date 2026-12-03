/**
 * Calendar rules from the TaskMate Calendar Master Prompt, section 8 (rules 2-4).
 * Pure functions only: no Firestore, no React. Times are UTC instants plus an IANA time zone.
 */

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // Sunday = 0

/** A calendar date with no time or zone, e.g. an all-day date "2026-12-03". */
export interface PlainDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

/** Parses "YYYY-MM-DD". Returns null for anything that is not a real date. */
export function parsePlainDate(value: string): PlainDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d: PlainDate = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  return isRealDate(d) ? d : null;
}

export function formatPlainDate(d: PlainDate): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}

export function isRealDate(d: PlainDate): boolean {
  if (d.month < 1 || d.month > 12 || d.day < 1) return false;
  return d.day <= daysInMonth(d.year, d.month);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Day number since 1970-01-01 for a plain date (no time zone involved). */
export function dayNumber(d: PlainDate): number {
  return Math.round(Date.UTC(d.year, d.month - 1, d.day) / 86_400_000);
}

export function fromDayNumber(n: number): PlainDate {
  const dt = new Date(n * 86_400_000);
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
}

export function weekdayOf(d: PlainDate): Weekday {
  return new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay() as Weekday;
}

/**
 * All-day events are stored as plain dates with an EXCLUSIVE end date (rule 2).
 * A one-day event on Dec 3 is start Dec 3, end Dec 4. The end must be after the start.
 */
export function validateAllDayRange(start: PlainDate, endExclusive: PlainDate): string | null {
  if (dayNumber(endExclusive) <= dayNumber(start)) return 'The end date must be after the start date.';
  return null;
}

/** Timed events: end must not precede start (rule 4). Zero-length events are allowed. */
export function validateTimedRange(startUtcMs: number, endUtcMs: number): string | null {
  if (!Number.isFinite(startUtcMs) || !Number.isFinite(endUtcMs)) return 'Pick a valid start and end.';
  if (endUtcMs < startUtcMs) return 'The end time cannot be before the start time.';
  return null;
}

/** Offset of an IANA time zone from UTC at a given instant, in minutes (DST-aware). */
export function zoneOffsetMinutes(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - utcMs) / 60_000);
}

/**
 * Converts a wall-clock time in a zone ("2026-12-03 09:30" in Asia/Kolkata) to a UTC instant.
 * Returns null for a wall-clock time that does not exist (spring-forward gap).
 */
export function wallClockToUtc(date: PlainDate, minutesOfDay: number, timeZone: string): number | null {
  const wall = Date.UTC(date.year, date.month - 1, date.day) + minutesOfDay * 60_000;
  // Two passes handle offsets that differ before and after the transition.
  let guess = wall - zoneOffsetMinutes(wall, timeZone) * 60_000;
  guess = wall - zoneOffsetMinutes(guess, timeZone) * 60_000;
  const check = guess + zoneOffsetMinutes(guess, timeZone) * 60_000;
  return check === wall ? guess : null;
}

export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface RecurrenceRule {
  freq: Frequency;
  interval: number; // >= 1
  /** WEEKLY only: weekdays the series repeats on. Defaults to the start weekday. */
  byDay?: Weekday[];
  /** Stop after this many occurrences (inclusive of the first). */
  count?: number;
  /** Stop after this date (inclusive). */
  until?: PlainDate;
}

/**
 * Expands a recurrence into plain dates within [from, to] (inclusive).
 * The clock time is kept by the caller, so occurrences keep their local time across DST (rule 3).
 * Safety cap: at most 5,000 candidate days are examined per call.
 */
export function expandRecurrence(start: PlainDate, rule: RecurrenceRule, from: PlainDate, to: PlainDate): PlainDate[] {
  if (rule.interval < 1) return [];
  const startN = dayNumber(start);
  const fromN = dayNumber(from);
  const toN = dayNumber(to);
  const untilN = rule.until ? dayNumber(rule.until) : Number.POSITIVE_INFINITY;
  const byDay = rule.freq === 'WEEKLY' ? new Set(rule.byDay?.length ? rule.byDay : [weekdayOf(start)]) : null;

  const out: PlainDate[] = [];
  let occurrence = 0;
  let examined = 0;
  for (let n = startN; n <= toN && n <= untilN && examined < 5000; n++, examined++) {
    const d = fromDayNumber(n);
    if (!matches(start, d, rule, byDay)) continue;
    occurrence++;
    if (rule.count !== undefined && occurrence > rule.count) break;
    if (n >= fromN) out.push(d);
  }
  return out;
}

function matches(start: PlainDate, d: PlainDate, rule: RecurrenceRule, byDay: Set<Weekday> | null): boolean {
  const s = dayNumber(start);
  const n = dayNumber(d);
  switch (rule.freq) {
    case 'DAILY':
      return (n - s) % rule.interval === 0;
    case 'WEEKLY': {
      if (!byDay?.has(weekdayOf(d))) return false;
      // Weeks are counted from the start date's week (Sunday-based).
      const startWeek = Math.floor((s - weekdayOf(start)) / 7);
      const dWeek = Math.floor((n - weekdayOf(d)) / 7);
      return (dWeek - startWeek) % rule.interval === 0 && n >= s;
    }
    case 'MONTHLY': {
      const months = (d.year - start.year) * 12 + (d.month - start.month);
      return months >= 0 && months % rule.interval === 0 && d.day === start.day;
    }
    case 'YEARLY': {
      const years = d.year - start.year;
      return years >= 0 && years % rule.interval === 0 && d.month === start.month && d.day === start.day;
    }
  }
}
