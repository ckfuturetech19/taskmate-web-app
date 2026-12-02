import { describe, expect, it } from 'vitest';
import { parseCapture } from './quickCapture';
import { capturedToTask, recurrenceFrom, reminderFrom } from './captureToTask';

const now = new Date(2026, 11, 2, 10, 0, 0); // Wed 2 Dec 2026 10:00

describe('capture -> task fields', () => {
  it('maps date, priority and repeat', () => {
    const [c] = parseCapture('Pay rent every 1st at 9am urgent', now);
    const t = capturedToTask(c, { allowReminder: true });
    expect(t.title).toMatch(/Pay rent/i);
    expect(t.priorityLevel).toBe('high');
    expect(t.recurrenceType).toBe('monthly');
    expect(t.isRecurring).toBe(true);
    expect(new Date(t.dueDate!).getHours()).toBe(9);
  });
  it('reminder N before, and none when notifications are not allowed', () => {
    const [c] = parseCapture('Call mom tomorrow at 6pm remind me 30 minutes before', now);
    expect(reminderFrom(c)!.getTime()).toBe(c.due!.getTime() - 30 * 60_000);
    expect(capturedToTask(c, { allowReminder: true }).reminder).toBeTruthy();
    const none = capturedToTask(c, { allowReminder: false });
    expect(none.reminder).toBeUndefined();
    expect(none.dueDate).toBeTruthy(); // the task itself is still created
  });
  it('plain task has no date and no repeat', () => {
    const [c] = parseCapture('Buy milk', now);
    const t = capturedToTask(c, { allowReminder: true });
    expect(t.dueDate).toBeUndefined();
    expect(t.recurrenceType).toBe('none');
    expect(t.isRecurring).toBe(false);
  });
  it('recurrence names', () => {
    expect(recurrenceFrom('Daily')).toBe('daily');
    expect(recurrenceFrom('Every Monday')).toBe('weekly');
    expect(recurrenceFrom('Weekly')).toBe('weekly');
    expect(recurrenceFrom('Monthly on the 1st')).toBe('monthly');
    expect(recurrenceFrom('Yearly')).toBe('yearly');
    expect(recurrenceFrom(null)).toBe('none');
  });
});
