/**
 * Repeating organization tasks: the rule a task repeats by, the checks it must pass, and the day the next
 * occurrence falls on. Pure functions (no Firestore), so they are unit tested. Days are YYYY-MM-DD strings,
 * computed in UTC so no time zone can move them.
 */

export const REPEAT_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export type RepeatFrequency = (typeof REPEAT_FREQUENCIES)[number];

/** Repeat every `interval` days, weeks or months. */
export interface OrgRepeat {
  frequency: RepeatFrequency;
  interval: number;
}

export const REPEAT_MAX_INTERVAL = 12;

const UNIT: Record<RepeatFrequency, string> = { daily: 'day', weekly: 'week', monthly: 'month' };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function toUtc(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(t: Date): string {
  return t.toISOString().slice(0, 10);
}

/** `day` plus `n` days. */
export function addDays(day: string, n: number): string {
  const t = toUtc(day);
  t.setUTCDate(t.getUTCDate() + n);
  return fromUtc(t);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
}

/**
 * `day` plus `n` months, keeping the day of the month. When the target month is shorter, the last day of that
 * month is used (January 31 plus one month is February 28, or 29 in a leap year).
 */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastOfTarget = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, lastOfTarget));
  return fromUtc(first);
}

/** The due day of the occurrence after one due on `due`. The schedule follows the due day, not the day it was finished. */
export function nextDueDay(due: string, rule: OrgRepeat): string {
  if (rule.frequency === 'daily') return addDays(due, rule.interval);
  if (rule.frequency === 'weekly') return addDays(due, 7 * rule.interval);
  return addMonths(due, rule.interval);
}

/** The start day of the next occurrence: the start keeps the same distance from the due day it had. */
export function nextStartDay(start: string | null, due: string, nextDue: string): string | null {
  return start ? addDays(start, daysBetween(due, nextDue)) : null;
}

/**
 * Why a repeat rule cannot be saved on a task with this due day, or null when it can. A repeating task needs a
 * due day, because the next occurrence is worked out from it.
 */
export function repeatProblem(rule: OrgRepeat | null | undefined, due: string | null | undefined): string | null {
  if (!rule) return null;
  if (!(REPEAT_FREQUENCIES as readonly string[]).includes(rule.frequency)) return 'Choose how often the task repeats.';
  if (!Number.isInteger(rule.interval) || rule.interval < 1 || rule.interval > REPEAT_MAX_INTERVAL) {
    return `Repeat every 1 to ${REPEAT_MAX_INTERVAL} days, weeks or months.`;
  }
  if (!due || !DAY.test(due)) return 'A repeating task needs a due date.';
  return null;
}

/** The rule as stored, or null when the stored value is missing or not a valid rule. */
export function repeatFromDoc(value: unknown): OrgRepeat | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as { frequency?: unknown; interval?: unknown };
  if (!(REPEAT_FREQUENCIES as readonly unknown[]).includes(v.frequency)) return null;
  if (typeof v.interval !== 'number' || !Number.isInteger(v.interval) || v.interval < 1 || v.interval > REPEAT_MAX_INTERVAL) return null;
  return { frequency: v.frequency as RepeatFrequency, interval: v.interval };
}

/**
 * The document id of the occurrence due on `dueDay`. It depends only on the task and the day, so two people who
 * both create the next occurrence write the same document, never two.
 */
export function occurrenceId(originId: string, dueDay: string): string {
  return `${originId}_${dueDay}`;
}

/** Words for a rule the person sees: "Repeats every week", "Repeats every 3 months". */
export function repeatSummary(rule: OrgRepeat | null): string {
  if (!rule) return 'Does not repeat';
  const unit = UNIT[rule.frequency];
  if (rule.interval === 1) return `Repeats every ${unit}`;
  return `Repeats every ${rule.interval} ${unit}s`;
}
