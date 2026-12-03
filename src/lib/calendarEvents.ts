/**
 * TaskMate Calendar events: storage shape, validation, time-zone conversion and occurrence expansion.
 * Pure functions only (no Firestore, no React). Rules follow the master prompt, section 8:
 *   1. recurrence is stored as a rule and expanded per requested range
 *   2. all-day events are plain dates with an exclusive end, never shifted by time zone
 *   3. timed recurrences keep their local clock time across daylight saving changes
 *   4. the end must not precede the start; events may span midnight and several days
 */
import {
  expandRecurrence,
  formatPlainDate,
  parsePlainDate,
  validateAllDayRange,
  validateTimedRange,
  wallClockToUtc,
  type PlainDate,
  type RecurrenceRule,
  type Weekday,
} from './calendarEngine';

export type Busy = 'busy' | 'free';
export type Visibility = 'default' | 'public' | 'private';
export type GuestResponse = 'yes' | 'no' | 'maybe' | 'waiting';

export interface Reminder {
  method: 'notification' | 'email';
  minutes: number; // minutes before the start
}

export interface Guest {
  id: string;
  name: string;
  email: string;
  optional: boolean;
  response: GuestResponse;
}

export interface GuestPermissions {
  modify: boolean; // guests can change the event (off by default)
  invite: boolean; // guests can invite others (on by default)
  seeList: boolean; // guests can see the guest list (on by default)
}

/** Stored recurrence. `until` is an inclusive plain date in the event's time zone. */
export interface StoredRecurrence {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  byDay?: Weekday[];
  count?: number;
  until?: string;
}

/** What the editor produces. Times are wall-clock values in `timeZone`/`endTimeZone`. */
export interface EventInput {
  calendarId: string;
  title: string;
  description: string;
  location: string;
  videoLink: string;
  allDay: boolean;
  timeZone: string;
  endTimeZone: string;
  startDate: string; // YYYY-MM-DD, the first day
  endDate: string; // timed: the end day. all-day: the exclusive end day (day after the last day)
  startMinutes: number; // timed only: minutes from local midnight
  endMinutes: number; // timed only
  recurrence: StoredRecurrence | null;
  color: string | null;
  busy: Busy;
  visibility: Visibility;
  reminders: Reminder[];
  guests: Guest[];
  guestPermissions: GuestPermissions;
}

/** What the signed-in user may do with an event: their own, edit or details on a shared calendar, free/busy only, or an invitation. */
export type EventAccess = 'owner' | 'edit' | 'details' | 'free_busy' | 'guest';

/** Lower-cased guest addresses. Firestore rules match guests by these, so the form must be exact. */
export function guestEmailKeys(guests: Guest[]): string[] {
  return [...new Set(guests.map((g) => g.email.trim().toLowerCase()).filter((e) => e !== ''))];
}

/** Why a guest address cannot be used, or null. The address becomes a document id, so "/" is refused. */
export function guestEmailProblem(email: string): string | null {
  const key = email.trim().toLowerCase();
  return /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(key) ? null : 'Enter a valid email address.';
}

/** The first problem with a guest list (every address must be valid), or null. */
export function guestListProblem(guests: Guest[]): string | null {
  for (const g of guests) {
    const problem = guestEmailProblem(g.email);
    if (problem) return problem;
  }
  return null;
}

/**
 * A calendar's identity in the UI. Calendar ids repeat across accounts (every account has a
 * 'primary'), so the owner's uid is part of the key. The stored calendarId stays the raw id.
 */
export const calendarKey = (ownerUid: string, calendarId: string): string => `${ownerUid}/${calendarId}`;

/** A stored event as the app reads it. */
export interface CalendarEvent extends EventInput {
  id: string;
  isRecurring: boolean;
  startMs: number;
  endMs: number;
  /** Single-occurrence changes, keyed by the occurrence's original date (YYYY-MM-DD). */
  exceptions: Record<string, EventException>;
  version: number;
  creatorId: string;
  isDeleted: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** The uid whose documents hold this event. Set for events read from a shared calendar. */
  ownerUid?: string;
  /** The signed-in user's access. Missing means the user's own event. */
  access?: EventAccess;
  /**
   * Whether `guests` holds the real list. Lists and grid items do not load it (guests is [] and this
   * is false). Only a loaded list may be written back, so a save from an unloaded copy never empties it.
   */
  guestsLoaded: boolean;
  /** For an invitation: the signed-in guest's own reply. */
  myResponse?: GuestResponse;
  /** For an invitation: who sent it. */
  ownerEmail?: string;
}

