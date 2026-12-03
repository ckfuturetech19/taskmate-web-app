import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  daysBetween,
  nextDueDay,
  nextStartDay,
  occurrenceId,
  repeatFromDoc,
  repeatProblem,
  repeatSummary,
} from './orgRecurrence';

describe('day arithmetic', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-03', 1)).toBe('2026-12-04');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('counts whole days, negative when going back', () => {
    expect(daysBetween('2026-12-03', '2026-12-10')).toBe(7);
    expect(daysBetween('2026-12-10', '2026-12-03')).toBe(-7);
  });

  it('adds months and keeps the day, clamping to the end of a shorter month', () => {
    expect(addMonths('2026-12-03', 1)).toBe('2027-01-03');
    expect(addMonths('2026-12-15', 2)).toBe('2027-02-15');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
  });
});

describe('next occurrence', () => {
  it('repeats daily, weekly and monthly, every interval', () => {
    expect(nextDueDay('2026-12-03', { frequency: 'daily', interval: 1 })).toBe('2026-12-04');
    expect(nextDueDay('2026-12-03', { frequency: 'daily', interval: 3 })).toBe('2026-12-06');
    expect(nextDueDay('2026-12-03', { frequency: 'weekly', interval: 1 })).toBe('2026-12-10');
    expect(nextDueDay('2026-12-03', { frequency: 'weekly', interval: 2 })).toBe('2026-12-17');
    expect(nextDueDay('2026-12-03', { frequency: 'monthly', interval: 1 })).toBe('2027-01-03');
    expect(nextDueDay('2027-01-31', { frequency: 'monthly', interval: 1 })).toBe('2027-02-28');
  });

  it('keeps the start the same distance before the due day', () => {
    expect(nextStartDay('2026-11-28', '2026-12-03', '2026-12-10')).toBe('2026-12-05');
    expect(nextStartDay(null, '2026-12-03', '2026-12-10')).toBeNull();
  });

  it('gives the same id for the same task and day', () => {
    expect(occurrenceId('t1', '2026-12-10')).toBe('t1_2026-12-10');
    expect(occurrenceId('t1', '2026-12-10')).toBe(occurrenceId('t1', '2026-12-10'));
    expect(occurrenceId('t1', '2026-12-10')).not.toBe(occurrenceId('t1', '2026-12-17'));
  });
});

describe('repeat rule checks', () => {
  it('lets a task without a rule through', () => {
    expect(repeatProblem(null, null)).toBeNull();
    expect(repeatProblem(undefined, '2026-12-03')).toBeNull();
  });

  it('accepts a rule on a task with a due day', () => {
    expect(repeatProblem({ frequency: 'weekly', interval: 1 }, '2026-12-03')).toBeNull();
    expect(repeatProblem({ frequency: 'monthly', interval: 12 }, '2026-12-03')).toBeNull();
  });

  it('needs a due day to repeat from', () => {
    expect(repeatProblem({ frequency: 'daily', interval: 1 }, null)).toBe('A repeating task needs a due date.');
    expect(repeatProblem({ frequency: 'daily', interval: 1 }, '')).toBe('A repeating task needs a due date.');
    expect(repeatProblem({ frequency: 'daily', interval: 1 }, '03/12/2026')).toBe('A repeating task needs a due date.');
  });

  it('refuses an unknown frequency and an interval out of range', () => {
    expect(repeatProblem({ frequency: 'hourly' as never, interval: 1 }, '2026-12-03')).toBe('Choose how often the task repeats.');
    expect(repeatProblem({ frequency: 'weekly', interval: 0 }, '2026-12-03')).toMatch(/Repeat every 1 to 12/);
    expect(repeatProblem({ frequency: 'weekly', interval: 13 }, '2026-12-03')).toMatch(/Repeat every 1 to 12/);
    expect(repeatProblem({ frequency: 'weekly', interval: 2.5 }, '2026-12-03')).toMatch(/Repeat every 1 to 12/);
  });

  it('reads a stored rule back, and drops anything that is not a valid rule', () => {
    expect(repeatFromDoc({ frequency: 'weekly', interval: 2 })).toEqual({ frequency: 'weekly', interval: 2 });
    expect(repeatFromDoc(null)).toBeNull();
    expect(repeatFromDoc('weekly')).toBeNull();
    expect(repeatFromDoc({ frequency: 'hourly', interval: 1 })).toBeNull();
    expect(repeatFromDoc({ frequency: 'daily', interval: '2' })).toBeNull();
    expect(repeatFromDoc({ frequency: 'daily', interval: 99 })).toBeNull();
  });

  it('describes the rule in words', () => {
    expect(repeatSummary(null)).toBe('Does not repeat');
    expect(repeatSummary({ frequency: 'daily', interval: 1 })).toBe('Repeats every day');
    expect(repeatSummary({ frequency: 'weekly', interval: 1 })).toBe('Repeats every week');
    expect(repeatSummary({ frequency: 'monthly', interval: 3 })).toBe('Repeats every 3 months');
  });
});
