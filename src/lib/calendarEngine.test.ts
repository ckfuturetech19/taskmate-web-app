import { describe, it, expect } from 'vitest';
import {
  expandRecurrence,
  formatPlainDate,
  parsePlainDate,
  validateAllDayRange,
  validateTimedRange,
  wallClockToUtc,
  zoneOffsetMinutes,
} from './calendarEngine';

const d = (s: string) => parsePlainDate(s)!;
const list = (xs: { year: number; month: number; day: number }[]) => xs.map(formatPlainDate);

describe('plain dates', () => {
  it('rejects impossible dates', () => {
    expect(parsePlainDate('2026-02-30')).toBeNull();
    expect(parsePlainDate('2026-13-01')).toBeNull();
    expect(parsePlainDate('2028-02-29')).not.toBeNull(); // leap year
  });
});

describe('all-day ranges (rule 2: exclusive end)', () => {
  it('a one-day event ends the next day', () => {
    expect(validateAllDayRange(d('2026-12-03'), d('2026-12-04'))).toBeNull();
  });
  it('an end on or before the start is rejected', () => {
    expect(validateAllDayRange(d('2026-12-03'), d('2026-12-03'))).not.toBeNull();
    expect(validateAllDayRange(d('2026-12-03'), d('2026-12-02'))).not.toBeNull();
  });
});

describe('timed ranges (rule 4)', () => {
  it('end before start is rejected; zero length is allowed', () => {
    expect(validateTimedRange(2000, 1000)).not.toBeNull();
    expect(validateTimedRange(1000, 1000)).toBeNull();
  });
});

describe('time zones (DST aware)', () => {
  it('Asia/Kolkata is always +330', () => {
    expect(zoneOffsetMinutes(Date.UTC(2026, 0, 15), 'Asia/Kolkata')).toBe(330);
    expect(zoneOffsetMinutes(Date.UTC(2026, 6, 15), 'Asia/Kolkata')).toBe(330);
  });

  it('America/New_York changes offset across the March 2027 DST start', () => {
    expect(zoneOffsetMinutes(Date.UTC(2027, 2, 13, 12), 'America/New_York')).toBe(-300); // EST
    expect(zoneOffsetMinutes(Date.UTC(2027, 2, 16, 12), 'America/New_York')).toBe(-240); // EDT
  });

  it('a 09:30 wall-clock time keeps its local clock on both sides of DST', () => {
    const before = wallClockToUtc(d('2027-03-13'), 9 * 60 + 30, 'America/New_York')!;
    const after = wallClockToUtc(d('2027-03-15'), 9 * 60 + 30, 'America/New_York')!;
    expect(new Date(before).toISOString()).toBe('2027-03-13T14:30:00.000Z');
    expect(new Date(after).toISOString()).toBe('2027-03-15T13:30:00.000Z');
  });

  it('a wall-clock time inside the spring-forward gap returns null', () => {
    // 02:30 on 2027-03-14 does not exist in New York.
    expect(wallClockToUtc(d('2027-03-14'), 2 * 60 + 30, 'America/New_York')).toBeNull();
  });
});

describe('recurrence expansion (rule 1, rule 3)', () => {
  it('daily every 2 days, inside a window', () => {
    const out = expandRecurrence(d('2026-12-01'), { freq: 'DAILY', interval: 2 }, d('2026-12-01'), d('2026-12-07'));
    expect(list(out)).toEqual(['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07']);
  });

  it('weekly on Monday and Friday starting on a Wednesday', () => {
    // 2026-12-02 is a Wednesday.
    const out = expandRecurrence(
      d('2026-12-02'),
      { freq: 'WEEKLY', interval: 1, byDay: [1, 5] },
      d('2026-12-01'),
      d('2026-12-14'),
    );
    expect(list(out)).toEqual(['2026-12-04', '2026-12-07', '2026-12-11', '2026-12-14']);
  });

  it('weekly without BYDAY repeats on the start weekday', () => {
    const out = expandRecurrence(d('2026-12-03'), { freq: 'WEEKLY', interval: 1 }, d('2026-12-01'), d('2026-12-17'));
    expect(list(out)).toEqual(['2026-12-03', '2026-12-10', '2026-12-17']);
  });

  it('count stops the series', () => {
    const out = expandRecurrence(d('2026-12-01'), { freq: 'DAILY', interval: 1, count: 3 }, d('2026-12-01'), d('2026-12-31'));
    expect(list(out)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });

  it('until stops the series (inclusive)', () => {
    const out = expandRecurrence(d('2026-12-01'), { freq: 'DAILY', interval: 1, until: d('2026-12-02') }, d('2026-12-01'), d('2026-12-31'));
    expect(list(out)).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('monthly on the 31st skips months that do not have it', () => {
    const out = expandRecurrence(d('2026-10-31'), { freq: 'MONTHLY', interval: 1 }, d('2026-10-01'), d('2027-01-31'));
    expect(list(out)).toEqual(['2026-10-31', '2026-12-31', '2027-01-31']); // November is skipped
  });

  it('yearly keeps month and day', () => {
    const out = expandRecurrence(d('2026-06-15'), { freq: 'YEARLY', interval: 1 }, d('2026-01-01'), d('2028-12-31'));
    expect(list(out)).toEqual(['2026-06-15', '2027-06-15', '2028-06-15']);
  });
});