/** A one-off change to one occurrence of a repeating event (moved, edited or cancelled). */
export interface EventException {
  originalDate: string; // the occurrence's own start date in the event's time zone
  cancelled: boolean;
  startDate?: string;
  endDate?: string;
  startMinutes?: number;
  endMinutes?: number;
  title?: string;
  location?: string;
  description?: string;
  videoLink?: string;
  color?: string | null;
}

/** One instance of an event on the grid. */
export interface Occurrence {
  key: string;
  event: CalendarEvent;
  originalDate: string;
  start: Date;
  end: Date;
  allDay: boolean;
  startDate: string;
  endDate: string;
  title: string;
  moved: boolean;
  recurring: boolean;
}

export const DEFAULT_DURATION_MINUTES = 30;
export const MAX_EXPANSION_DAYS = 800;

export function defaultTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Calendar date and clock minutes of an instant, as seen in a time zone. */
export function zonedParts(ms: number, timeZone: string): { year: number; month: number; day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), minutes: get('hour') * 60 + get('minute') };
}

export function plainOf(p: { year: number; month: number; day: number }): PlainDate {
  return { year: p.year, month: p.month, day: p.day };
}

/** Instant for a wall-clock time. In a daylight-saving gap the time moves forward one hour. */
export function instantOf(date: PlainDate, minutes: number, timeZone: string): number {
  const exact = wallClockToUtc(date, minutes, timeZone);
  if (exact !== null) return exact;
  return wallClockToUtc(date, minutes + 60, timeZone) ?? Date.UTC(date.year, date.month - 1, date.day);
}

/** UTC midnight of a plain date. Used for all-day range queries, so they never shift by zone. */
export function utcMidnight(date: PlainDate): number {
  return Date.UTC(date.year, date.month - 1, date.day);
}

/** Local midnight of a plain date (the viewer's zone), for placing all-day items on the grid. */
export function localMidnight(date: PlainDate): Date {
  return new Date(date.year, date.month - 1, date.day);
}

export function toPlain(value: string): PlainDate | null {
  return parsePlainDate(value);
}

/** Validates the editor's input. Returns a user-facing message or null. */
export function validateEvent(input: EventInput): string | null {
  const start = parsePlainDate(input.startDate);
  const end = parsePlainDate(input.endDate);
  if (!start || !end) return 'Pick a valid date.';
  if (input.allDay) {
    return validateAllDayRange(start, end) ? 'The end date must be after the start date.' : null;
  }
  if (input.startMinutes < 0 || input.startMinutes > 1439 || input.endMinutes < 0 || input.endMinutes > 1439) {
    return 'Pick a valid time.';
  }
  const startMs = wallClockToUtc(start, input.startMinutes, input.timeZone);
  const endMs = wallClockToUtc(end, input.endMinutes, input.endTimeZone || input.timeZone);
  if (startMs === null) return 'That start time does not exist on this date because of a daylight saving change.';
  if (endMs === null) return 'That end time does not exist on this date because of a daylight saving change.';
  return validateTimedRange(startMs, endMs);
}

/** Computes the query fields (startMs, endMs, isRecurring) from editor input. */
export function storageFields(input: EventInput): { startMs: number; endMs: number; isRecurring: boolean } {
  const start = parsePlainDate(input.startDate)!;
  const end = parsePlainDate(input.endDate)!;
  if (input.allDay) {
    return { startMs: utcMidnight(start), endMs: utcMidnight(end), isRecurring: input.recurrence !== null };
  }
  return {
    startMs: instantOf(start, input.startMinutes, input.timeZone),
    endMs: instantOf(end, input.endMinutes, input.endTimeZone || input.timeZone),
    isRecurring: input.recurrence !== null,
  };
}

/** Builds the Firestore document body. The caller adds ids, versions and timestamps. */
export function eventToDoc(input: EventInput): Record<string, unknown> {
  const { startMs, endMs, isRecurring } = storageFields(input);
  return {
    calendarId: input.calendarId,
    title: input.title,
    description: input.description,
    location: input.location,
    videoLink: input.videoLink,
    allDay: input.allDay,
    timeZone: input.timeZone,
    endTimeZone: input.endTimeZone || input.timeZone,
    startDate: input.startDate,
    endDate: input.endDate,
    startMinutes: input.allDay ? 0 : input.startMinutes,
    endMinutes: input.allDay ? 0 : input.endMinutes,
    recurrence: input.recurrence,
    isRecurring,
    startMs,
    endMs,
    color: input.color,
    busy: input.busy,
    visibility: input.visibility,
    reminders: input.reminders,
    guestPermissions: input.guestPermissions,
  };
}

