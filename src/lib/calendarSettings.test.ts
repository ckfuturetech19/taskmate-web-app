import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from './calendarEvents';
import { DEFAULT_EVENT_DEFAULTS, newDraft, type EventDefaults } from './calendarDraft';
import { DEFAULT_LENGTHS, REMINDER_OFFSETS, isKnownZone } from './calendarPrefs';
import { EMPTY_FILTERS, matchesSearch } from './calendarSearch';

const start = new Date(2027, 0, 1, 9, 0);
const saved: EventDefaults = { durationMinutes: 45, reminderMinutes: null, guestPermissions: { modify: true, invite: false, seeList: true } };

describe('new event defaults', () => {
  it('starts a timed event with the saved length, reminder and guest permissions', () => {
    const d = newDraft(start, { defaults: saved });
    expect(d.endMinutes - d.startMinutes).toBe(45);
    expect(d.reminders).toEqual([]);
    expect(d.guestPermissions).toEqual({ modify: true, invite: false, seeList: true });
  });

  it('keeps the old defaults when nothing is saved', () => {
    const d = newDraft(start);
    expect(d.endMinutes - d.startMinutes).toBe(60);
    expect(d.reminders).toHaveLength(1);
    expect(d.reminders[0].minutes).toBe(30);
    expect(d.guestPermissions).toEqual({ modify: false, invite: true, seeList: true });
    expect(DEFAULT_EVENT_DEFAULTS.durationMinutes).toBe(60);
  });

  it('uses a saved reminder offset', () => {
    const d = newDraft(start, { defaults: { ...saved, reminderMinutes: 120, guestPermissions: saved.guestPermissions } });
    expect(d.reminders[0].minutes).toBe(120);
  });

  it('leaves tasks on their own 30-minute length and reminder', () => {
    const d = newDraft(start, { kind: 'task', defaults: saved });
    expect(d.endMinutes - d.startMinutes).toBe(30);
    expect(d.reminders[0].minutes).toBe(30);
    expect(d.guestPermissions).toEqual({ modify: false, invite: true, seeList: true });
  });

  it('offers only the lengths and reminder offsets the settings list', () => {
    expect(DEFAULT_LENGTHS).toContain(60);
    expect(REMINDER_OFFSETS).toContain(null);
    expect(REMINDER_OFFSETS).toContain(30);
  });
});

describe('time zones', () => {
  it('accepts IANA names and rejects anything else', () => {
    expect(isKnownZone('Asia/Kolkata')).toBe(true);
    expect(isKnownZone('UTC')).toBe(true);
    expect(isKnownZone('Mars/Olympus')).toBe(false);
    expect(isKnownZone('')).toBe(false);
    expect(isKnownZone(5)).toBe(false);
    expect(isKnownZone(null)).toBe(false);
  });
});

describe('search in one calendar', () => {
  const event = (calendarId: string): CalendarEvent =>
    ({ id: 'e', calendarId, title: 'Lunch', description: '', location: '', guests: [], startDate: '2027-01-01', endDate: '2027-01-01', allDay: false }) as unknown as CalendarEvent;
  const ctx = { uid: 'me', isOn: () => true };

  it('matches only the chosen calendar', () => {
    const f = { ...EMPTY_FILTERS, scope: 'one' as const, calendar: 'me/work' };
    expect(matchesSearch(event('work'), f, ctx)).toBe(true);
    expect(matchesSearch(event('home'), f, ctx)).toBe(false);
  });

  it('matches nothing when no calendar is chosen', () => {
    expect(matchesSearch(event('work'), { ...EMPTY_FILTERS, scope: 'one' as const }, ctx)).toBe(false);
  });

  it('tells two accounts’ calendars with the same id apart', () => {
    const shared = { ...event('work'), ownerUid: 'other' } as CalendarEvent;
    const f = { ...EMPTY_FILTERS, scope: 'one' as const, calendar: 'me/work' };
    expect(matchesSearch(shared, f, ctx)).toBe(false);
  });
});
