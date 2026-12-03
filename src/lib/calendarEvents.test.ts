import { describe, it, expect } from 'vitest';
import {
  eventFromDoc,
  eventToDoc,
  exceptionMap,
  expandEvent,
  storageFields,
  validateEvent,
  zonedParts,
  type CalendarEvent,
  type EventException,
  type EventInput,
} from './calendarEvents';

const base: EventInput = {
  calendarId: 'primary',
  title: 'Standup',
  description: '',
  location: '',
  videoLink: '',
  allDay: false,
  timeZone: 'Asia/Kolkata',
  endTimeZone: 'Asia/Kolkata',
  startDate: '2026-12-03',
  endDate: '2026-12-03',
  startMinutes: 9 * 60,
  endMinutes: 9 * 60 + 30,
  recurrence: null,
  color: null,
  busy: 'busy',
  visibility: 'default',
  reminders: [],
  guests: [],
  guestPermissions: { modify: false, invite: true, seeList: true },
};

/** Stores an input and reads it back, the way Firestore would. */
function roundTrip(input: EventInput, id = 'e1'): CalendarEvent {
  const doc = { ...eventToDoc(input), version: 1, creatorId: 'u1', isDeleted: false, deletedAt: null, createdAt: '', updatedAt: '' };
  return eventFromDoc(id, JSON.parse(JSON.stringify(doc)));
}

const utc = (iso: string) => new Date(iso);

describe('validation (rule 4)', () => {
  it('rejects an end before the start on timed events', () => {
    expect(validateEvent({ ...base, endMinutes: 8 * 60 })).not.toBeNull();
  });
  it('accepts a zero-length timed event', () => {
    expect(validateEvent({ ...base, endMinutes: base.startMinutes })).toBeNull();
  });
  it('all-day events need an exclusive end after the start', () => {
    expect(validateEvent({ ...base, allDay: true, endDate: '2026-12-03' })).not.toBeNull();
    expect(validateEvent({ ...base, allDay: true, endDate: '2026-12-04' })).toBeNull();
  });
  it('rejects a wall-clock time inside a spring-forward gap', () => {
    const gap = { ...base, timeZone: 'America/New_York', endTimeZone: 'America/New_York', startDate: '2027-03-14', endDate: '2027-03-14', startMinutes: 150, endMinutes: 200 };
    expect(validateEvent(gap)).toMatch(/daylight saving/);
  });
});

describe('time zones: events round-trip across zones', () => {
  it('a 09:00 Kolkata event is stored in UTC and shows as the previous evening in New York', () => {
    const ev = roundTrip(base);
    expect(ev.startMs).toBe(utc('2026-12-03T03:30:00.000Z').getTime());
    expect(ev.timeZone).toBe('Asia/Kolkata');
    const ny = zonedParts(ev.startMs, 'America/New_York');
    expect([ny.year, ny.month, ny.day, ny.minutes]).toEqual([2026, 12, 2, 22 * 60 + 30]);
  });

  it('the stored timezone wins over the viewer zone when expanding', () => {
    const ev = roundTrip(base);
    const occ = expandEvent(ev, utc('2026-12-02T00:00:00Z'), utc('2026-12-05T00:00:00Z'));
    expect(occ).toHaveLength(1);
    expect(occ[0].start.toISOString()).toBe('2026-12-03T03:30:00.000Z');
    expect(occ[0].end.toISOString()).toBe('2026-12-03T04:00:00.000Z');
  });
});

