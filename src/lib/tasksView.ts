/**
 * Pure helpers for Tasks mode: which tasks a view shows, how they sort, and how dates read.
 * Kept free of React and Firestore so they can be unit tested.
 */
import type { Task } from '@/types/task';

/** Id of the list that holds every task without a listId. It has no document of its own. */
export const DEFAULT_LIST_ID = 'default';
export const DEFAULT_LIST_NAME = 'My tasks';

export type TaskView = { kind: 'all' } | { kind: 'starred' } | { kind: 'list'; listId: string };

export type SortMode = 'order' | 'date' | 'deadline' | 'starred' | 'title';

export const SORT_OPTIONS: Array<{ value: SortMode; label: string }> = [
  { value: 'order', label: 'My order' },
  { value: 'date', label: 'Date' },
  { value: 'deadline', label: 'Deadline' },
  { value: 'starred', label: 'Starred recently' },
  { value: 'title', label: 'Title' },
];

export const REPEAT_OPTIONS: Array<{ value: NonNullable<Task['recurrenceType']>; label: string }> = [
  { value: 'none', label: "Doesn't repeat" },
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Every year' },
];

/** Completed tasks older than this are removed by "Clean up old tasks". */
export const CLEAN_UP_AFTER_DAYS = 30;

export function listIdOf(task: Pick<Task, 'listId'>): string {
  return task.listId || DEFAULT_LIST_ID;
}

export function inView(task: Task, view: TaskView): boolean {
  if (view.kind === 'all') return true;
  if (view.kind === 'starred') return task.starred === true;
  return listIdOf(task) === view.listId;
}

function millis(iso?: string): number | undefined {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? undefined : t;
}

/** Ascending by time; tasks without a time go last. */
function byTime(a?: string, b?: string): number {
  const ta = millis(a);
  const tb = millis(b);
  if (ta === undefined && tb === undefined) return 0;
  if (ta === undefined) return 1;
  if (tb === undefined) return -1;
  return ta - tb;
}

export function sortTasks(tasks: Task[], mode: SortMode): Task[] {
  const list = [...tasks];
  switch (mode) {
    case 'order':
      return list.sort(
        (a, b) => (a.position ?? Number.MAX_SAFE_INTEGER) - (b.position ?? Number.MAX_SAFE_INTEGER) || byTime(a.createdAt, b.createdAt),
      );
    case 'date':
      return list.sort((a, b) => byTime(a.dueDate, b.dueDate));
    case 'deadline':
      return list.sort((a, b) => byTime(a.deadline ?? a.dueDate, b.deadline ?? b.dueDate));
    case 'starred':
      return list.sort((a, b) => Number(b.starred === true) - Number(a.starred === true) || (millis(b.updatedAt) ?? 0) - (millis(a.updatedAt) ?? 0));
    case 'title':
      return list.sort((a, b) => a.title.localeCompare(b.title));
  }
}

/** Start-of-day style default: 9:00 local time, `offsetDays` from today. */
export function quickDue(offsetDays: number, now: Date = new Date()): string {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays, 9, 0, 0, 0).toISOString();
}

/** "Today · 9:00 AM", "Tomorrow · 9:00 AM" or "Mon, Dec 7 · 9:00 AM". Null when there is no date. */
export function dueLabel(iso: string | undefined, now: Date = new Date()): string | null {
  const t = millis(iso);
  if (t === undefined) return null;
  const d = new Date(t);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const clock = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const day =
    d.toDateString() === now.toDateString()
      ? 'Today'
      : d.toDateString() === tomorrow.toDateString()
        ? 'Tomorrow'
        : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return `${day} · ${clock}`;
}

/** True for a completed task whose completion is older than `days`. */
export function isOldCompleted(task: Task, now: Date = new Date(), days: number = CLEAN_UP_AFTER_DAYS): boolean {
  if (!task.isCompleted) return false;
  const done = millis(task.lastCompleted) ?? millis(task.updatedAt) ?? millis(task.createdAt);
  if (done === undefined) return false;
  return now.getTime() - done > days * 86_400_000;
}
