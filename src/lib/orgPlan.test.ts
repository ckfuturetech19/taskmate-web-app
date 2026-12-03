import { describe, expect, it } from 'vitest';
import { allocationIdOf, budgetStatus, minutesFromHours, mondayOf, shiftWeek, weekDays } from './orgPlan';

describe('weeks run Monday to Sunday', () => {
  it('the week of a date starts on its Monday, including Sundays and Mondays', () => {
    expect(mondayOf(new Date(2026, 11, 3))).toBe('2026-11-30'); // Thursday
    expect(mondayOf(new Date(2026, 11, 6))).toBe('2026-11-30'); // Sunday, still the same week
    expect(mondayOf(new Date(2026, 11, 7))).toBe('2026-12-07'); // Monday, a new week
  });

  it('lists the seven days from Monday to Sunday, across a month end', () => {
    expect(weekDays('2026-11-30')).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
    ]);
  });

  it('moves a week forward and back across a year end', () => {
    expect(shiftWeek('2026-12-28', 1)).toBe('2027-01-04');
    expect(shiftWeek('2027-01-04', -1)).toBe('2026-12-28');
  });
});

describe('allocations', () => {
  it('one id per project, person and week', () => {
    expect(allocationIdOf('p1', 'u1', '2026-11-30')).toBe('p1_u1_2026-11-30');
  });

  it('hours entered become whole minutes; blank, zero and negative entries are zero', () => {
    expect(minutesFromHours('2.5')).toBe(150);
    expect(minutesFromHours('1')).toBe(60);
    expect(minutesFromHours('')).toBe(0);
    expect(minutesFromHours('-3')).toBe(0);
    expect(minutesFromHours('abc')).toBe(0);
  });
});

describe('budgets', () => {
  it('shows what is left after the logged time, and flags a project over its budget', () => {
    expect(budgetStatus(600, 480, 240)).toEqual({ budget: 600, planned: 480, logged: 240, remaining: 360, over: false });
    expect(budgetStatus(600, 0, 660)).toEqual({ budget: 600, planned: 0, logged: 660, remaining: -60, over: true });
  });

  it('without a budget there is nothing left and nothing over', () => {
    expect(budgetStatus(null, 120, 30)).toEqual({ budget: null, planned: 120, logged: 30, remaining: null, over: false });
  });
});
