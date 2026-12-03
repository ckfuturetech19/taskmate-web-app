/** Pure date helpers for the Calendar page. Local time is used for display and input; storage is ISO UTC. */

export type CalendarView = 'day' | 'week' | 'month' | 'custom' | 'schedule' | 'year';

export const CALENDAR_VIEWS: { id: CalendarView; label: string; shortcut: string; number: string }[] = [
  { id: 'day', label: 'Day', shortcut: 'D', number: '1' },
  { id: 'week', label: 'Week', shortcut: 'W', number: '2' },
  { id: 'month', label: 'Month', shortcut: 'M', number: '3' },
  { id: 'custom', label: 'Custom', shortcut: 'X', number: '4' },
  { id: 'schedule', label: 'Schedule', shortcut: 'A', number: '5' },
  { id: 'year', label: 'Year', shortcut: 'Y', number: '6' },
];

export const DEFAULT_CUSTOM_DAYS = 4;
/** Schedule view loads this many days at first; "load more" adds the same again. */
export const SCHEDULE_PAGE_DAYS = 90;
export const DEFAULT_EVENT_MINUTES = 30;

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Start of the week holding d. `weekStart` is the first day: 0 Sunday (default), 1 Monday, 6 Saturday. */
export function startOfWeek(d: Date, weekStart: number = 0): Date {
  return addDays(startOfDay(d), -((d.getDay() - weekStart + 7) % 7));
}

const WEEK_MS = 7 * 86_400_000;

/**
 * Week number of the week holding d. Week 1 is the week that contains 1 January, the rule Google Calendar uses by default.
 */
export function weekNumber(d: Date, weekStart: number = 0): number {
  const start = startOfWeek(d, weekStart);
  const jan1Week = startOfWeek(new Date(addDays(start, 6).getFullYear(), 0, 1), weekStart);
  return Math.round((start.getTime() - jan1Week.getTime()) / WEEK_MS) + 1;
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Localised narrow weekday names, starting from `weekStart` (0 Sunday by default). */
export function weekdayHeaders(weekStart: number = 0): string[] {
  // 4 Jan 2026 is a Sunday, so 4 Jan + n has getDay() === n.
  return Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 4 + ((weekStart + i) % 7)).toLocaleString(undefined, { weekday: 'narrow' }));
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

/** The dates shown by a view, and the half-open [start, end) range to query. */
export function visibleRange(
  view: CalendarView,
  anchor: Date,
  customDays: number = DEFAULT_CUSTOM_DAYS,
  scheduleDays: number = SCHEDULE_PAGE_DAYS,
  weekStart: number = 0,
): { start: Date; end: Date; days: Date[] } {
  if (view === 'day') {
    const s = startOfDay(anchor);
    return { start: s, end: addDays(s, 1), days: [s] };
  }
  if (view === 'week') {
    const s = startOfWeek(anchor, weekStart);
    const days = Array.from({ length: 7 }, (_, i) => addDays(s, i));
    return { start: s, end: addDays(s, 7), days };
  }
  if (view === 'custom' || view === 'schedule') {
    const n = view === 'custom' ? customDays : scheduleDays;
    const s = startOfDay(anchor);
    const days = Array.from({ length: n }, (_, i) => addDays(s, i));
    return { start: s, end: addDays(s, n), days };
  }
  if (view === 'year') {
    const y = anchor.getFullYear();
    const s = new Date(y, 0, 1);
    const e = new Date(y + 1, 0, 1);
    const n = Math.round((e.getTime() - s.getTime()) / 86_400_000);
    const days = Array.from({ length: n }, (_, i) => addDays(s, i));
    return { start: s, end: e, days };
  }
  // Month: six full weeks so the grid is always rectangular.
  const first = startOfMonth(anchor);
  const s = startOfWeek(first, weekStart);
  const days = Array.from({ length: 42 }, (_, i) => addDays(s, i));
  return { start: s, end: addDays(s, 42), days };
}

/** Moves the anchor one period forward or back for the view. */
export function shiftAnchor(view: CalendarView, anchor: Date, step: 1 | -1, customDays: number = DEFAULT_CUSTOM_DAYS): Date {
  if (view === 'day') return addDays(anchor, step);
  if (view === 'week') return addDays(anchor, 7 * step);
  if (view === 'custom') return addDays(anchor, customDays * step);
  if (view === 'year') return new Date(anchor.getFullYear() + step, 0, 1);
  return new Date(anchor.getFullYear(), anchor.getMonth() + step, 1);
}

/** Combines a local date (yyyy-mm-dd) and time (HH:mm) into a Date in the user's time zone. */
export function combineLocal(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const out = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  return Number.isNaN(out.getTime()) ? null : out;
}

export function toDateInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Minutes from local midnight, for placing blocks on the time grid. */
export function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

/** "Dec 2026", "Nov – Dec 2026" or "Dec 2026 – Mar 2027", depending on what the dates span. */
export function shortRangeTitle(first: Date, last: Date): string {
  const mon = (d: Date) => d.toLocaleString(undefined, { month: 'short' });
  if (isSameMonth(first, last)) return `${mon(first)} ${first.getFullYear()}`;
  if (first.getFullYear() === last.getFullYear()) return `${mon(first)} – ${mon(last)} ${first.getFullYear()}`;
  return `${mon(first)} ${first.getFullYear()} – ${mon(last)} ${last.getFullYear()}`;
}

export function formatRangeTitle(view: CalendarView, anchor: Date, customDays: number = DEFAULT_CUSTOM_DAYS, weekStart: number = 0): string {
  if (view === 'day') return anchor.toLocaleString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  if (view === 'month') return anchor.toLocaleString(undefined, { month: 'long', year: 'numeric' });
  if (view === 'year') return String(anchor.getFullYear());
  if (view === 'schedule') {
    const { days } = visibleRange('schedule', anchor);
    return shortRangeTitle(days[0], days[days.length - 1]);
  }
  const { days } = visibleRange(view === 'custom' ? 'custom' : 'week', anchor, customDays, SCHEDULE_PAGE_DAYS, weekStart);
  return shortRangeTitle(days[0], days[days.length - 1]);
}

/** Local time zone label such as "GMT+5:30", as shown at the top left of the time grid. */
export function zoneLabel(d: Date = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat(undefined, { timeZoneName: 'shortOffset' })
      .formatToParts(d)
      .find((p) => p.type === 'timeZoneName');
    if (part?.value) return part.value;
  } catch {
    /* older engines: fall through */
  }
  const offset = -d.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  const mins = abs % 60 ? `:${String(abs % 60).padStart(2, '0')}` : '';
  return `GMT${sign}${Math.floor(abs / 60)}${mins}`;
}