describe('daylight saving (rule 3): recurring clock times stay put', () => {
  it('a weekly 09:30 New York series keeps 09:30 local on both sides of the March 2027 change', () => {
    const series = roundTrip({
      ...base,
      timeZone: 'America/New_York',
      endTimeZone: 'America/New_York',
      startDate: '2027-03-08',
      endDate: '2027-03-08',
      startMinutes: 9 * 60 + 30,
      endMinutes: 10 * 60,
      recurrence: { freq: 'WEEKLY', interval: 1 },
      visibility: 'default',
    });
    const occ = expandEvent(series, utc('2027-03-01T00:00:00Z'), utc('2027-03-29T00:00:00Z'));
    expect(occ.map((o) => o.startDate)).toEqual(['2027-03-08', '2027-03-15', '2027-03-22']);
    for (const o of occ) {
      expect(zonedParts(o.start.getTime(), 'America/New_York').minutes).toBe(9 * 60 + 30);
    }
    // New York starts daylight time on 14 March 2027, so the instant moves by an hour between these two.
    expect(occ[0].start.toISOString()).toBe('2027-03-08T14:30:00.000Z'); // EST, UTC-5
    expect(occ[1].start.toISOString()).toBe('2027-03-15T13:30:00.000Z'); // EDT, UTC-4
  });
});

describe('all-day events (rule 2)', () => {
  it('a one-day event on Dec 3 shows only on Dec 3', () => {
    const ev = roundTrip({ ...base, allDay: true, startDate: '2026-12-03', endDate: '2026-12-04' });
    const dec3 = expandEvent(ev, new Date(2026, 11, 3), new Date(2026, 11, 4));
    const dec4 = expandEvent(ev, new Date(2026, 11, 4), new Date(2026, 11, 5));
    expect(dec3).toHaveLength(1);
    expect(dec3[0].allDay).toBe(true);
    expect(dec4).toHaveLength(0);
  });

  it('stores plain dates with no time zone shift', () => {
    const f = storageFields({ ...base, allDay: true, timeZone: 'America/Los_Angeles', startDate: '2026-12-03', endDate: '2026-12-04' });
    expect(f.startMs).toBe(Date.UTC(2026, 11, 3));
    expect(f.endMs).toBe(Date.UTC(2026, 11, 4));
  });
});

describe('recurrence and exceptions (rules 1 and 4)', () => {
  it('a series with a count stops after that many occurrences', () => {
    const ev = roundTrip({ ...base, startDate: '2026-12-01', endDate: '2026-12-01', recurrence: { freq: 'DAILY', interval: 1, count: 3 } });
    const occ = expandEvent(ev, utc('2026-11-30T00:00:00Z'), utc('2026-12-31T00:00:00Z'));
    expect(occ.map((o) => o.startDate)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });

  it('a cancelled occurrence is removed and the rest of the series is kept', () => {
    const ev = roundTrip({ ...base, startDate: '2026-12-01', endDate: '2026-12-01', recurrence: { freq: 'DAILY', interval: 1 } });
    const ex = exceptionMap([{ originalDate: '2026-12-02', cancelled: true }]);
    const occ = expandEvent(ev, utc('2026-12-01T00:00:00Z'), utc('2026-12-04T00:00:00Z'), ex);
    expect(occ.map((o) => o.startDate)).toEqual(['2026-12-01', '2026-12-03']);
  });

  it('a moved occurrence keeps its original key and shows on the new day', () => {
    const ev = roundTrip({ ...base, startDate: '2026-12-01', endDate: '2026-12-01', recurrence: { freq: 'WEEKLY', interval: 1 } });
    const moved: EventException = { originalDate: '2026-12-08', cancelled: false, startDate: '2026-12-10' };
    const occ = expandEvent(ev, utc('2026-12-07T00:00:00Z'), utc('2026-12-12T00:00:00Z'), exceptionMap([moved]));
    expect(occ.map((o) => o.startDate)).toEqual(['2026-12-10']);
    expect(occ[0].originalDate).toBe('2026-12-08');
    expect(occ[0].moved).toBe(true);
  });

  it('an event is never expanded once it is in the trash', () => {
    const ev = { ...roundTrip(base), isDeleted: true };
    expect(expandEvent(ev, utc('2026-12-01T00:00:00Z'), utc('2026-12-31T00:00:00Z'))).toHaveLength(0);
  });
});
