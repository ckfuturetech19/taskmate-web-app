import { describe, expect, it } from 'vitest';
import type { BookedSpan, BookingRules } from '@/types/booking';
import { BOOKING_DEFAULTS } from '@/types/booking';
import { localDayKey, makeSlug, openSlots, slotId, toMinutes, validateRules } from './bookingSlots';

// 7 Dec 2026 is a Monday (weekday 1).
const monday = (h: number, m = 0, day = 7) => new Date(2026, 11, day, h, m).getTime();

const rules = (over: Partial<BookingRules> = {}): BookingRules => ({
  ...BOOKING_DEFAULTS,
  durationMinutes: 60,
  bufferMinutes: 30,
  minNoticeHours: 0,
  windowDays: 7,
  dailyMax: 4,
  availability: [{ day: 1, start: '09:00', end: '12:00' }],
  closedDates: [],
  ...over,
});

const span = (startMs: number, endMs: number, status: BookedSpan['status'] = 'confirmed'): BookedSpan => ({
  startMs,
  endMs,
  status,
  dayKey: localDayKey(new Date(startMs)),
});

const starts = (list: Array<{ startMs: number }>) => list.map((s) => new Date(s.startMs).getHours() * 60 + new Date(s.startMs).getMinutes());

describe('booking slots', () => {
  it('spaces slots by duration plus buffer inside each block', () => {
    // 9-12 with 60 min slots and 30 min buffers: 9:00 and 10:30 fit, 12:00 does not.
    const slots = openSlots(rules(), new Date(2026, 11, 6, 0, 0), []);
    expect(starts(slots)).toEqual([9 * 60, 10 * 60 + 30]);
    expect(slots.every((s) => s.dayKey === '2026-12-07')).toBe(true);
  });

  it('respects minimum notice measured from now', () => {
    // 08:00 with four hours notice: nothing before 12:00 on Monday; next Monday is 14 days out.
    expect(openSlots(rules({ minNoticeHours: 4, windowDays: 7 }), new Date(2026, 11, 7, 8, 0), [])).toEqual([]);
    const later = openSlots(rules({ minNoticeHours: 4, windowDays: 14 }), new Date(2026, 11, 7, 8, 0), []);
    expect(later.map((s) => localDayKey(new Date(s.startMs)))).toEqual(['2026-12-14', '2026-12-14']);
  });

  it('keeps the buffer around confirmed bookings', () => {
    // A 9:00-10:00 booking blocks 9:00; 10:30 is exactly one buffer after it, so it stays open.
    const booked = [span(monday(9), monday(10))];
    expect(starts(openSlots(rules(), new Date(2026, 11, 6), booked))).toEqual([10 * 60 + 30]);
    // A 10:30-11:30 booking leaves 9:00 open (its end plus buffer is 10:00 on the other side).
    const later = [span(monday(10, 30), monday(11, 30))];
    expect(starts(openSlots(rules(), new Date(2026, 11, 6), later))).toEqual([9 * 60]);
  });

  it('ignores cancelled bookings', () => {
    const booked = [span(monday(9), monday(10), 'cancelled')];
    expect(starts(openSlots(rules(), new Date(2026, 11, 6), booked))).toEqual([9 * 60, 10 * 60 + 30]);
  });

  it('stops at the daily maximum', () => {
    const slots = openSlots(rules({ dailyMax: 1 }), new Date(2026, 11, 6), []);
    expect(slots).toHaveLength(1);
  });

  it('skips closed dates and dates outside the window', () => {
    expect(openSlots(rules({ closedDates: ['2026-12-07'] }), new Date(2026, 11, 6), [])).toEqual([]);
    // Window of 0.5 days from Sunday midnight cannot reach Monday morning.
    expect(openSlots(rules({ windowDays: 1 }), new Date(2026, 11, 6, 0, 0), [])).toEqual([]);
  });

  it('builds a stable slot id and readable slugs', () => {
    expect(slotId('team-sync-abc123', 1000)).toBe('team-sync-abc123_1000');
    expect(makeSlug('Team Sync: 1:1!', () => 0)).toBe('team-sync-1-1-000000');
    expect(makeSlug('   ', () => 0)).toBe('booking-000000');
  });

  it('parses clock times strictly', () => {
    expect(toMinutes('09:30')).toBe(570);
    expect(Number.isNaN(toMinutes('24:00'))).toBe(true);
    expect(Number.isNaN(toMinutes('9:30'))).toBe(true);
  });

  it('validates schedule settings', () => {
    expect(validateRules(rules())).toBeNull();
    expect(validateRules(rules({ durationMinutes: 25 }))).toMatch(/duration/i);
    expect(validateRules(rules({ windowDays: 61 }))).toMatch(/1 to 60/);
    expect(validateRules(rules({ availability: [{ day: 1, start: '12:00', end: '09:00' }] }))).toMatch(/end time/);
    expect(validateRules(rules({ closedDates: ['25/12/2026'] }))).toMatch(/Closed dates/);
  });
});
