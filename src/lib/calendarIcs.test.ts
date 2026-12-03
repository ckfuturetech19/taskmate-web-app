import { describe, it, expect } from 'vitest';
import { eventFromDoc, eventToDoc, type CalendarEvent, type EventInput } from './calendarEvents';
import { calendarToIcs, exceptionsForMaster, parseGoogleCsv, parseIcs } from './calendarIcs';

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
function stored(input: EventInput, id = 'e1'): CalendarEvent {
  const doc = { ...eventToDoc(input), version: 1, creatorId: 'u1', isDeleted: false, deletedAt: null, createdAt: '', updatedAt: '' };
  return eventFromDoc(id, JSON.parse(JSON.stringify(doc)));
}

const lines = (ics: string) => ics.split(/\r?\n/);

describe('calendarToIcs and parseIcs round trip', () => {
  it('keeps the title, including commas, semicolons, backslashes and newlines', () => {
    const title = 'Plan, review; a\\b\nsecond line';
    const ics = calendarToIcs('Work', [stored({ ...base, title })]);
    const parsed = parseIcs(ics, 'Asia/Kolkata');
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0].input.title).toBe(title);
  });

  it('folds long lines to 75 octets or fewer and still reads them back', () => {
    const location = 'L'.repeat(200);
    const ics = calendarToIcs('Work', [stored({ ...base, location })]);
    for (const line of lines(ics)) expect(line.length).toBeLessThanOrEqual(75);
    expect(parseIcs(ics, 'Asia/Kolkata').events[0].input.location).toBe(location);
  });

  it('keeps the event zone and wall-clock times', () => {
    const ics = calendarToIcs('Work', [stored(base)]);
    const [ev] = parseIcs(ics, 'UTC').events;
    expect(ev.input.timeZone).toBe('Asia/Kolkata');
    expect(ev.input.startDate).toBe('2026-12-03');
    expect(ev.input.startMinutes).toBe(540);
    expect(ev.input.endMinutes).toBe(570);
  });
});

describe('parseIcs', () => {
  it('reads all-day dates as an all-day event', () => {
    const text = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:day-1',
      'DTSTART;VALUE=DATE:20261203',
      'DTEND;VALUE=DATE:20261204',
      'SUMMARY:Holiday',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const [ev] = parseIcs(text, 'UTC').events;
    expect(ev.input.allDay).toBe(true);
    expect(ev.input.startDate).toBe('2026-12-03');
    expect(ev.input.title).toBe('Holiday');
  });

  it('keeps the series, its cancelled dates and moved occurrences', () => {
    const text = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:series-1',
      'DTSTART;TZID=Asia/Kolkata:20261201T090000',
      'DTEND;TZID=Asia/Kolkata:20261201T093000',
      'RRULE:FREQ=DAILY;COUNT=5',
      'EXDATE;TZID=Asia/Kolkata:20261203T090000',
      'SUMMARY:Standup',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:series-1',
      'RECURRENCE-ID;TZID=Asia/Kolkata:20261202T090000',
      'DTSTART;TZID=Asia/Kolkata:20261202T100000',
      'DTEND;TZID=Asia/Kolkata:20261202T103000',
      'SUMMARY:Standup moved',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const parsed = parseIcs(text, 'Asia/Kolkata');
    const master = parsed.events.find((e) => e.kind === 'master');
    expect(master).toBeDefined();
    expect(master!.input.recurrence).not.toBeNull();
    expect(master!.exdates).toHaveLength(1);

    const byDate = Object.fromEntries(exceptionsForMaster(master!, parsed.events).map((e) => [e.originalDate, e]));
    expect(byDate['2026-12-03'].cancelled).toBe(true);
    expect(byDate['2026-12-02'].startMinutes).toBe(600);
  });

  it('warns about a rule it cannot keep, instead of dropping the event silently', () => {
    const text = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:x', 'DTSTART;TZID=Asia/Kolkata:20261201T090000', 'RRULE:FREQ=SECONDLY', 'SUMMARY:Ticks', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const parsed = parseIcs(text, 'Asia/Kolkata');
    expect(parsed.warnings.length).toBeGreaterThan(0);
  });
});

describe('parseGoogleCsv', () => {
  it('reads a Google Calendar export row', () => {
    const csv = [
      'Subject,Start Date,Start Time,End Date,End Time,All Day Event,Description,Location,Private',
      'Dentist,12/03/2026,9:00 AM,12/03/2026,10:00 AM,False,Check-up,Clinic,False',
    ].join('\r\n');
    const parsed = parseGoogleCsv(csv, 'Asia/Kolkata');
    expect(parsed.events).toHaveLength(1);
    const ev = parsed.events[0];
    expect(ev.input.title).toBe('Dentist');
    expect(ev.input.startDate).toBe('2026-12-03');
    expect(ev.input.startMinutes).toBe(540);
    expect(ev.input.location).toBe('Clinic');
  });
});