const str =(v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const bool = (v: unknown, fallback = false) => (typeof v === 'boolean' ? v : fallback);

/** Reads a stored document back into the app's shape, tolerating missing optional fields. */
export function eventFromDoc(id: string, d: Record<string, unknown>): CalendarEvent {
  const rec = (d.recurrence ?? null) as StoredRecurrence | null;
  const reminders = Array.isArray(d.reminders) ? (d.reminders as Reminder[]) : [];
  const gp = (d.guestPermissions ?? {}) as Partial<GuestPermissions>;
  return {
    id,
    calendarId: str(d.calendarId, 'primary'),
    title: str(d.title),
    description: str(d.description),
    location: str(d.location),
    videoLink: str(d.videoLink),
    allDay: bool(d.allDay),
    timeZone: str(d.timeZone, 'UTC'),
    endTimeZone: str(d.endTimeZone, str(d.timeZone, 'UTC')),
    startDate: str(d.startDate),
    endDate: str(d.endDate),
    startMinutes: num(d.startMinutes),
    endMinutes: num(d.endMinutes),
    recurrence: rec,
    isRecurring: bool(d.isRecurring, rec !== null),
    color: (d.color as string | null) ?? null,
    busy: d.busy === 'free' ? 'free' : 'busy',
    visibility: d.visibility === 'public' || d.visibility === 'private' ? d.visibility : 'default',
    reminders,
    // The guest list lives in its own rows (see guestFromRow), so it is never read from the event.
    guests: [],
    guestsLoaded: false,
    guestPermissions: { modify: gp.modify === true, invite: gp.invite !== false, seeList: gp.seeList !== false },
    startMs: num(d.startMs),
    endMs: num(d.endMs),
    exceptions: parseExceptions(d.exceptions),
    version: num(d.version, 1),
    creatorId: str(d.creatorId),
    isDeleted: bool(d.isDeleted),
    deletedAt: (d.deletedAt as string | null) ?? null,
    createdAt: str(d.createdAt),
    updatedAt: str(d.updatedAt),
  };
}

export function exceptionFromDoc(originalDate: string, d: Record<string, unknown>): EventException {
  return {
    originalDate,
    cancelled: bool(d.cancelled),
    startDate: typeof d.startDate === 'string' ? d.startDate : undefined,
    endDate: typeof d.endDate === 'string' ? d.endDate : undefined,
    startMinutes: typeof d.startMinutes === 'number' ? d.startMinutes : undefined,
    endMinutes: typeof d.endMinutes === 'number' ? d.endMinutes : undefined,
    title: typeof d.title === 'string' ? d.title : undefined,
    location: typeof d.location === 'string' ? d.location : undefined,
    description: typeof d.description === 'string' ? d.description : undefined,
    videoLink: typeof d.videoLink === 'string' ? d.videoLink : undefined,
    color: typeof d.color === 'string' ? d.color : d.color === null ? null : undefined,
  };
}

const REPLIES: GuestResponse[] = ['yes', 'no', 'maybe', 'waiting'];

/** A guest row (users/{owner}/calendar_events/{id}/guests/{emailKey}) as the app reads it. */
export function guestFromRow(key: string, d: Record<string, unknown>): Guest {
  const response = (REPLIES as string[]).includes(d.response as string) ? (d.response as GuestResponse) : 'waiting';
  return { id: str(d.id, key), name: str(d.name), email: str(d.email, key), optional: bool(d.optional), response };
}

/**
 * The fields the owner writes for one guest row. A new row starts as waiting. An existing row is
 * written without `response`, so a reply the guest already sent is kept.
 */
export function guestRowData(g: Guest, now: string, isNew: boolean): Record<string, unknown> {
  const base = { email: g.email.trim(), name: g.name, optional: g.optional, updatedAt: now };
  return isNew ? { ...base, id: g.id || g.email.trim().toLowerCase(), response: 'waiting', addedAt: now } : base;
}

/**
 * What saving a guest list must change, given the list the editor loaded (`prior`) and the list it
 * now holds (`next`). Only new guests, removed guests and changed name/address/optional flags are
 * written. Replies are never part of it.
 */
export function planGuestChanges(
  next: Guest[],
  prior: Guest[],
): { upserts: Array<{ key: string; guest: Guest; isNew: boolean }>; removals: string[] } {
  const before = new Map(prior.map((g) => [g.email.trim().toLowerCase(), g] as const));
  const after = new Map<string, Guest>();
  for (const g of next) {
    const key = g.email.trim().toLowerCase();
    if (key && !after.has(key)) after.set(key, g);
  }
  const upserts: Array<{ key: string; guest: Guest; isNew: boolean }> = [];
  for (const [key, guest] of after) {
    const old = before.get(key);
    if (!old) upserts.push({ key, guest, isNew: true });
    else if (old.name !== guest.name || old.optional !== guest.optional || old.email.trim() !== guest.email.trim()) upserts.push({ key, guest, isNew: false });
  }
  const removals = [...before.keys()].filter((key) => !after.has(key));
  return { upserts, removals };
}

function parseExceptions(raw: unknown): Record<string, EventException> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, EventException> = {};
  for (const [date, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value && typeof value === 'object') out[date] = exceptionFromDoc(date, value as Record<string, unknown>);
  }
  return out;
}

