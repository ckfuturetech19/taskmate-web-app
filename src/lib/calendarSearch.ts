import { calendarKey, type CalendarEvent } from './calendarEvents';

/** Which events a search looks at: calendars that are shown, all of them, only the user's, only others', or one calendar. */
export type SearchScope = 'active' | 'all' | 'mine' | 'others' | 'one';

export interface SearchFilters {
  scope: SearchScope;
  /** With "One calendar": the calendar key to search (owner uid and calendar id, as calendarKey makes it). */
  calendar?: string;
  /** Words in the title or details. */
  what: string;
  /** A guest's name or email. */
  who: string;
  /** Words in the location. */
  where: string;
  /** Events that contain these words in title, details or location are left out. */
  without: string;
  /** YYYY-MM-DD, inclusive. Empty means no limit. */
  from: string;
  /** YYYY-MM-DD, inclusive. Empty means no limit. */
  to: string;
}

export const EMPTY_FILTERS: SearchFilters = { scope: 'all', what: '', who: '', where: '', without: '', from: '', to: '' };

export interface SearchContext {
  uid: string;
  /** Whether a calendar is shown (checked) in the side list. */
  isOn: (ownerUid: string, calendarId: string) => boolean;
}

const norm = (s: string) => s.trim().toLowerCase();

/** True when the event passes every filter that is set. */
export function matchesSearch(ev: CalendarEvent, f: SearchFilters, ctx: SearchContext): boolean {
  const owner = ev.ownerUid ?? ctx.uid;
  const mine = owner === ctx.uid;
  if (f.scope === 'mine' && !mine) return false;
  if (f.scope === 'others' && mine) return false;
  if (f.scope === 'active' && !ctx.isOn(owner, ev.calendarId)) return false;
  if (f.scope === 'one' && calendarKey(owner, ev.calendarId) !== (f.calendar ?? '')) return false;

  const title = norm(ev.title);
  const details = norm(ev.description);
  const place = norm(ev.location);

  const what = norm(f.what);
  if (what && !title.includes(what) && !details.includes(what)) return false;

  const where = norm(f.where);
  if (where && !place.includes(where)) return false;

  const who = norm(f.who);
  if (who && !ev.guests.some((g) => norm(g.email).includes(who) || norm(g.name ?? '').includes(who))) return false;

  const without = norm(f.without);
  if (without && (title.includes(without) || details.includes(without) || place.includes(without))) return false;

  const from = f.from.trim();
  const to = f.to.trim();
  if (from && ev.startDate < from) return false;
  if (to && ev.startDate > to) return false;
  return true;
}

/** Events in date order (earliest first), ties broken by start time and title. */
export function sortResults(events: CalendarEvent[]): CalendarEvent[] {
  return [...events].sort((a, b) => a.startMs - b.startMs || a.title.localeCompare(b.title));
}

export interface ResultDay {
  /** YYYY-MM-DD of the first day of the event. */
  day: string;
  events: CalendarEvent[];
}

/** Groups sorted results by the day they start on. */
export function groupByDay(events: CalendarEvent[]): ResultDay[] {
  const out: ResultDay[] = [];
  for (const ev of events) {
    const last = out[out.length - 1];
    if (last && last.day === ev.startDate) last.events.push(ev);
    else out.push({ day: ev.startDate, events: [ev] });
  }
  return out;
}
