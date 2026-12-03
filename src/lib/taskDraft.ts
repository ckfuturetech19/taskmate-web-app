/**
 * A task made from the Create popup. The Tasks page and the Calendar both save through here, so a task
 * made in either place carries the same title, notes, due time, repeat and list.
 */
import type { StoredRecurrence } from './calendarEvents';
import { draftSpan, type EventDraft } from './calendarDraft';
import { plainText } from './htmlText';
import type { RecurrenceType, Task } from '@/types/task';

/** The repeats a task can have. Weekday and custom calendar rules do not apply to tasks. */
export const TASK_REPEAT_VALUES = ['none', 'daily', 'weekly', 'monthly', 'yearly'] as const;

const TASK_REPEAT_OF: Record<StoredRecurrence['freq'], RecurrenceType> = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
};

/** The task repeat for a calendar recurrence rule; no rule is 'none'. */
export function taskRepeatOf(rec: StoredRecurrence | null): RecurrenceType {
  return rec ? TASK_REPEAT_OF[rec.freq] : 'none';
}

/** The fields a new task gets from the popup. */
export function taskFieldsFromDraft(draft: EventDraft): Partial<Task> & { title: string } {
  const repeat = taskRepeatOf(draft.recurrence);
  return {
    title: draft.title.trim() || 'Untitled',
    description: plainText(draft.description) || undefined,
    dueDate: draftSpan(draft).start.toISOString(),
    listId: draft.listId ?? undefined,
    isCompleted: false,
    isRecurring: repeat !== 'none',
    recurrenceType: repeat,
    recurrenceFrequency: 1,
    priorityLevel: 'none',
  };
}

/** What the full task editor starts from when the popup's "More options" opens it. */
export interface TaskSeed {
  title: string;
  description: string;
  repeat: RecurrenceType;
  listId?: string;
}

export function taskSeedFromDraft(draft: EventDraft): TaskSeed {
  const fields = taskFieldsFromDraft(draft);
  return {
    title: draft.title.trim(),
    description: fields.description ?? '',
    repeat: fields.recurrenceType ?? 'none',
    listId: fields.listId,
  };
}