/** The editable fields of a stored event (what the editor shows and saves). */
export function eventToInput(ev: CalendarEvent): EventInput {
  return {
    calendarId: ev.calendarId,
    title: ev.title,
    description: ev.description,
    location: ev.location,
    videoLink: ev.videoLink,
    allDay: ev.allDay,
    timeZone: ev.timeZone,
    endTimeZone: ev.endTimeZone,
    startDate: ev.startDate,
    endDate: ev.endDate,
    startMinutes: ev.startMinutes,
    endMinutes: ev.endMinutes,
    recurrence: ev.recurrence,
    color: ev.color,
    busy: ev.busy,
    visibility: ev.visibility,
    reminders: ev.reminders,
    guests: ev.guests,
    guestPermissions: ev.guestPermissions,
  };
}

/**
 * The free/busy projection of an event: times and repeat rules only. It holds no title, place,
 * description, guests or links, so people who may see free/busy time never receive those (rule 10).
 */
export function busyDocFromEvent(ev: CalendarEvent): Record<string, unknown> {
  const exceptions: Record<string, Record<string, unknown>> = {};
  for (const [date, ex] of Object.entries(ev.exceptions)) {
    const entry: Record<string, unknown> = { cancelled: ex.cancelled };
    if (ex.startDate !== undefined) entry.startDate = ex.startDate;
    if (ex.endDate !== undefined) entry.endDate = ex.endDate;
    if (ex.startMinutes !== undefined) entry.startMinutes = ex.startMinutes;
    if (ex.endMinutes !== undefined) entry.endMinutes = ex.endMinutes;
    exceptions[date] = entry;
  }
  return {
    calendarId: ev.calendarId,
    allDay: ev.allDay,
    timeZone: ev.timeZone,
    endTimeZone: ev.endTimeZone || ev.timeZone,
    startDate: ev.startDate,
    endDate: ev.endDate,
    startMinutes: ev.allDay ? 0 : ev.startMinutes,
    endMinutes: ev.allDay ? 0 : ev.endMinutes,
    recurrence: ev.recurrence,
    isRecurring: ev.isRecurring,
    startMs: ev.startMs,
    endMs: ev.endMs,
    busy: ev.busy,
    exceptions,
    isDeleted: ev.isDeleted,
  };
}

/** Reads a free/busy projection back as an event that shows only "Busy". */
export function eventFromBusyDoc(id: string, d: Record<string, unknown>): CalendarEvent {
  const base = eventFromDoc(id, { ...d, title: 'Busy', description: '', location: '', videoLink: '', guests: [], reminders: [], color: null, visibility: 'default' });
  return { ...base, access: 'free_busy', exceptions: parseExceptions(d.exceptions), title: 'Busy' };
}

/** Converts the stored recurrence to the engine's rule (plain dates). */
function ruleOf(rec: StoredRecurrence): RecurrenceRule {
  return {
    freq: rec.freq,
    interval: Math.max(1, rec.interval || 1),
    byDay: rec.byDay,
    count: rec.count,
    until: rec.until ? parsePlainDate(rec.until) ?? undefined : undefined,
  };
}

