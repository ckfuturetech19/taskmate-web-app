/**
 * Firestore <-> web model mapping. Mirrors the Flutter app's documents:
 *   users/{uid}/tasks/{id}        priorityLevel stored as int index, dates as ISO strings,
 *                                 subtasks [{id,title,isCompleted}], soft delete via isDeleted
 *   notes/{id}                    ownerId, title, content, isArchived, isPinned, reminder...
 *   users/{uid}/milestones/{id}   userId, title, description, type, startDate, endDate, ...
 */
import type { PriorityLevel, SubTask, Task } from '@/types/task';

const PRIORITIES: PriorityLevel[] = ['none', 'low', 'medium', 'high'];

type Raw = Record<string, unknown>;

/** Firestore Timestamp | Date | ISO string | number -> ISO string (or undefined) */
export function toIso(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'string') return value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  if (typeof value === 'number') return new Date(value).toISOString();
  if (typeof value === 'object' && 'toDate' in (value as object) && typeof (value as { toDate: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

/** Firestore may hold booleans as 0/1 (older clients). */
export function toBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return value.toLowerCase() === 'true' || value === '1';
  return false;
}

export function priorityFromRaw(value: unknown): PriorityLevel {
  if (typeof value === 'number') return PRIORITIES[value] ?? 'none';
  if (typeof value === 'string' && (PRIORITIES as string[]).includes(value)) return value as PriorityLevel;
  return 'none';
}

export function priorityToRaw(p: PriorityLevel | undefined): number {
  const i = PRIORITIES.indexOf(p ?? 'none');
  return i < 0 ? 0 : i;
}

export function subtasksFromRaw(value: unknown): SubTask[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((s): s is Raw => !!s && typeof s === 'object')
    .map((s, i) => ({
      id: typeof s.id === 'string' && s.id ? s.id : String(i),
      title: typeof s.title === 'string' ? s.title : '',
      completed: toBool(s.isCompleted ?? s.completed),
    }));
}

export function subtasksToRaw(subtasks: SubTask[] | undefined) {
  return (subtasks ?? []).map((s) => ({ id: s.id, title: s.title, isCompleted: !!s.completed }));
}

export function taskFromDoc(id: string, data: Raw): Task {
  const recurrenceType = (typeof data.recurrenceType === 'string' ? data.recurrenceType : 'none') as Task['recurrenceType'];
  return {
    ...(data as object),
    id,
    userId: typeof data.userId === 'string' ? data.userId : undefined,
    title: typeof data.title === 'string' ? data.title : '',
    description: typeof data.description === 'string' ? data.description : undefined,
    dueDate: toIso(data.dueDate),
    reminder: toIso(data.reminder),
    reminderUtc: toIso(data.reminderUtc),
    deadline: toIso(data.deadline),
    isCompleted: toBool(data.isCompleted),
    isCompletedToday: toBool(data.isCompletedToday),
    lastCompletedDate: toIso(data.lastCompletedDate),
    lastCompleted: toIso(data.lastCompleted),
    nextDueDate: toIso(data.nextDueDate),
    priorityLevel: priorityFromRaw(data.priorityLevel),
    recurrenceType,
    subtasks: subtasksFromRaw(data.subtasks),
    createdAt: toIso(data.createdAt) ?? new Date(0).toISOString(),
    updatedAt: toIso(data.updatedAt),
    deletedAt: toIso(data.deletedAt),
    isDeleted: toBool(data.isDeleted),
  } as Task;
}

/** Map web task fields to the Firestore shape the Flutter app reads. Undefined fields are dropped. */
export function taskToDoc(task: Partial<Task>): Raw {
  const out: Raw = {};
  const copy = [
    'title', 'description', 'dueDate', 'reminder', 'reminderUtc', 'isCompleted', 'categoryId',
    'recurrenceType', 'isRecurring', 'recurrenceFrequency', 'recurringPattern', 'lastCompleted', 'position',
    'colorIndex', 'focusTimerEnabled', 'focusDurationMinutes', 'focusTimerIsRunning', 'focusTimerStartTime', 'focusTimerRemainingSeconds', 'isPaused', 'isCompletedToday',
    'lastCompletedDate', 'nextDueDate', 'completedCount', 'durationMinutes',
    'listId', 'starred', 'deadline',
  ] as const;
  for (const k of copy) {
    const v = (task as Raw)[k];
    if (v !== undefined) out[k] = v;
  }
  if (task.priorityLevel !== undefined) out.priorityLevel = priorityToRaw(task.priorityLevel);
  if (task.subtasks !== undefined) out.subtasks = subtasksToRaw(task.subtasks);
  return out;
}

export interface NoteDoc {
  id: string;
  title: string;
  content: string;
  ownerId: string;
  isGroup: boolean;
  isPinned: boolean;
  isArchived: boolean;
  inviteCode: string | null;
  reminder: string | null;
  reminderUtc: string | null;
  createdAt: string;
  updatedAt: string;
}

export function noteFromDoc(id: string, data: Raw): NoteDoc {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    content: typeof data.content === 'string' ? data.content : '',
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    isGroup: toBool(data.isGroup),
    isPinned: toBool(data.isPinned),
    isArchived: toBool(data.isArchived),
    inviteCode: typeof data.inviteCode === 'string' ? data.inviteCode : null,
    reminder: toIso(data.reminder) ?? null,
    reminderUtc: toIso(data.reminderUtc) ?? null,
    createdAt: toIso(data.createdAt) ?? new Date(0).toISOString(),
    updatedAt: toIso(data.updatedAt) ?? toIso(data.createdAt) ?? new Date(0).toISOString(),
  };
}

export interface MilestoneDoc {
  id: string;
  title: string;
  description: string;
  type: string;
  startDate: string;
  endDate: string | null;
  notificationEnabled: boolean;
  isActive: boolean;
  intervalType: string;
  customIntervals: number[];
  createdAt: string;
  updatedAt: string;
}

export function milestoneFromDoc(id: string, data: Raw): MilestoneDoc {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    description: typeof data.description === 'string' ? data.description : '',
    type: typeof data.type === 'string' ? data.type : 'custom',
    startDate: toIso(data.startDate) ?? toIso(data.createdAt) ?? new Date(0).toISOString(),
    endDate: toIso(data.endDate) ?? null,
    notificationEnabled: data.notificationEnabled === undefined ? true : toBool(data.notificationEnabled),
    isActive: data.isActive === undefined ? true : toBool(data.isActive),
    intervalType: typeof data.intervalType === 'string' ? data.intervalType : 'monthly',
    customIntervals: Array.isArray(data.customIntervals) ? data.customIntervals.filter((n): n is number => typeof n === 'number') : [],
    createdAt: toIso(data.createdAt) ?? new Date(0).toISOString(),
    updatedAt: toIso(data.updatedAt) ?? new Date(0).toISOString(),
  };
}

/**
 * Elapsed-time progress for a milestone: 0..100 when it has an end date, otherwise null.
 * Uses only startDate / endDate from the document. Nothing is invented.
 */
export function milestoneProgress(m: Pick<MilestoneDoc, 'startDate' | 'endDate'>, now: Date = new Date()) {
  const start = new Date(m.startDate).getTime();
  const daysElapsed = Number.isNaN(start) ? 0 : Math.max(0, Math.floor((now.getTime() - start) / 86400000));
  if (!m.endDate) return { daysElapsed, daysRemaining: null as number | null, percent: null as number | null, done: false };
  const end = new Date(m.endDate).getTime();
  if (Number.isNaN(end) || Number.isNaN(start) || end <= start) {
    return { daysElapsed, daysRemaining: null, percent: null, done: false };
  }
  const pct = Math.min(100, Math.max(0, ((now.getTime() - start) / (end - start)) * 100));
  const remaining = Math.max(0, Math.ceil((end - now.getTime()) / 86400000));
  return { daysElapsed, daysRemaining: remaining, percent: Math.round(pct), done: now.getTime() >= end };
}
