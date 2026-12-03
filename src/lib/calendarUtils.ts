/** Pure date helpers for the Calendar page. Local time is used for display and input; storage is ISO UTC. */

export type CalendarView = 'day' | 'week' | 'month';

export const DEFAULT_EVENT_MINUTES = 30;

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Sunday-based week start, like Google Calendar's default. */
export function startOfWeek(d: Date): Date {
  return addDays(startOfDay(d), -d.getDay());
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** The dates shown by a view, and the half-open [start, end) range to query. */
export function visibleRange(view: CalendarView, anchor: Date): { start: Date; end: Date; days: Date[] } {
  if (view === 'day') {
    const s = startOfDay(anchor);
    return { start: s, end: addDays(s, 1), days: [s] };
  }
  if (view === 'week') {
    const s = startOfWeek(anchor);
    const days = Array.from({ length: 7 }, (_, i) => addDays(s, i));
    return { start: s, end: addDays(s, 7), days };
  }
  // Month: six full weeks so the grid is always rectangular.
  const first = startOfMonth(anchor);
  const s = startOfWeek(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(s, i));
  return { start: s, end: addDays(s, 42), days };
}

/** Moves the anchor one unit forward or back for the view. */
export function shiftAnchor(view: CalendarView, anchor: Date, step: 1 | -1): Date {
  if (view === 'day') return addDays(anchor, step);
  if (view === 'week') return addDays(anchor, 7 * step);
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

export function formatRangeTitle(view: CalendarView, anchor: Date): string {
  const month = anchor.toLocaleString(undefined, { month: 'long', year: 'numeric' });
  if (view === 'month') return month;
  if (view === 'day') return anchor.toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const { days } = visibleRange('week', anchor);
  const first = days[0];
  const last = days[6];
  const sameMonth = first.getMonth() === last.getMonth();
  const a = first.toLocaleString(undefined, { month: 'short', day: 'numeric' });
  const b = last.toLocaleString(undefined, { month: sameMonth ? undefined : 'short', day: 'numeric', year: 'numeric' });
  return `${a} – ${b}`;
}
