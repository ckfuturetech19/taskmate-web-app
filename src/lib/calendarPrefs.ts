import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_CUSTOM_DAYS, type CalendarView } from './calendarUtils';

/** Which screen is shown: the calendar, or Tasks mode. */
export type CalendarSurface = 'calendar' | 'tasks';
/** Clock format: follow the device, or force 12-hour or 24-hour. */
export type TimeFormat = 'auto' | '12' | '24';
/** Grid density: how tall one hour is. */
export type Density = 'responsive' | 'comfortable' | 'compact';
/** Text colour on event chips: white or black. */
export type ColourSet = 'white' | 'black';
/** The guest permissions a new event starts with. Same keys as an event's guest permissions. */
export interface GuestPermissionDefaults {
  modify: boolean;
  invite: boolean;
  seeList: boolean;
}

/** Event lengths offered for a new timed event, in minutes. */
export const DEFAULT_LENGTHS: readonly number[] = [15, 30, 45, 60, 90, 120];
/** Reminder offsets offered for a new timed event, in minutes before the start. null means no reminder. */
export const REMINDER_OFFSETS: ReadonlyArray<number | null> = [null, 0, 5, 10, 15, 30, 60, 120, 1440];
/** Most extra zones the world clock shows, besides the primary zone. */
export const MAX_WORLD_CLOCK_ZONES = 5;
const DEFAULT_GUEST_PERMISSIONS: GuestPermissionDefaults = { modify: false, invite: true, seeList: true };

/** Calendar view and display settings. Kept per browser for now (localStorage). */
export interface CalendarPrefs {
  surface: CalendarSurface;
  view: CalendarView;
  showWeekends: boolean;
  showDeclined: boolean;
  showCompleted: boolean;
  customDays: number;
  sidebarOpen: boolean;
  railOpen: boolean;
  tasksVisible: boolean;
  googleVisible: boolean;
  /** Per calendarKey: whether its events show on the grid (unchecked calendars stay in the list). Missing means shown. */
  calendarVisible: Record<string, boolean>;
  /** Per calendarKey: this viewer's own colour for a calendar they do not own. Missing means the calendar's colour. */
  calendarColors: Record<string, string>;
  /** Whether the single-key shortcuts (D, W, T, C, ...) are on. */
  shortcutsOn: boolean;
  /** First day of the week: 0 Sunday, 1 Monday, 6 Saturday. */
  weekStart: number;
  timeFormat: TimeFormat;
  /** Shows the week number beside each week in Month view and the mini month. */
  weekNumbers: boolean;
  /** Draws events that have already ended faded. */
  dimPast: boolean;
  /** Draws events shorter than 30 minutes as 30 minutes tall. Stored times do not change. */
  shortEventsAs30: boolean;
  density: Density;
  colourSet: ColourSet;
  /** Length of a new timed event, in minutes. */
  defaultDurationMinutes: number;
  /** Reminder for a new timed event, in minutes before the start. null: none. */
  defaultReminderMinutes: number | null;
  /** Guest permissions a new event starts with. */
  defaultGuestPermissions: GuestPermissionDefaults;
  /** The primary time zone (an IANA name). null: the device's zone. */
  primaryTimeZone: string | null;
  /** Extra zones in the world clock, after the primary zone. */
  worldClockZones: string[];
  /** Shows the world clock in the calendar's side panel. */
  showWorldClock: boolean;
}

const STORAGE_KEY = 'taskmate.calendar.prefs.v1';
const VIEWS: CalendarView[] = ['day', 'week', 'month', 'custom', 'schedule', 'year'];
const WEEK_STARTS = [0, 1, 6];
const TIME_FORMATS: TimeFormat[] = ['auto', '12', '24'];
const DENSITIES: Density[] = ['responsive', 'comfortable', 'compact'];

export const DEFAULT_PREFS: CalendarPrefs = {
  surface: 'calendar',
  view: 'week',
  showWeekends: true,
  showDeclined: false,
  showCompleted: true,
  customDays: DEFAULT_CUSTOM_DAYS,
  sidebarOpen: true,
  railOpen: true,
  tasksVisible: true,
  googleVisible: true,
  calendarVisible: {},
  calendarColors: {},
  shortcutsOn: true,
  weekStart: 0,
  timeFormat: 'auto',
  weekNumbers: false,
  dimPast: false,
  shortEventsAs30: false,
  density: 'responsive',
  colourSet: 'white',
  defaultDurationMinutes: 60,
  defaultReminderMinutes: 30,
  defaultGuestPermissions: { ...DEFAULT_GUEST_PERMISSIONS },
  primaryTimeZone: null,
  worldClockZones: [],
  showWorldClock: false,
};

/** Keeps only string values, so a damaged or hand-edited entry cannot break the grid. */
function stringMap(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object') return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'));
}

function boolMap(v: unknown): Record<string, boolean> {
  if (!v || typeof v !== 'object') return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'));
}

/** True for an IANA zone name this browser knows. */
export function isKnownZone(name: unknown): name is string {
  if (typeof name !== 'string' || name === '') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

function zoneList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter(isKnownZone))].slice(0, MAX_WORLD_CLOCK_ZONES);
}

