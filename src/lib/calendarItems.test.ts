import { describe, expect, it } from 'vitest';
import type { GoogleMirrorEvent } from '@/data/googleCalendar';
import { buildItems, GOOGLE_COLOR, HOLIDAY_COLOR } from './calendarItems';

const holiday: GoogleMirrorEvent = {
  id: 'holiday_abc',
  title: 'Diwali',
  description: null,
  location: null,
  startMs: Date.UTC(2026, 10, 8),
  endMs: Date.UTC(2026, 10, 9),
  allDay: true,
  htmlLink: null,
  holiday: true,
};

const ownEvent: GoogleMirrorEvent = {
  id: 'g1',
  title: 'Dentist',
  description: null,
  location: null,
  startMs: Date.UTC(2026, 10, 8, 10),
  endMs: Date.UTC(2026, 10, 8, 11),
  allDay: false,
  htmlLink: null,
};

describe('buildItems: mirrored Google events', () => {
  it('colours public holidays apart from the signed-in user’s own Google events', () => {
    const items = buildItems([], [holiday, ownEvent]);
    expect(items.find((i) => i.google?.id === 'holiday_abc')?.color).toBe(HOLIDAY_COLOR);
    expect(items.find((i) => i.google?.id === 'g1')?.color).toBe(GOOGLE_COLOR);
  });

  it('keeps holidays as all-day items', () => {
    const item = buildItems([], [holiday]).find((i) => i.google?.id === 'holiday_abc');
    expect(item?.allDay).toBe(true);
    expect(item?.kind).toBe('google');
  });
});
