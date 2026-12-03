import { describe, expect, it } from 'vitest';
import { weekFrom } from './upcomingWeek';

// Local time throughout, so the tests read the same in any time zone.
const now = new Date(2026, 11, 3, 15, 30); // Thu 3 Dec 2026, afternoon
const at = (dayOffset: number, hour: number) => new Date(2026, 11, 3 + dayOffset, hour, 0).toISOString();

describe('weekFrom', () => {
  it('returns seven days starting today', () => {
    const week = weekFrom([], now);
    expect(week).toHaveLength(7);
    expect(week[0].isToday).toBe(true);
    expect(week[0].date.getDate()).toBe(3);
    expect(week[6].date.getDate()).toBe(9);
    expect(week.slice(1).every((d) => !d.isToday)).toBe(true);
  });

  it('puts each task under its own day, earliest first', () => {
    const tasks = [
      { title: 'late today', dueDate: at(0, 18) },
      { title: 'early today', dueDate: at(0, 8) },
      { title: 'tomorrow', dueDate: at(1, 9) },
    ];
    const week = weekFrom(tasks, now);
    expect(week[0].due.map((t) => t.title)).toEqual(['early today', 'late today']);
    expect(week[1].due.map((t) => t.title)).toEqual(['tomorrow']);
    expect(week[2].due).toEqual([]);
  });

  it('leaves out completed, overdue, far-away and undated tasks', () => {
    const tasks = [
      { title: 'done', dueDate: at(0, 9), isCompleted: true },
      { title: 'overdue', dueDate: at(-2, 9) },
      { title: 'far away', dueDate: at(12, 9) },
      { title: 'no date' },
      { title: 'bad date', dueDate: 'not a date' },
    ];
    const week = weekFrom(tasks, now);
    expect(week.flatMap((d) => d.due)).toEqual([]);
  });
});
