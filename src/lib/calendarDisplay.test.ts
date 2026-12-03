import { describe, expect, it } from 'vitest';
import { hourCycle, timeLabel } from './calendarItems';
import { DEFAULT_PREFS, HOUR_PX_BY_DENSITY, displayFromPrefs } from './calendarPrefs';
import { startOfWeek, visibleRange, weekNumber, weekdayHeaders } from './calendarUtils';

describe('week start', () => {
  // Wed 2 Dec 2026.
  const wed = new Date(2026, 11, 2);

  it('keeps Sunday as the default first day', () => {
    const s = startOfWeek(wed);
    expect(s.getDay()).toBe(0);
    expect(s.getDate()).toBe(29); // Sun 29 Nov 2026
  });

  it('starts the week on Monday or Saturday when asked', () => {
    const mon = startOfWeek(wed, 1);
    expect(mon.getDay()).toBe(1);
    expect(mon.getMonth()).toBe(10);
    expect(mon.getDate()).toBe(30); // Mon 30 Nov 2026
    const sat = startOfWeek(wed, 6);
    expect(sat.getDay()).toBe(6);
    expect(sat.getDate()).toBe(28); // Sat 28 Nov 2026
  });

  it('orders week and month grids from the chosen first day', () => {
    const week = visibleRange('week', wed, undefined, undefined, 1);
    expect(week.days).toHaveLength(7);
    expect(week.days[0].getDay()).toBe(1);
    expect(week.days[6].getDay()).toBe(0);

    const month = visibleRange('month', new Date(2026, 11, 15), undefined, undefined, 1);
    expect(month.days).toHaveLength(42);
    expect(month.days[0].getDay()).toBe(1);
  });

  it('lists weekday headers from the chosen first day', () => {
    expect(weekdayHeaders(1)).toHaveLength(7);
    // The first header is the chosen first day: Monday in this case.
    expect(weekdayHeaders(1)[0]).toBe(new Date(2026, 0, 5).toLocaleString(undefined, { weekday: 'narrow' }));
  });
});

describe('weekNumber', () => {
  it('makes the week holding 1 January week 1 (Sunday start)', () => {
    expect(weekNumber(new Date(2026, 0, 1))).toBe(1); // Thu 1 Jan 2026, in the week from Sun 28 Dec
    expect(weekNumber(new Date(2026, 0, 4))).toBe(2); // Sun 4 Jan 2026 starts week 2
  });

  it('counts Monday-start weeks the same way', () => {
    expect(weekNumber(new Date(2026, 0, 1), 1)).toBe(1);
    expect(weekNumber(new Date(2026, 0, 5), 1)).toBe(2);
  });

  it('numbers late December correctly, and treats a week holding next 1 January as week 1', () => {
    expect(weekNumber(new Date(2026, 11, 20))).toBe(52); // Sun 20 Dec 2026
    expect(weekNumber(new Date(2026, 11, 28))).toBe(1); // Mon 28 Dec 2026 is in the week holding Fri 1 Jan 2027
  });
});

describe('clock format', () => {
  const afternoon = new Date(2026, 11, 3, 14, 5);

  it('follows the device when undefined, and forces 12- or 24-hour when set', () => {
    expect(hourCycle(undefined)).toBeUndefined();
    expect(hourCycle(true)).toBe('h12');
    expect(hourCycle(false)).toBe('h23');
    expect(timeLabel(afternoon, false)).toMatch(/14:05/);
    expect(timeLabel(afternoon, true)).toMatch(/2:05\s?PM/i);
  });
});

describe('display settings', () => {
  it('maps the saved preferences to the views', () => {
    const d = displayFromPrefs(DEFAULT_PREFS);
    expect(d).toMatchObject({ weekStart: 0, hour12: undefined, weekNumbers: false, dimPast: false, shortEventsAs30: false, hourPx: 40, colourSet: 'white' });
  });

  it('maps time format, density and colour set', () => {
    expect(displayFromPrefs({ ...DEFAULT_PREFS, timeFormat: '24' }).hour12).toBe(false);
    expect(displayFromPrefs({ ...DEFAULT_PREFS, timeFormat: '12' }).hour12).toBe(true);
    expect(displayFromPrefs({ ...DEFAULT_PREFS, density: 'compact' }).hourPx).toBe(HOUR_PX_BY_DENSITY.compact);
    expect(displayFromPrefs({ ...DEFAULT_PREFS, density: 'comfortable' }).hourPx).toBe(HOUR_PX_BY_DENSITY.comfortable);
    expect(displayFromPrefs({ ...DEFAULT_PREFS, colourSet: 'black' }).colourSet).toBe('black');
  });
});