/**
 * Expands one event into the occurrences that touch [from, to).
 * Exceptions cancel or move single occurrences; the rest of the series is unchanged (rule 1).
 */
export function expandEvent(ev: CalendarEvent, from: Date, to: Date, exceptions: Map<string, EventException> = new Map()): Occurrence[] {
  if (ev.isDeleted) return [];
  const out: Occurrence[] = [];
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const seriesStart = parsePlainDate(ev.startDate);
  if (!seriesStart) return [];
  const durationMs = ev.endMs - ev.startMs;

  const build = (date: PlainDate, originalDate: string, ex: EventException | undefined): Occurrence | null => {
    if (ex?.cancelled) return null;
    const startDate = ex?.startDate ?? formatPlainDate(date);
    const endDate = ex?.endDate ?? addPlainDays(startDate, dayCount(ev.startDate, ev.endDate));
    const title = ex?.title ?? ev.title;
    if (ev.allDay) {
      const s = parsePlainDate(startDate);
      const e = parsePlainDate(endDate);
      if (!s || !e) return null;
      const start = localMidnight(s);
      const end = localMidnight(e);
      if (end.getTime() <= fromMs || start.getTime() >= toMs) return null;
      return { key: `${ev.id}:${originalDate}`, event: ev, originalDate, start, end, allDay: true, startDate, endDate, title, moved: ex !== undefined && !ex.cancelled, recurring: ev.isRecurring };
    }
    const s = parsePlainDate(startDate);
    if (!s) return null;
    const startMs = instantOf(s, ex?.startMinutes ?? ev.startMinutes, ev.timeZone);
    let endMs = startMs + durationMs;
    if (ex && (ex.endDate !== undefined || ex.endMinutes !== undefined)) {
      // A resized occurrence keeps its own end instead of the series length.
      const e = parsePlainDate(endDate);
      if (e) endMs = instantOf(e, ex.endMinutes ?? ev.endMinutes, ev.endTimeZone || ev.timeZone);
      if (endMs <= startMs) endMs = startMs + durationMs;
    }
    if (endMs <= fromMs || startMs >= toMs) return null;
    return {
      key: `${ev.id}:${originalDate}`,
      event: ev,
      originalDate,
      start: new Date(startMs),
      end: new Date(endMs),
      allDay: false,
      startDate,
      endDate,
      title,
      moved: ex !== undefined,
      recurring: ev.isRecurring,
    };
  };

  if (!ev.isRecurring || !ev.recurrence) {
    const occ = build(seriesStart, ev.startDate, exceptions.get(ev.startDate));
    if (occ) out.push(occ);
    return out;
  }

  // Expand the rule over a window that includes a day of margin either side (time zones shift the edges).
  const fromPlain = plainOfDate(new Date(fromMs - 86_400_000));
  const toPlain = plainOfDate(new Date(toMs + 86_400_000));
  const seen = new Set<string>();
  for (const date of expandRecurrence(seriesStart, ruleOf(ev.recurrence), fromPlain, toPlain)) {
    const originalDate = formatPlainDate(date);
    seen.add(originalDate);
    const occ = build(date, originalDate, exceptions.get(originalDate));
    if (occ) out.push(occ);
  }
  // Occurrences moved onto this range from a date outside the rule's own window.
  for (const [originalDate, ex] of exceptions) {
    if (seen.has(originalDate) || ex.cancelled || !ex.startDate) continue;
    const moved = parsePlainDate(ex.startDate);
    if (!moved) continue;
    const occ = build(moved, originalDate, ex);
    if (occ) out.push(occ);
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

function plainOfDate(d: Date): PlainDate {
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
}

function dayCount(a: string, b: string): number {
  const pa = parsePlainDate(a);
  const pb = parsePlainDate(b);
  if (!pa || !pb) return 0;
  return Math.round((utcMidnight(pb) - utcMidnight(pa)) / 86_400_000);
}

function addPlainDays(value: string, n: number): string {
  const p = parsePlainDate(value);
  if (!p) return value;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + n));
  return formatPlainDate({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
}

/** Exceptions keyed by original date, for expandEvent. */
export function exceptionMap(list: EventException[]): Map<string, EventException> {
  return new Map(list.map((e) => [e.originalDate, e]));
}
