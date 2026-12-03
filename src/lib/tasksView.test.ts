import { describe, expect, it } from 'vitest';
import type { Task } from '@/types/task';
import { DEFAULT_LIST_ID, dueLabel, inView, isOldCompleted, listIdOf, quickDue, sortTasks } from './tasksView';

const base = (over: Partial<Task> & { title: string }): Task => ({ createdAt: '2026-12-01T10:00:00.000Z', ...over }) as Task;

describe('task views', () => {
  it('a task without listId belongs to the default list', () => {
    expect(listIdOf({})).toBe(DEFAULT_LIST_ID);
    expect(listIdOf({ listId: 'work' })).toBe('work');
  });

  it('filters by all, starred and list', () => {
    const star = base({ title: 'a', starred: true, listId: 'work' });
    const plain = base({ title: 'b' });
    expect(inView(star, { kind: 'all' })).toBe(true);
    expect(inView(plain, { kind: 'starred' })).toBe(false);
    expect(inView(star, { kind: 'starred' })).toBe(true);
    expect(inView(plain, { kind: 'list', listId: DEFAULT_LIST_ID })).toBe(true);
    expect(inView(star, { kind: 'list', listId: DEFAULT_LIST_ID })).toBe(false);
  });

  it('sorts by my order, date, title and starred', () => {
    const a = base({ title: 'Banana', position: 2, dueDate: '2026-12-09T09:00:00.000Z' });
    const b = base({ title: 'Apple', position: 1 });
    const c = base({ title: 'Cherry', position: 3, dueDate: '2026-12-05T09:00:00.000Z', starred: true, updatedAt: '2026-12-02T00:00:00.000Z' });
    expect(sortTasks([a, b, c], 'order').map((t) => t.title)).toEqual(['Apple', 'Banana', 'Cherry']);
    // Undated tasks go last for date sorts.
    expect(sortTasks([b, a, c], 'date').map((t) => t.title)).toEqual(['Cherry', 'Banana', 'Apple']);
    expect(sortTasks([a, b, c], 'title').map((t) => t.title)).toEqual(['Apple', 'Banana', 'Cherry']);
    expect(sortTasks([a, b, c], 'starred')[0].title).toBe('Cherry');
  });

  it('deadline falls back to the due date when no deadline is set', () => {
    const early = base({ title: 'early', dueDate: '2026-12-02T09:00:00.000Z' });
    const late = base({ title: 'late', deadline: '2026-12-20T09:00:00.000Z' });
    expect(sortTasks([late, early], 'deadline').map((t) => t.title)).toEqual(['early', 'late']);
  });

  it('quick dates are 9:00 local time on the day offset', () => {
    const now = new Date(2026, 11, 3, 15, 30);
    const today = new Date(quickDue(0, now));
    const tomorrow = new Date(quickDue(1, now));
    expect([today.getHours(), today.getMinutes(), today.getDate()]).toEqual([9, 0, 3]);
    expect(tomorrow.getDate()).toBe(4);
    expect(dueLabel(quickDue(0, now), now)).toMatch(/^Today · /);
    expect(dueLabel(quickDue(1, now), now)).toMatch(/^Tomorrow · /);
    expect(dueLabel(undefined, now)).toBeNull();
  });

  it('only completed tasks older than 30 days are clean-up candidates', () => {
    const now = new Date('2026-12-03T12:00:00.000Z');
    expect(isOldCompleted(base({ title: 'old', isCompleted: true, lastCompleted: '2026-10-01T00:00:00.000Z' }), now)).toBe(true);
    expect(isOldCompleted(base({ title: 'recent', isCompleted: true, lastCompleted: '2026-11-25T00:00:00.000Z' }), now)).toBe(false);
    expect(isOldCompleted(base({ title: 'open', isCompleted: false, lastCompleted: '2026-10-01T00:00:00.000Z' }), now)).toBe(false);
  });
});
