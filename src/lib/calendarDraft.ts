/**
 * The editor's working copy of an event. The quick-create popup, the full editor and the grid preview
 * all edit one EventDraft; it converts to the stored EventInput on save.
 * Dates and times in a draft are wall-clock values in `timeZone` (and `endTimeZone` when zones differ).
 */
import type { CalendarEvent, EventInput, Guest, GuestPermissions, Reminder, StoredRecurrence, Busy, Visibility, Occurrence } from './calendarEvents';
import { defaultTimeZone, instantOf, plainOf, zonedParts } from './calendarEvents';
import { DEFAULT_EVENT_MINUTES } from './calendarUtils';
import { formatPlainDate, parsePlainDate } from './calendarEngine';

export type DraftKind = 'event' | 'task';

export interface EventDraft {
  /** Stored event id when editing; null for a new event. */
  id: string | null;
  /** Version read when the event was loaded; used to refuse stale saves. */
  version: number | null;
  kind: DraftKind;
  title: string;
  allDay: boolean;
  /** First day (all-day) or the day the event starts (timed). */
  startDate: string;
  /** Timed: the day the event ends. All-day: the LAST day shown to the user (inclusive). */
  endDate: string;
  startMinutes: number;
  endMinutes: number;
  timeZone: string;
  endTimeZone: string;
  recurrence: StoredRecurrence | null;
  calendarId: string;
  color: string | null;
  busy: Busy;
  visibility: Visibility;
  reminders: Reminder[];
  location: string;
  videoLink: string;
  description: string;
  guests: Guest[];
  guestPermissions: GuestPermissions;
  /** Tasks: the TaskMate task id when editing a task. */
  taskId: string | null;
  /** Tasks: the list the task goes to; null is the default list. */
  listId: string | null;
  completed: boolean;
}

export const DEFAULT_PERMISSIONS: GuestPermissions = { modify: false, invite: true, seeList: true };

export const DEFAULT_REMINDER: Reminder = { method: 'notification', minutes: 30 };

/** What a new event starts with, from the saved calendar settings. */
export interface EventDefaults {
  durationMinutes: number;
  /** Minutes before the start for the timed reminder. null: no reminder. */
  reminderMinutes: number | null;
  guestPermissions: GuestPermissions;
}

export const DEFAULT_EVENT_DEFAULTS: EventDefaults = { durationMinutes: 60, reminderMinutes: 30, guestPermissions: DEFAULT_PERMISSIONS };

function dateKey(d: Date): string {
  return formatPlainDate(plainOf({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }));
}

function minutesOf(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

/** Next whole hour when the anchor is today; 9:00 on any other day. Used by every Create entry. */
export function defaultStart(anchor: Date, now: Date = new Date()): Date {
  const sameDay = anchor.toDateString() === now.toDateString();
  const base = sameDay ? new Date(now) : new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 9, 0);
  base.setMinutes(0, 0, 0);
  return sameDay ? new Date(base.getTime() + 3600_000) : base;
}

/** A new draft from a clicked slot (timed) or a clicked day (all-day). */
export function newDraft(
  start: Date,
  opts: { allDay?: boolean; durationMinutes?: number; calendarId?: string; kind?: DraftKind; title?: string; defaults?: EventDefaults } = {},
): EventDraft {
  const tz = defaultTimeZone();
  const allDay = opts.allDay === true;
  const isTask = opts.kind === 'task';
  const defaults = opts.defaults ?? DEFAULT_EVENT_DEFAULTS;
  const minutes = opts.durationMinutes ?? (isTask ? 30 : defaults.durationMinutes);
  const startMinutes = allDay ? 0 : minutesOf(start);
  const endAbs = new Date(start.getTime() + minutes * 60_000);
  const endMinutes = allDay ? 0 : Math.min(24 * 60 - 1, minutesOf(endAbs));
  const endDay = allDay ? start : endAbs;
  return {
    id: null,
    version: null,
    kind: opts.kind ?? 'event',
    title: opts.title ?? '',
    allDay,
    startDate: dateKey(start),
    endDate: dateKey(allDay ? start : endDay),
    startMinutes,
    endMinutes,
    timeZone: tz,
    endTimeZone: tz,
    recurrence: null,
    calendarId: opts.calendarId ?? 'primary',
    color: null,
    busy: isTask ? 'free' : 'busy',
    visibility: 'default',
    reminders: isTask || allDay ? [{ ...DEFAULT_REMINDER, minutes: allDay ? 0 : 30 }] : defaults.reminderMinutes === null ? [] : [{ ...DEFAULT_REMINDER, minutes: defaults.reminderMinutes }],
    location: '',
    videoLink: '',
    description: '',
    guests: [],
    guestPermissions: isTask ? DEFAULT_PERMISSIONS : { ...defaults.guestPermissions },
    taskId: null,
    listId: null,
    completed: false,
  };
}

