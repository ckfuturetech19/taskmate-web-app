import { describe, expect, it } from 'vitest';
import { clampGoal, completionsByDay, dayKey, dayPoints, lastDays, POINTS_GOAL_BONUS, POINTS_PER_TASK, streakDays, summarizeProductivity } from './productivity';

// Local time throughout, so the tests read the same in any time zone.
const now = new Date(2026, 11, 3, 12, 0);
/** A completion time `daysAgo` local days before today, at the given hour. */
const at = (daysAgo: number, hour = 9) => new Date(2026, 11, 3 - daysAgo, hour, 0).toISOString();
const dayAgo = (n: number) => dayKey(new Date(2026, 11, 3 - n));

describe('clampGoal', () => {
  it('falls back to the default for missing or non-numeric values', () => {
    expect(clampGoal(undefined)).toBe(5);
    expect(clampGoal('seven')).toBe(5);
    expect(clampGoal(Number.NaN)).toBe(5);
  });

  it('keeps the goal between 1 and 50 and rounds it', () => {
    expect(clampGoal(0)).toBe(1);
    expect(clampGoal(99)).toBe(50);
    expect(clampGoal(4.6)).toBe(5);
    expect(clampGoal(12)).toBe(12);
  });
});

describe('completionsByDay', () => {
  it('counts only finished personal tasks, on the day they were finished', () => {
    const counts = completionsByDay(
      [
        { isCompleted: true, lastCompletedDate: at(0, 9) },
        { isCompleted: true, lastCompletedDate: at(0, 20) },
        { isCompleted: true, lastCompletedDate: at(2) },
        { isCompleted: false, lastCompletedDate: at(1) }, // reopened or never finished
        { isCompleted: true, groupId: 'team-1', lastCompletedDate: at(0) }, // team tasks are not personal
        { isCompleted: true, lastCompletedDate: at(200) }, // outside the history window
        { isCompleted: true, lastCompletedDate: 'not a date' },
        { isCompleted: true }, // no completion time
      ],
      now,
    );
    expect(counts.get(dayAgo(0))).toBe(2);
    expect(counts.get(dayAgo(2))).toBe(1);
    expect(counts.size).toBe(2);
  });
});

describe('dayPoints', () => {
  it('gives points per task and a bonus only once the goal is reached', () => {
    expect(dayPoints(0, 5)).toBe(0);
    expect(dayPoints(3, 5)).toBe(3 * POINTS_PER_TASK);
    expect(dayPoints(5, 5)).toBe(5 * POINTS_PER_TASK + POINTS_GOAL_BONUS);
    expect(dayPoints(6, 5)).toBe(6 * POINTS_PER_TASK + POINTS_GOAL_BONUS);
  });
});

describe('streakDays', () => {
  it('counts consecutive goal days back from today', () => {
    const counts = new Map([[dayAgo(0), 5], [dayAgo(1), 6], [dayAgo(2), 5], [dayAgo(3), 4]]);
    expect(streakDays(counts, 5, now)).toBe(3);
  });

  it('does not break the streak while today is still in progress', () => {
    const counts = new Map([[dayAgo(0), 2], [dayAgo(1), 5], [dayAgo(2), 5]]);
    expect(streakDays(counts, 5, now)).toBe(2);
  });

  it('stops at the first day that missed the goal', () => {
    const counts = new Map([[dayAgo(0), 5], [dayAgo(2), 5]]);
    expect(streakDays(counts, 5, now)).toBe(1);
    expect(streakDays(new Map(), 5, now)).toBe(0);
  });
});

describe('lastDays', () => {
  it('returns seven days, oldest first, ending on today', () => {
    const bars = lastDays(new Map([[dayAgo(0), 3], [dayAgo(6), 7]]), 5, now);
    expect(bars).toHaveLength(7);
    expect(bars[0]).toMatchObject({ key: dayAgo(6), count: 7, metGoal: true, isToday: false });
    expect(bars[6]).toMatchObject({ key: dayAgo(0), count: 3, metGoal: false, isToday: true });
    expect(bars[6].points).toBe(3 * POINTS_PER_TASK);
  });
});

describe('summarizeProductivity', () => {
  it('reports today against the goal, with the week and points', () => {
    const counts = new Map([[dayAgo(0), 5], [dayAgo(1), 2]]);
    const s = summarizeProductivity(counts, 5, now);
    expect(s).toMatchObject({ goal: 5, today: 5, metToday: true, percent: 100, streak: 1, weekCompleted: 7, daysMetThisWeek: 1 });
    expect(s.todayPoints).toBe(5 * POINTS_PER_TASK + POINTS_GOAL_BONUS);
    expect(s.totalPoints).toBe(s.todayPoints + 2 * POINTS_PER_TASK);
  });

  it('caps the percent at 100 and clamps a bad goal', () => {
    const s = summarizeProductivity(new Map([[dayAgo(0), 8]]), 0, now);
    expect(s.goal).toBe(1);
    expect(s.percent).toBe(100);
    expect(s.today).toBe(8);
  });
});
