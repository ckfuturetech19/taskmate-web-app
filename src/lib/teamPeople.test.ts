import { describe, expect, it } from 'vitest';
import type { MemberDoc } from '@/data/groupsRepo';
import type { Task } from '@/types/task';
import { filterTeamTasks, isValidEmail, memberStats } from './teamPeople';

const now = new Date('2026-12-03T12:00:00.000Z');
const member = (userId: string, role: MemberDoc['role'] = 'MEMBER'): MemberDoc => ({ userId, role, joinedAt: '2026-12-01T00:00:00.000Z', displayName: '' });
const task = (over: Partial<Task> & { title: string }): Task => ({ id: over.title, createdAt: '2026-12-01T00:00:00.000Z', ...over } as Task);

describe('invite email check', () => {
  it('accepts a normal address and ignores surrounding spaces', () => {
    expect(isValidEmail('name@company.com')).toBe(true);
    expect(isValidEmail('  name@company.co  ')).toBe(true);
  });
  it('rejects text that is not an address', () => {
    expect(isValidEmail('name')).toBe(false);
    expect(isValidEmail('name@company')).toBe(false);
    expect(isValidEmail('name @company.com')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });
});

describe('member counts', () => {
  it('counts open assigned tasks and the overdue ones', () => {
    const stats = memberStats(
      [member('owner', 'OWNER'), member('ana'), member('ben')],
      [
        task({ title: 'late', groupMembers: ['ana'], dueDate: '2026-12-01T10:00:00.000Z' }),
        task({ title: 'later', assignedToId: 'ana', dueDate: '2026-12-10T10:00:00.000Z' }),
        task({ title: 'both', groupMembers: ['ben'], assignedToId: 'ben', dueDate: '2026-12-01T10:00:00.000Z' }),
        task({ title: 'finished', groupMembers: ['ana'], isCompleted: true, dueDate: '2026-12-01T10:00:00.000Z' }),
        task({ title: 'unassigned' }),
        task({ title: 'stranger', assignedToId: 'nobody' }),
      ],
      now,
    );
    expect(stats.get('ana')).toEqual({ assigned: 2, overdue: 1 });
    expect(stats.get('ben')).toEqual({ assigned: 1, overdue: 1 }); // counted once even when both fields name him
    expect(stats.get('owner')).toEqual({ assigned: 0, overdue: 0 });
    expect(stats.has('nobody')).toBe(false);
  });
});

describe('team task filter', () => {
  const tasks = [
    task({ title: 'Plan the launch' }),
    task({ title: 'Book the room', isCompleted: true }),
    task({ title: 'Launch email' }),
  ];
  it('matches the title, ignoring case', () => {
    expect(filterTeamTasks(tasks, 'LAUNCH', 'all').map((t) => t.title)).toEqual(['Plan the launch', 'Launch email']);
  });
  it('keeps To do or Done', () => {
    expect(filterTeamTasks(tasks, '', 'open')).toHaveLength(2);
    expect(filterTeamTasks(tasks, '', 'done').map((t) => t.title)).toEqual(['Book the room']);
  });
});