/** A draft that edits a stored event. An occurrence (one day of a repeating event) edits its own dates and overrides. */
export function draftFromEvent(ev: CalendarEvent, occ?: Occurrence): EventDraft {
  const ex = occ ? ev.exceptions[occ.originalDate] : undefined;
  let startDate = occ?.startDate ?? ev.startDate;
  let endDate = occ?.endDate ?? ev.endDate;
  let startMinutes = ev.startMinutes;
  let endMinutes = ev.endMinutes;
  if (occ && !ev.allDay) {
    // Read the occurrence's real instants back in the event's own zones.
    const s = zonedParts(occ.start.getTime(), ev.timeZone);
    const e = zonedParts(occ.end.getTime(), ev.endTimeZone || ev.timeZone);
    startDate = formatPlainDate(plainOf(s));
    startMinutes = s.minutes;
    endDate = formatPlainDate(plainOf(e));
    endMinutes = e.minutes;
  }
  return {
    id: ev.id,
    version: ev.version,
    kind: 'event',
    title: ex?.title ?? ev.title,
    allDay: ev.allDay,
    startDate,
    endDate: ev.allDay ? inclusiveEnd(endDate) : endDate,
    startMinutes,
    endMinutes,
    timeZone: ev.timeZone,
    endTimeZone: ev.endTimeZone,
    recurrence: ev.recurrence,
    calendarId: ev.calendarId,
    color: ex?.color !== undefined ? ex.color : ev.color,
    busy: ev.busy,
    visibility: ev.visibility,
    reminders: ev.reminders,
    location: ex?.location ?? ev.location,
    videoLink: ex?.videoLink ?? ev.videoLink,
    description: ex?.description ?? ev.description,
    // The guest rows carry each guest's latest reply.
    guests: ev.guests,
    guestPermissions: ev.guestPermissions,
    taskId: null,
    listId: null,
    completed: false,
  };
}

/** Stored all-day end is exclusive; the editor shows the last day. */
export function inclusiveEnd(exclusive: string): string {
  const p = parsePlainDate(exclusive);
  if (!p) return exclusive;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day - 1));
  return formatPlainDate({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
}

function exclusiveEnd(inclusive: string): string {
  const p = parsePlainDate(inclusive);
  if (!p) return inclusive;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  return formatPlainDate({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
}

/** The stored form of a draft. */
export function draftToInput(d: EventDraft): EventInput {
  return {
    calendarId: d.calendarId,
    title: d.title.trim(),
    description: d.description,
    location: d.location,
    videoLink: d.videoLink,
    allDay: d.allDay,
    timeZone: d.timeZone,
    endTimeZone: d.endTimeZone || d.timeZone,
    startDate: d.startDate,
    endDate: d.allDay ? exclusiveEnd(d.endDate) : d.endDate,
    startMinutes: d.startMinutes,
    endMinutes: d.endMinutes,
    recurrence: d.recurrence,
    color: d.color,
    busy: d.busy,
    visibility: d.visibility,
    reminders: d.reminders,
    guests: d.guests,
    guestPermissions: d.guestPermissions,
  };
}

/** Start and end as instants, for the grid preview. Timed drafts use their own zones. */
export function draftSpan(d: EventDraft): { start: Date; end: Date } {
  if (d.allDay) {
    const s = parsePlainDate(d.startDate);
    const e = parsePlainDate(d.endDate);
    const start = s ? new Date(s.year, s.month - 1, s.day) : new Date();
    const end = e ? new Date(e.year, e.month - 1, e.day + 1) : new Date(start.getTime() + 86_400_000);
    return { start, end };
  }
  const s = parsePlainDate(d.startDate) ?? { year: 1970, month: 1, day: 1 };
  const e = parsePlainDate(d.endDate) ?? s;
  const start = new Date(instantOf(s, d.startMinutes, d.timeZone));
  const end = new Date(instantOf(e, d.endMinutes, d.endTimeZone || d.timeZone));
  return { start, end: end.getTime() > start.getTime() ? end : new Date(start.getTime() + DEFAULT_EVENT_MINUTES * 60_000) };
}

/** Moves a draft to new instants, keeping its zones. Used by drag, resize and the time pickers. */
export function moveDraft(d: EventDraft, start: Date, end: Date): EventDraft {
  if (d.allDay) {
    const last = new Date(end.getTime() - 1);
    return { ...d, startDate: dateKey(start), endDate: dateKey(last) };
  }
  const s = zonedParts(start.getTime(), d.timeZone);
  const e = zonedParts(end.getTime(), d.endTimeZone || d.timeZone);
  return {
    ...d,
    startDate: formatPlainDate(plainOf(s)),
    startMinutes: s.minutes,
    endDate: formatPlainDate(plainOf(e)),
    endMinutes: e.minutes,
  };
}

/** Whether a draft has anything the user typed, for the discard prompt. */
export function isDirty(d: EventDraft, original: EventDraft | null): boolean {
  if (!original) return d.title.trim() !== '' || d.description.trim() !== '' || d.location.trim() !== '' || d.videoLink.trim() !== '' || d.guests.length > 0;
  return JSON.stringify(d) !== JSON.stringify(original);
}

/** Localised short label for a time, e.g. "9:00 AM". Minutes are wall-clock minutes. */
export function minutesLabel(minutes: number): string {
  const d = new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Length text for the end-time list: "(30 mins)", "(1 hr)", "(1.5 hrs)". */
export function lengthLabel(minutes: number): string {
  if (minutes < 60) return `(${minutes} mins)`;
  if (minutes === 60) return '(1 hr)';
  if (minutes % 60 === 0) return `(${minutes / 60} hrs)`;
  if (minutes % 30 === 0) return `(${(minutes / 60).toFixed(1)} hrs)`;
  return `(${minutes} mins)`;
}
