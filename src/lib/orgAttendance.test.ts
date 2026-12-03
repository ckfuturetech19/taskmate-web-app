import { describe, expect, it } from 'vitest';
import { attendanceIdOf, countedMinutes, dayKey, formatMinutes, lastDays, recordMinutes, stateOf, workedMinutes } from './orgAttendance';

describe('attendance days and ids', () => {
  it('a day is the local calendar date, zero-padded', () => {
    expect(dayKey(new Date(2026, 11, 3, 23, 59))).toBe('2026-12-03');
    expect(dayKey(new Date(2026, 0, 9, 0, 1))).toBe('2026-01-09');
  });

  it('the record id is the person and the day, so there is one per day', () => {
    expect(attendanceIdOf('u1', '2026-12-03')).toBe('u1_2026-12-03');
  });

  it('lists the days back from today across a month boundary, newest first', () => {
    expect(lastDays(new Date(2026, 2, 1), 3)).toEqual(['2026-03-01', '2026-02-28', '2026-02-27']);
  });
});

describe('attendance minutes', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m);

  it('counts whole minutes between clock in and clock out', () => {
    expect(workedMinutes(at(9), at(17, 30))).toBe(510);
    expect(workedMinutes(at(9, 0), at(9, 0))).toBe(0);
  });

  it('is never negative, and never more than a day', () => {
    expect(workedMinutes(at(17), at(9))).toBe(0);
    expect(workedMinutes(new Date(2026, 11, 3, 0), new Date(2026, 11, 6, 0))).toBe(1440);
  });

  it('runs until now while the person is still clocked in', () => {
    expect(recordMinutes(at(9), null, at(10, 15))).toBe(75);
    expect(recordMinutes(at(9), at(11), at(15))).toBe(120);
    expect(recordMinutes(null, null, at(15))).toBe(0);
  });

  it('formats hours and minutes', () => {
    expect(formatMinutes(0)).toBe('0h 00m');
    expect(formatMinutes(65)).toBe('1h 05m');
    expect(formatMinutes(510)).toBe('8h 30m');
  });
});

describe('counted minutes', () => {
  const now = new Date(2026, 11, 3, 10, 15);
  const iso = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();

  it('a finished day counts its length; today counts until now; an earlier day with no clock out counts nothing', () => {
    expect(countedMinutes({ date: '2026-12-02', inAt: iso(2, 9), outAt: iso(2, 17, 30) }, '2026-12-03', now)).toBe(510);
    expect(countedMinutes({ date: '2026-12-03', inAt: iso(3, 9), outAt: null }, '2026-12-03', now)).toBe(75);
    expect(countedMinutes({ date: '2026-12-02', inAt: iso(2, 9), outAt: null }, '2026-12-03', now)).toBe(0);
  });

  it('no record, or a record with no clock in, counts nothing', () => {
    expect(countedMinutes(undefined, '2026-12-03', now)).toBe(0);
    expect(countedMinutes({ date: '2026-12-03', inAt: null, outAt: null }, '2026-12-03', now)).toBe(0);
  });
});

describe('attendance state', () => {
  it('is not-in without a record or a clock-in time, in after clock in, and out after clock out', () => {
    expect(stateOf(undefined)).toBe('not-in');
    expect(stateOf({ inAt: null, outAt: null })).toBe('not-in');
    expect(stateOf({ inAt: '2026-12-03T09:00:00Z', outAt: null })).toBe('in');
    expect(stateOf({ inAt: '2026-12-03T09:00:00Z', outAt: '2026-12-03T17:00:00Z' })).toBe('out');
  });
});
