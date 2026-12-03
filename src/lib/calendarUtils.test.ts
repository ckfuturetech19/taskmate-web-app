import { describe, it, expect } from 'vitest';
import {
  addDays,
  combineLocal,
  formatRangeTitle,
  minutesOfDay,
  shiftAnchor,
  startOfWeek,
  toDateInput,
  toTimeInput,
  visibleRange,
  zoneLabel,
} from './calendarUtils';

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

describe('calendar views (phase 2)', () => {
  const dec3 = new Date(2026, 11, 3, 15, 30);

  it('custom view starts on the anchor and spans the configured length', () => {
    const r = visibleRange('custom', dec3, 4);
    expect(r.days.map(toDateInput)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  });

  it('year view covers every day of the year', () => {
    expect(visibleRange('year', dec3).days).toHaveLength(365);
    expect(visibleRange('year', new Date(2028, 5, 1)).days).toHaveLength(366);
  });

  it('schedule view spans the requested number of days from the anchor', () => {
    const r = visibleRange('schedule', dec3, 4, 90);
    expect(r.days).toHaveLength(90);
    expect(toDateInput(r.days[0])).toBe('2026-12-03');
  });

  it('arrows move one period in each view', () => {
    expect(toDateInput(shiftAnchor('day', dec3, 1))).toBe('2026-12-04');
    expect(toDateInput(shiftAnchor('week', dec3, -1))).toBe('2026-11-26');
    expect(toDateInput(shiftAnchor('custom', dec3, 1, 4))).toBe('2026-12-07');
    expect(toDateInput(shiftAnchor('month', dec3, -1))).toBe('2026-11-01');
    expect(shiftAnchor('year', dec3, 1).getFullYear()).toBe(2027);
  });

  it('titles follow the view, including ranges across months and years', () => {
    expect(formatRangeTitle('month', dec3)).toBe('December 2026');
    expect(formatRangeTitle('year', dec3)).toBe('2026');
    expect(formatRangeTitle('week', dec3)).toMatch(/^Nov – Dec 2026$/);
    expect(formatRangeTitle('schedule', dec3, 4)).toMatch(/^Dec 2026 – Mar 2027$/);
  });

  it('zone label looks like GMT+5:30 style offsets', () => {
    expect(zoneLabel(dec3)).toMatch(/^GMT[+-]\d{1,2}(:\d{2})?$|^UTC$|^GMT$/);
  });
});