function reminderOffset(v: unknown): number | null {
  if (v === null) return null;
  return typeof v === 'number' && REMINDER_OFFSETS.includes(v) ? v : DEFAULT_PREFS.defaultReminderMinutes;
}

export function readPrefs(): CalendarPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    // First visit: open the left panel only where there is room for the grid next to it.
    if (!raw) return { ...DEFAULT_PREFS, sidebarOpen: window.innerWidth >= 1200 };
    const parsed = JSON.parse(raw) as Partial<CalendarPrefs>;
    const guests = (parsed.defaultGuestPermissions ?? {}) as Partial<GuestPermissionDefaults>;
    return {
      surface: parsed.surface === 'tasks' ? 'tasks' : DEFAULT_PREFS.surface,
      view: VIEWS.includes(parsed.view as CalendarView) ? (parsed.view as CalendarView) : DEFAULT_PREFS.view,
      showWeekends: parsed.showWeekends ?? DEFAULT_PREFS.showWeekends,
      showDeclined: parsed.showDeclined ?? DEFAULT_PREFS.showDeclined,
      showCompleted: parsed.showCompleted ?? DEFAULT_PREFS.showCompleted,
      customDays: clampCustom(parsed.customDays),
      sidebarOpen: parsed.sidebarOpen ?? DEFAULT_PREFS.sidebarOpen,
      railOpen: parsed.railOpen ?? DEFAULT_PREFS.railOpen,
      tasksVisible: parsed.tasksVisible ?? DEFAULT_PREFS.tasksVisible,
      googleVisible: parsed.googleVisible ?? DEFAULT_PREFS.googleVisible,
      calendarVisible: boolMap(parsed.calendarVisible),
      calendarColors: stringMap(parsed.calendarColors),
      shortcutsOn: parsed.shortcutsOn !== false,
      weekStart: WEEK_STARTS.includes(parsed.weekStart as number) ? (parsed.weekStart as number) : DEFAULT_PREFS.weekStart,
      timeFormat: TIME_FORMATS.includes(parsed.timeFormat as TimeFormat) ? (parsed.timeFormat as TimeFormat) : DEFAULT_PREFS.timeFormat,
      weekNumbers: parsed.weekNumbers === true,
      dimPast: parsed.dimPast === true,
      shortEventsAs30: parsed.shortEventsAs30 === true,
      density: DENSITIES.includes(parsed.density as Density) ? (parsed.density as Density) : DEFAULT_PREFS.density,
      colourSet: parsed.colourSet === 'black' ? 'black' : DEFAULT_PREFS.colourSet,
      defaultDurationMinutes: DEFAULT_LENGTHS.includes(parsed.defaultDurationMinutes as number) ? (parsed.defaultDurationMinutes as number) : DEFAULT_PREFS.defaultDurationMinutes,
      defaultReminderMinutes: reminderOffset(parsed.defaultReminderMinutes),
      defaultGuestPermissions: { modify: guests.modify === true, invite: guests.invite !== false, seeList: guests.seeList !== false },
      primaryTimeZone: isKnownZone(parsed.primaryTimeZone) ? parsed.primaryTimeZone : null,
      worldClockZones: zoneList(parsed.worldClockZones),
      showWorldClock: parsed.showWorldClock === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function clampCustom(n: unknown): number {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : DEFAULT_CUSTOM_DAYS;
  return Math.min(7, Math.max(2, v));
}

/** Settings state that survives reloads. */
export function useCalendarPrefs(): [CalendarPrefs, (patch: Partial<CalendarPrefs>) => void] {
  const [prefs, setPrefs] = useState<CalendarPrefs>(readPrefs);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* storage full or blocked: the setting still applies for this visit */
    }
  }, [prefs]);

  const update = useCallback((patch: Partial<CalendarPrefs>) => setPrefs((p) => ({ ...p, ...patch })), []);
  return [prefs, update];
}

/** Hour height on the time grid, in pixels, for each density. */
export const HOUR_PX_BY_DENSITY: Record<Density, number> = { compact: 28, responsive: 40, comfortable: 52 };

/** The display settings the views read. Built from the saved preferences by `displayFromPrefs`. */
export interface CalendarDisplay {
  weekStart: number;
  /** undefined: follow the device clock. */
  hour12: boolean | undefined;
  weekNumbers: boolean;
  dimPast: boolean;
  shortEventsAs30: boolean;
  hourPx: number;
  colourSet: ColourSet;
}

export function displayFromPrefs(p: CalendarPrefs): CalendarDisplay {
  return {
    weekStart: p.weekStart,
    hour12: p.timeFormat === 'auto' ? undefined : p.timeFormat === '12',
    weekNumbers: p.weekNumbers,
    dimPast: p.dimPast,
    shortEventsAs30: p.shortEventsAs30,
    hourPx: HOUR_PX_BY_DENSITY[p.density],
    colourSet: p.colourSet,
  };
}

export const DEFAULT_DISPLAY: CalendarDisplay = displayFromPrefs(DEFAULT_PREFS);

/** Provided by the Calendar page. Components outside it (or in tests) get the defaults. */
export const CalendarDisplayContext = createContext<CalendarDisplay>(DEFAULT_DISPLAY);

export function useCalendarDisplay(): CalendarDisplay {
  return useContext(CalendarDisplayContext);
}
