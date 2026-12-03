import { describe, it, expect } from 'vitest';
import { eventFromDoc, eventToDoc, guestEmailKeys, guestResponse, type EventInput, type Guest } from './calendarEvents';
import { dueReminderAlerts, REMINDER_LOOKBACK_MS } from './calendarReminders';

const guest = (email: string, response: Guest['response'] = 'waiting'): Guest => ({ id: email, name: email, email, optional: false, response });

const base: EventInput = {
  calendarId: 'primary',
  title: 'Review',
  description: '',
  location: '',
  videoLink: '',
  allDay: false,
  timeZone: 'Asia/Kolkata',
  endTimeZone: 'Asia/Kolkata',
  startDate: '2026-12-04',
  endDate: '2026-12-04',
  startMinutes: 10 * 60,
  endMinutes: 11 * 60,
  recurrence: null,
  color: null,
  busy: 'busy',
  visibility: 'default',
  reminders: [{ method: 'notification', minutes: 30 }],
  guests: [guest('Ana@Example.com'), guest('bo@example.com')],
  guestPermissions: { modify: false, invite: true, seeList: true },
};

describe('guest addresses', () => {
  it('stores lower-cased, de-duplicated addresses for the rules to match', () => {
    const doc = eventToDoc({ ...base, guests: [guest('Ana@Example.com'), guest(' ana@example.com '), guest('bo@example.com')] });
    expect(doc.guestEmails).toEqual(['ana@example.com', 'bo@example.com']);
    expect(guestEmailKeys(base.guests)).toEqual(['ana@example.com', 'bo@example.com']);
  });
});

describe('guest replies', () => {
  const stored = (rsvps: unknown) => eventFromDoc('e1', { ...eventToDoc(base), rsvps, version: 1 });

  it('prefers the reply the guest wrote over the stored response', () => {
    const ev = stored({ 'ana@example.com': 'yes' });
    expect(guestResponse(ev, 'ANA@example.com')).toBe('yes');
    expect(guestResponse(ev, 'bo@example.com')).toBe('waiting');
  });

  it('ignores unknown reply values instead of trusting them', () => {
    const ev = stored({ 'bo@example.com': 'definitely' });
    expect(ev.rsvps).toEqual({});
    expect(guestResponse(ev, 'bo@example.com')).toBe('waiting');
  });

  it('keeps replies across an owner edit, because they live in their own map', () => {
    const ev = stored({ 'bo@example.com': 'no' });
    const edited = eventToDoc({ ...base, title: 'Renamed' });
    expect(edited).not.toHaveProperty('rsvps');
    expect(guestResponse(ev, 'bo@example.com')).toBe('no');
  });
});

describe('reminder alerts', () => {
  const occ = (startMs: number, reminders = base.reminders, access?: 'owner' | 'guest') =>
    ({
      key: `e1:${startMs}`,
      event: { ...eventFromDoc('e1', eventToDoc({ ...base, reminders })), id: 'e1', access },
      originalDate: '2026-12-04',
      start: new Date(startMs),
      end: new Date(startMs + 3_600_000),
      allDay: false,
      startDate: '2026-12-04',
      endDate: '2026-12-04',
      title: 'Review',
      moved: false,
      recurring: false,
    }) as never;

  const start = Date.UTC(2026, 11, 4, 4, 30);

  it('fires once when a notification reminder comes due', () => {
    const items = [occ(start)];
    const first = dueReminderAlerts(items, start - 30 * 60_000 + 1000, new Set());
    expect(first.alerts).toHaveLength(1);
    const again = dueReminderAlerts(items, start - 20 * 60_000, first.fired);
    expect(again.alerts).toHaveLength(0);
  });

  it('records but does not show a reminder that came due long ago', () => {
    const late = dueReminderAlerts([occ(start)], start - 30 * 60_000 + REMINDER_LOOKBACK_MS + 60_000, new Set());
    expect(late.alerts).toHaveLength(0);
    expect(late.fired.size).toBe(1);
  });

  it('skips email reminders and invitations, which are not alerts on this device', () => {
    const emailOnly = occ(start, [{ method: 'email', minutes: 30 }]);
    expect(dueReminderAlerts([emailOnly], start - 1000, new Set()).alerts).toHaveLength(0);
    const invited = occ(start, base.reminders, 'guest');
    expect(dueReminderAlerts([invited], start - 1000, new Set()).alerts).toHaveLength(0);
  });
});
