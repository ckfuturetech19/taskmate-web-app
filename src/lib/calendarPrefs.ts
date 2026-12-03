import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_CUSTOM_DAYS, type CalendarView } from './calendarUtils';

/** Which screen is shown: the calendar, or Tasks mode. */
export type CalendarSurface = 'calendar' | 'tasks';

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
}

const STORAGE_KEY = 'taskmate.calendar.prefs.v1';
const VIEWS: CalendarView[] = ['day', 'week', 'month', 'custom', 'schedule', 'year'];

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

export function readPrefs(): CalendarPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    // First visit: open the left panel only where there is room for the grid next to it.
    if (!raw) return { ...DEFAULT_PREFS, sidebarOpen: window.innerWidth >= 1200 };
    const parsed = JSON.parse(raw) as Partial<CalendarPrefs>;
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
