import { describe, it, expect } from 'vitest';
import { eventFromDoc, eventToDoc, type CalendarEvent, type EventInput, type StoredRecurrence } from './calendarEvents';
import { addPlainDays, countBefore, dayCountBetween, followOnRecurrence, truncateSeries } from './calendarSeries';

/** A stored series that starts on `startDate` and repeats by `rec`, read back the way Firestore returns it. */
function series(rec: StoredRecurrence | null, startDate = '2026-12-01'): CalendarEvent {
  const input: EventInput = {
    calendarId: 'primary',
    title: 'Weekly',
    description: '',
    location: '',
    videoLink: '',
    allDay: false,
    timeZone: 'UTC',
    endTimeZone: 'UTC',
    startDate,
    endDate: startDate,
    startMinutes: 9 * 60,
    endMinutes: 9 * 60 + 30,
    recurrence: rec,
    color: null,
    busy: 'busy',
    visibility: 'default',
    reminders: [],
    guests: [],
    guestPermissions: { modify: false, invite: true, seeList: true },
  };
  const doc = { ...eventToDoc(input), version: 1, creatorId: 'u1', isDeleted: false, deletedAt: null, createdAt: '', updatedAt: '' };
  return eventFromDoc('s1', JSON.parse(JSON.stringify(doc)));
}

// 1 December 2026 is a Tuesday (weekday 2).
const weeklyTue = (count?: number): StoredRecurrence => ({ freq: 'WEEKLY', interval: 1, byDay: [2], ...(count ? { count } : {}) });

describe('day arithmetic', () => {
  it('adds days across a year boundary', () => {
    expect(addPlainDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addPlainDays('2026-12-01', -1)).toBe('2026-11-30');
  });

  it('counts whole days between dates', () => {
    expect(dayCountBetween('2026-12-01', '2026-12-08')).toBe(7);
    expect(dayCountBetween('2026-12-08', '2026-12-01')).toBe(-7);
  });
});

describe('series counting', () => {
  it('counts daily occurrences before a date', () => {
    expect(countBefore(series({ freq: 'DAILY', interval: 1 }), '2026-12-05')).toBe(4);
  });

  it('counts weekly occurrences before a date, honouring the count', () => {
    expect(countBefore(series(weeklyTue()), '2026-12-15')).toBe(2);
    expect(countBefore(series(weeklyTue(3)), '2026-12-31')).toBe(3);
  });
});

describe('ending a series before an occurrence', () => {
  it('sets until to the day before, for an open-ended rule', () => {
    const ev = series({ freq: 'DAILY', interval: 1 });
    expect(truncateSeries(ev, '2026-12-05')).toEqual({ empty: false, recurrence: { freq: 'DAILY', interval: 1, until: '2026-12-04' } });
  });

  it('keeps only the occurrences before the cut for a counted rule', () => {
    const cut = truncateSeries(series(weeklyTue(10)), '2026-12-15');
    expect(cut.empty).toBe(false);
    expect(cut.recurrence?.count).toBe(2);
  });

  it('reports empty when nothing comes before the cut', () => {
    expect(truncateSeries(series(weeklyTue()), '2026-12-01').empty).toBe(true);
  });
});

describe('starting a new series from an occurrence', () => {
  it('carries the remaining count forward', () => {
    expect(followOnRecurrence(series(weeklyTue(10)), '2026-12-15')?.count).toBe(8);
  });

  it('returns null when the count is already used up', () => {
    expect(followOnRecurrence(series(weeklyTue(2)), '2026-12-15')).toBeNull();
  });

  it('keeps an open-ended rule as it is', () => {
    expect(followOnRecurrence(series(weeklyTue()), '2026-12-15')).toEqual(weeklyTue());
  });

  it('returns null for a non-repeating event', () => {
    expect(followOnRecurrence(series(null), '2026-12-15')).toBeNull();
  });
});
