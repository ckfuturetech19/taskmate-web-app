import type { Task } from '@/types/task';
import type { CapturedTask } from './quickCapture';

const UNIT_MS: Record<string, number> = { minute: 60_000, hour: 3_600_000, day: 86_400_000 };

/** "30 minutes before" / "2 days before" / "At the time" -> an absolute reminder time (or null). */
export function reminderFrom(c: Pick<CapturedTask, 'due' | 'reminder'>): Date | null {
  if (!c.due || !c.reminder) return null;
  if (c.reminder === 'At the time') return new Date(c.due);
  const m = c.reminder.match(/^(\d+)\s+(minute|hour|day)s?\s+before$/);
  if (!m) return null;
  return new Date(c.due.getTime() - parseInt(m[1], 10) * UNIT_MS[m[2]]);
}

export function recurrenceFrom(repeat: string | null): Task['recurrenceType'] {
  if (!repeat) return 'none';
  if (/^Daily/i.test(repeat)) return 'daily';
  if (/^Weekly|^Every [A-Z][a-z]+day/i.test(repeat)) return 'weekly';
  if (/^Monthly/i.test(repeat)) return 'monthly';
  if (/^Yearly/i.test(repeat)) return 'yearly';
  return 'none';
}

/**
 * Turn a parsed sentence into the task fields the Android app also stores.
 * `allowReminder` is false when the browser has not allowed notifications: the task is still created,
 * just without a reminder (reminders from the web need notification permission).
 */
export function capturedToTask(c: CapturedTask, opts: { allowReminder: boolean; colorIndex?: number }): Partial<Task> & { title: string } {
  const rem = opts.allowReminder ? reminderFrom(c) : null;
  const recurrence = recurrenceFrom(c.repeat);
  const out: Partial<Task> & { title: string } = {
    title: c.title,
    dueDate: c.due ? c.due.toISOString() : undefined,
    priorityLevel: c.priority ?? 'none',
    recurrenceType: recurrence,
    isRecurring: recurrence !== 'none',
    recurrenceFrequency: 1,
    colorIndex: opts.colorIndex ?? 0,
  };
  if (c.labels.length) out.tags = c.labels;
  if (rem) {
    out.reminder = rem.toISOString();
    out.reminderUtc = rem.toISOString();
  }
  return out;
}
