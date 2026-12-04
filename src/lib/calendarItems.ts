import type { GoogleMirrorEvent } from '@/data/googleCalendar';
import type { Task } from '@/types/task';
import { calendarKey, type Occurrence } from './calendarEvents';
import type { EventDraft } from './calendarDraft';
import { draftSpan } from './calendarDraft';
import { DEFAULT_EVENT_MINUTES, addDays, startOfDay } from './calendarUtils';

export const GOOGLE_COLOR = '#1a73e8';
export const HOLIDAY_COLOR = '#0F9D58';
export const TASK_COLOR = '#7B2FBE';
export const DEFAULT_EVENT_COLOR = '#7B2FBE';

export type ItemKind = 'task' | 'google' | 'event' | 'draft';

/** One thing drawn on the calendar grid: a TaskMate task, a mirrored Google event, a native event, or the draft being made. */
export interface CalendarItem {
  key: string;
  kind: ItemKind;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  completed: boolean;
  declined: boolean;
  color: string;
  task?: Task;
  google?: GoogleMirrorEvent;
  occurrence?: Occurrence;
}

/** Google all-day events are stored as UTC midnight of their date; read the date back as a local day. */
function localDayFromUtcMidnight(ms: number): Date {
  const u = new Date(ms);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
}

/**
 * Builds the grid items. `calendarColors` maps a calendarKey (owner + calendar id) to its colour, used when an event has no colour of its own.
 */
export function buildItems(
  tasks: Task[],
  googleEvents: GoogleMirrorEvent[],
  occurrences: Occurrence[] = [],
  calendarColors: Map<string, string> = new Map(),
): CalendarItem[] {
  const out: CalendarItem[] = [];
  for (const t of tasks) {
    if (!t.dueDate || !t.id) continue;
    const start = new Date(t.dueDate);
    if (Number.isNaN(start.getTime())) continue;
    const minutes = t.durationMinutes ?? DEFAULT_EVENT_MINUTES;
    out.push({
      key: `task:${t.id}`,
      kind: 'task',
      title: t.title || 'Untitled',
      start,
      end: new Date(start.getTime() + minutes * 60_000),
      allDay: false,
      completed: t.isCompleted === true,
      declined: false,
      color: TASK_COLOR,
      task: t,
    });
  }
  for (const g of googleEvents) {
    const start = g.allDay ? localDayFromUtcMidnight(g.startMs) : new Date(g.startMs);
    const end = g.allDay ? localDayFromUtcMidnight(g.endMs) : new Date(g.endMs);
    out.push({
      key: `google:${g.id}`,
      kind: 'google',
      title: g.title,
      start,
      end: end.getTime() > start.getTime() ? end : addDays(start, 1),
      allDay: g.allDay,
      completed: false,
      declined: false,
      color: g.holiday ? HOLIDAY_COLOR : GOOGLE_COLOR,
      google: g,
    });
  }
  for (const occ of occurrences) {
    out.push({
      key: `event:${occ.key}`,
      kind: 'event',
      title: occ.title,
      start: occ.start,
      end: occ.end,
      allDay: occ.allDay,
      completed: false,
      // An invitation the guest declined: struck through, and hidden unless "Show declined events" is on.
      declined: occ.event.myResponse === 'no',
      color: occ.event.color ?? calendarColors.get(calendarKey(occ.event.ownerUid ?? '', occ.event.calendarId)) ?? DEFAULT_EVENT_COLOR,
      occurrence: occ,
    });
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** The draft being created or edited, shown on the grid while the editor is open. */
export function draftItem(d: EventDraft): CalendarItem {
  const span = draftSpan(d);
  return {
    key: 'draft',
    kind: 'draft',
    title: d.title.trim() || '(No title)',
    start: span.start,
    end: span.end,
    allDay: d.allDay,
    completed: false,
    declined: false,
    color: d.kind === 'task' ? TASK_COLOR : d.color ?? DEFAULT_EVENT_COLOR,
  };
}

/** Items that touch the local day (all-day items cover whole days). */
export function itemsOnDay(items: CalendarItem[], day: Date): CalendarItem[] {
  const s = startOfDay(day).getTime();
  const e = addDays(startOfDay(day), 1).getTime();
  return items.filter((it) => it.start.getTime() < e && it.end.getTime() > s);
}

/** Greedy lane assignment so overlapping timed events sit side by side. */
export function layoutLanes(items: CalendarItem[]): Map<string, { lane: number; lanes: number }> {
  const laneEnds: number[] = [];
  const placed = new Map<string, number>();
  for (const it of items) {
    let lane = laneEnds.findIndex((end) => end <= it.start.getTime());
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = it.end.getTime();
    placed.set(it.key, lane);
  }
  const lanes = Math.max(1, laneEnds.length);
  return new Map([...placed].map(([k, lane]) => [k, { lane, lanes }]));
}

export function itemColor(it: CalendarItem): string {
  return it.color;
}

/** Event chips are solid in the item's colour, with white or black text (the "colour set" setting). */
export function chipStyle(it: CalendarItem, textColour: 'white' | 'black' = 'white'): { background: string; borderLeftColor: string; color: string } {
  return { background: it.color, borderLeftColor: it.color, color: textColour === 'black' ? '#111111' : '#ffffff' };
}

/** A clock time. `hour12` undefined follows the device; true is 12-hour; false is 24-hour. */
export function timeLabel(d: Date, hour12?: boolean): string {
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hourCycle: hourCycle(hour12) });
}

/** The hour cycle for an explicit 12- or 24-hour choice; undefined keeps the device setting. */
export function hourCycle(hour12?: boolean): 'h12' | 'h23' | undefined {
  if (hour12 === undefined) return undefined;
  return hour12 ? 'h12' : 'h23';
}
