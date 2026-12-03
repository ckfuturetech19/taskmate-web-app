import { describe, expect, it } from 'vitest';
import { GUIDE_GROUPS, GUIDE_LESSONS, GUIDE_TOTAL, guideProgress } from './setupGuide';

describe('setup guide', () => {
  it('has 25 lessons in the spec groups: 1, 8, 4, 6, 4, 2', () => {
    expect(GUIDE_TOTAL).toBe(25);
    const count = (g: string) => GUIDE_LESSONS.filter((l) => l.group === g).length;
    expect([count('Start here'), count('Try it'), count('Basics'), count('Organization'), count('Collaboration'), count('Reporting')]).toEqual([1, 8, 4, 6, 4, 2]);
    expect(GUIDE_GROUPS).toHaveLength(6);
  });
  it('lesson ids are unique', () => {
    expect(new Set(GUIDE_LESSONS.map((l) => l.id)).size).toBe(25);
  });
});

describe('guideProgress', () => {
  it('starts at zero', () => {
    expect(guideProgress([])).toEqual({ done: 0, total: 25, percent: 0, points: 0 });
  });
  it('one lesson is 4% and 20 points', () => {
    expect(guideProgress(['l01'])).toEqual({ done: 1, total: 25, percent: 4, points: 20 });
  });
  it('ignores unknown ids and counts repeats once', () => {
    expect(guideProgress(['l01', 'l01', 'nope']).done).toBe(1);
  });
  it('all lessons is 100% and the full 500 points', () => {
    const all = GUIDE_LESSONS.map((l) => l.id);
    expect(guideProgress(all)).toEqual({ done: 25, total: 25, percent: 100, points: 500 });
  });
});
