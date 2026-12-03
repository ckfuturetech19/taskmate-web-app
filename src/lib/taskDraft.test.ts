import { describe, expect, it } from 'vitest';
import { draftSpan, newDraft, defaultStart } from './calendarDraft';
import { taskFieldsFromDraft, taskRepeatOf, taskSeedFromDraft, TASK_REPEAT_VALUES } from './taskDraft';

describe('taskRepeatOf', () => {
  it('maps a calendar rule to the task repeat, and no rule to none', () => {
    expect(taskRepeatOf(null)).toBe('none');
    expect(taskRepeatOf({ freq: 'DAILY', interval: 1 })).toBe('daily');
    expect(taskRepeatOf({ freq: 'WEEKLY', interval: 1, byDay: [5] })).toBe('weekly');
    expect(taskRepeatOf({ freq: 'MONTHLY', interval: 1 })).toBe('monthly');
    expect(taskRepeatOf({ freq: 'YEARLY', interval: 1 })).toBe('yearly');
  });

  it('offers only task repeats', () => {
    expect(TASK_REPEAT_VALUES).toEqual(['none', 'daily', 'weekly', 'monthly', 'yearly']);
  });
});

describe('taskFieldsFromDraft', () => {
  it('saves a plain task with its due time, no repeat and the default list', () => {
    const draft = newDraft(new Date(2027, 0, 1, 13, 30), { kind: 'task', title: '  Pay rent  ' });
    const fields = taskFieldsFromDraft(draft);
    expect(fields.title).toBe('Pay rent');
    expect(fields.dueDate).toBe(draftSpan(draft).start.toISOString());
    expect(fields.isRecurring).toBe(false);
    expect(fields.recurrenceType).toBe('none');
    expect(fields.listId).toBeUndefined();
    expect(fields.isCompleted).toBe(false);
  });

  it('keeps the repeat and the chosen list', () => {
    const draft = { ...newDraft(new Date(2027, 0, 1, 9, 0), { kind: 'task' }), recurrence: { freq: 'DAILY' as const, interval: 1 }, listId: 'list-1' };
    const fields = taskFieldsFromDraft(draft);
    expect(fields.recurrenceType).toBe('daily');
    expect(fields.isRecurring).toBe(true);
    expect(fields.recurrenceFrequency).toBe(1);
    expect(fields.listId).toBe('list-1');
  });

  it('names an empty title Untitled and keeps the description as plain text', () => {
    const draft = { ...newDraft(new Date(2027, 0, 1, 9, 0), { kind: 'task' }), description: 'Call the bank' };
    expect(taskFieldsFromDraft(draft).title).toBe('Untitled');
    expect(taskFieldsFromDraft(draft).description).toBe('Call the bank');
  });
});

describe('taskSeedFromDraft', () => {
  it('carries the popup values into the full editor', () => {
    const draft = { ...newDraft(new Date(2027, 0, 1, 9, 0), { kind: 'task', title: 'Water plants' }), recurrence: { freq: 'WEEKLY' as const, interval: 1, byDay: [5] }, listId: 'list-2', description: 'Balcony first' };
    expect(taskSeedFromDraft(draft)).toEqual({ title: 'Water plants', description: 'Balcony first', repeat: 'weekly', listId: 'list-2' });
  });
});

describe('defaultStart', () => {
  it('is the next whole hour today, and 9:00 on another day', () => {
    const now = new Date(2027, 0, 1, 10, 25);
    expect(defaultStart(now, now)).toEqual(new Date(2027, 0, 1, 11, 0));
    expect(defaultStart(new Date(2027, 0, 3, 15, 0), now)).toEqual(new Date(2027, 0, 3, 9, 0));
  });
});
