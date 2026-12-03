import { describe, it, expect } from 'vitest';
import { addDays, combineLocal, minutesOfDay, shiftAnchor, startOfWeek, toDateInput, toTimeInput, visibleRange } from './calendarUtils';

describe('calendarUtils', () => {
  it('week starts on Sunday', () => {
    const wed = new Date(2026, 11, 2); // Wed 2 Dec 2026
    const s = startOfWeek(wed);
    expect(s.getDay()).toBe(0);
    expect(toDateInput(s)).toBe('2026-11-29');
  });

  it('month view always returns 42 days starting on a Sunday', () => {
    const r = visibleRange('month', new Date(2026, 11, 15));
    expect(r.days).toHaveLength(42);
    expect(r.days[0].getDay()).toBe(0);
    expect(r.end.getTime() - r.start.getTime()).toBe(42 * 86_400_000);
  });

  it('day view covers exactly one day', () => {
    const r = visibleRange('day', new Date(2026, 11, 3, 15, 30));
    expect(toDateInput(r.start)).toBe('2026-12-03');
    expect(r.end.getTime() - r.start.getTime()).toBe(86_400_000);
  });

  it('shifting months across a year boundary works', () => {
    const next = shiftAnchor('month', new Date(2026, 11, 3), 1);
    expect(next.getFullYear()).toBe(2027);
    expect(next.getMonth()).toBe(0);
  });

  it('combines local date and time and rejects bad input', () => {
    const d = combineLocal('2026-12-10', '09:45');
    expect(d).not.toBeNull();
    expect(toTimeInput(d!)).toBe('09:45');
    expect(combineLocal('2026-13-99', '09:00')).not.toBeNull(); // Date rolls over; callers validate the form
    expect(combineLocal('', '09:00')).toBeNull();
    expect(combineLocal('2026-12-10', '9am')).toBeNull();
  });

  it('minutes of day and addDays', () => {
    expect(minutesOfDay(new Date(2026, 0, 1, 13, 5))).toBe(785);
    expect(toDateInput(addDays(new Date(2026, 1, 28), 1))).toBe('2026-03-01');
  });
});
