import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from './calendarEvents';
import { EMPTY_FILTERS, groupByDay, matchesSearch, sortResults, type SearchFilters } from './calendarSearch';

const base = (over: Partial<CalendarEvent>): CalendarEvent =>
  ({
    id: 'e',
    calendarId: 'primary',
    title: 'Planning',
    description: '',
    location: '',
    videoLink: '',
    allDay: false,
    timeZone: 'UTC',
    startDate: '2026-12-10',
    endDate: '2026-12-10',
    startMinutes: 540,
    endMinutes: 600,
    startMs: Date.UTC(2026, 11, 10, 9),
    endMs: Date.UTC(2026, 11, 10, 10),
    color: null,
    busy: 'busy',
    visibility: 'default',
    reminders: [],
    guests: [],
    exceptions: {},
    version: 1,
    creatorId: 'u1',
    isDeleted: false,
    deletedAt: null,
    createdAt: '',
    updatedAt: '',
    isRecurring: false,
    rsvps: {},
    ...over,
  }) as unknown as CalendarEvent;

const ctx = { uid: 'me', isOn: (_owner: string, cal: string) => cal !== 'hidden' };
const f = (over: Partial<SearchFilters>): SearchFilters => ({ ...EMPTY_FILTERS, ...over });

describe('matchesSearch', () => {
  it('matches the title or details for What', () => {
    expect(matchesSearch(base({ title: 'Dentist' }), f({ what: 'dent' }), ctx)).toBe(true);
    expect(matchesSearch(base({ description: 'bring the dentist card' }), f({ what: 'DENTIST' }), ctx)).toBe(true);
    expect(matchesSearch(base({ title: 'Gym' }), f({ what: 'dentist' }), ctx)).toBe(false);
  });

  it('matches Where against the location only', () => {
    expect(matchesSearch(base({ location: 'Room 4B' }), f({ where: 'room 4' }), ctx)).toBe(true);
    expect(matchesSearch(base({ title: 'Room 4' }), f({ where: 'room 4' }), ctx)).toBe(false);
  });

  it('matches Who against guest name or email', () => {
    const ev = base({ guests: [{ name: 'Asha Rao', email: 'asha@example.com', response: 'yes' } as never] });
    expect(matchesSearch(ev, f({ who: 'asha' }), ctx)).toBe(true);
    expect(matchesSearch(ev, f({ who: 'example.com' }), ctx)).toBe(true);
    expect(matchesSearch(ev, f({ who: 'bob' }), ctx)).toBe(false);
  });

  it('leaves out events that contain the Doesn\'t have words', () => {
    expect(matchesSearch(base({ title: 'Standup' }), f({ without: 'standup' }), ctx)).toBe(false);
    expect(matchesSearch(base({ title: 'Planning' }), f({ without: 'standup' }), ctx)).toBe(true);
  });

  it('applies the From and To dates inclusively by start day', () => {
    const ev = base({ startDate: '2026-12-10' });
    expect(matchesSearch(ev, f({ from: '2026-12-10', to: '2026-12-10' }), ctx)).toBe(true);
    expect(matchesSearch(ev, f({ from: '2026-12-11' }), ctx)).toBe(false);
    expect(matchesSearch(ev, f({ to: '2026-12-09' }), ctx)).toBe(false);
  });

  it('filters by scope: active, mine, others', () => {
    const hidden = base({ calendarId: 'hidden' });
    expect(matchesSearch(hidden, f({ scope: 'active' }), ctx)).toBe(false);
    expect(matchesSearch(hidden, f({ scope: 'all' }), ctx)).toBe(true);
    const shared = base({ ownerUid: 'other' });
    expect(matchesSearch(shared, f({ scope: 'mine' }), ctx)).toBe(false);
    expect(matchesSearch(shared, f({ scope: 'others' }), ctx)).toBe(true);
    expect(matchesSearch(base({}), f({ scope: 'others' }), ctx)).toBe(false);
  });
});

describe('sortResults and groupByDay', () => {
  it('orders by start and groups by start day', () => {
    const a = base({ id: 'a', title: 'B', startDate: '2026-12-11', startMs: Date.UTC(2026, 11, 11, 9) });
    const b = base({ id: 'b', title: 'A', startDate: '2026-12-10', startMs: Date.UTC(2026, 11, 10, 15) });
    const c = base({ id: 'c', title: 'C', startDate: '2026-12-10', startMs: Date.UTC(2026, 11, 10, 9) });
    const days = groupByDay(sortResults([a, b, c]));
    expect(days.map((d) => d.day)).toEqual(['2026-12-10', '2026-12-11']);
    expect(days[0].events.map((e) => e.id)).toEqual(['c', 'b']);
  });
});
