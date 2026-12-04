import { describe, expect, it } from 'vitest';
import {
  addDays,
  assignableRoles,
  canChangeRoleOf,
  canCreateProject,
  canManageOrg,
  canEditProjectTasks,
  isStaff,
  canManageProject,
  canRemoveMember,
  canSeeProject,
  countBuckets,
  daysBetween,
  formatClock,
  formatMinutes,
  isDay,
  minutesSince,
  openDependencies,
  openTasksPerPerson,
  parseDuration,
  progressOf,
  sortTasks,
  taskBucket,
  varianceLabel,
  EMPTY_TASK_FILTERS,
  allLabels,
  canSeeReports,
  effectiveTeamId,
  filterTasks,
  isFiltered,
  memberWork,
  summarizeTasks,
} from './orgLogic';

describe('role matrix (mirrors the Firestore rules)', () => {
  it('owners hand out admin, manager, member and guest; admins hand out manager, member and guest', () => {
    expect(assignableRoles('owner')).toEqual(['admin', 'hr', 'manager', 'member', 'guest']);
    expect(assignableRoles('admin')).toEqual(['hr', 'manager', 'member', 'guest']);
    expect(assignableRoles('manager')).toEqual([]);
    expect(assignableRoles('guest')).toEqual([]);
    expect(assignableRoles(null)).toEqual([]);
  });

  it('nobody changes the owner, and an admin cannot promote to admin', () => {
    expect(canChangeRoleOf('owner', 'owner')).toBe(false);
    expect(canChangeRoleOf('admin', 'owner')).toBe(false);
    expect(canChangeRoleOf('owner', 'member')).toBe(true);
    expect(canChangeRoleOf('admin', 'member')).toBe(true);
    expect(canChangeRoleOf('admin', 'admin')).toBe(false);
    expect(canChangeRoleOf('manager', 'guest')).toBe(false);
  });

  it('members leave on their own; the owner is never removed', () => {
    expect(canRemoveMember('member', 'member', true)).toBe(true);
    expect(canRemoveMember('owner', 'owner', true)).toBe(false);
    expect(canRemoveMember('owner', 'owner', false)).toBe(false);
    expect(canRemoveMember('admin', 'manager', false)).toBe(true);
    expect(canRemoveMember('admin', 'owner', false)).toBe(false);
    expect(canRemoveMember('manager', 'member', false)).toBe(false);
  });

  it('HR is staff who sees reports, but manages neither the organization nor projects; admins hand it out', () => {
    expect(isStaff('hr')).toBe(true);
    expect(canSeeReports('hr')).toBe(true);
    expect(canManageOrg('hr')).toBe(false);
    expect(canCreateProject('hr')).toBe(false);
    expect(canChangeRoleOf('admin', 'hr')).toBe(true);
    expect(canChangeRoleOf('hr', 'member')).toBe(false);
    expect(canRemoveMember('admin', 'hr', false)).toBe(true);
  });

  it('staff see every project; guests see only the projects they are in or whose team they are in', () => {
    const project = { memberIds: ['g1'] };
    expect(canSeeProject('member', { memberIds: [] }, 'u1')).toBe(true);
    expect(canSeeProject('guest', project, 'g1')).toBe(true);
    expect(canSeeProject('guest', project, 'g2')).toBe(false);
    expect(canSeeProject('guest', project, 'g2', true)).toBe(true);
    expect(canSeeProject(null, { memberIds: ['g1'] }, 'g1')).toBe(false);
  });

  it('task editing: staff, plus the project owner or manager even as a guest; never an outsider', () => {
    const p = { ownerId: 'o', managerId: 'm' };
    expect(canEditProjectTasks('member', p, 'u')).toBe(true);
    expect(canEditProjectTasks('guest', p, 'u')).toBe(false);
    expect(canEditProjectTasks('guest', p, 'm')).toBe(true);
    expect(canEditProjectTasks(null, p, 'o')).toBe(false);
  });

  it('managing a project: owners, admins, managers, and the project owner or manager', () => {
    const p = { ownerId: 'o', managerId: 'm' };
    expect(canManageProject('manager', p, 'x')).toBe(true);
    expect(canManageProject('member', p, 'm')).toBe(true);
    expect(canManageProject('member', p, 'x')).toBe(false);
  });
});

describe('dates', () => {
  it('adds days across month and year ends without time zone shifts', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('not a day', 2)).toBe('not a day');
  });

  it('counts whole days between two days', () => {
    expect(daysBetween('2026-12-01', '2026-12-08')).toBe(7);
    expect(daysBetween('2026-12-08', '2026-12-01')).toBe(-7);
    expect(isDay('2026-12-03')).toBe(true);
    expect(isDay('2026-12-3')).toBe(false);
  });
});

describe('My Work buckets', () => {
  const today = '2026-12-03';
  it('sorts a task into exactly one bucket', () => {
    expect(taskBucket({ status: 'done', dueDate: '2026-11-01' }, today)).toBe('done');
    expect(taskBucket({ status: 'todo', dueDate: null }, today)).toBe('no_date');
    expect(taskBucket({ status: 'todo', dueDate: '2026-12-02' }, today)).toBe('overdue');
    expect(taskBucket({ status: 'in_progress', dueDate: today }, today)).toBe('today');
    expect(taskBucket({ status: 'todo', dueDate: '2026-12-10' }, today)).toBe('upcoming');
    expect(taskBucket({ status: 'todo', dueDate: '2026-12-11' }, today)).toBe('later');
  });

  it('counts each bucket', () => {
    const counts = countBuckets([
      { status: 'todo', dueDate: '2026-12-01' },
      { status: 'todo', dueDate: today },
      { status: 'done', dueDate: today },
      { status: 'blocked', dueDate: null },
    ], today);
    expect(counts).toMatchObject({ overdue: 1, today: 1, done: 1, no_date: 1, upcoming: 0, later: 0 });
  });
});

describe('progress and dependencies', () => {
  it('reports the share of done tasks, and 0% with no tasks', () => {
    expect(progressOf([{ status: 'done' }, { status: 'todo' }, { status: 'done' }])).toEqual({ done: 2, total: 3, percent: 67 });
    expect(progressOf([])).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it('lists the dependencies that are still open', () => {
    const byId = new Map([['a', { status: 'done' as const }], ['b', { status: 'in_progress' as const }]]);
    expect(openDependencies({ dependencyIds: ['a', 'b', 'missing'] }, byId)).toEqual(['b']);
  });
});

describe('sorting', () => {
  it('puts open tasks first, then earliest due date, then the highest priority', () => {
    const sorted = sortTasks([
      { title: 'done one', status: 'done' as const, dueDate: '2026-11-01', priority: 'urgent' as const },
      { title: 'no date', status: 'todo' as const, dueDate: null, priority: 'high' as const },
      { title: 'later high', status: 'todo' as const, dueDate: '2026-12-09', priority: 'high' as const },
      { title: 'soon low', status: 'todo' as const, dueDate: '2026-12-05', priority: 'low' as const },
      { title: 'soon urgent', status: 'todo' as const, dueDate: '2026-12-05', priority: 'urgent' as const },
    ]);
    expect(sorted.map((t) => t.title)).toEqual(['soon urgent', 'soon low', 'later high', 'no date', 'done one']);
  });
});

describe('time', () => {
  it('formats minutes for people', () => {
    expect(formatMinutes(0)).toBe('0m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(60)).toBe('1h');
    expect(formatMinutes(90)).toBe('1h 30m');
    expect(formatMinutes(-5)).toBe('0m');
  });

  it('reads durations typed by people', () => {
    expect(parseDuration('90')).toBe(90);
    expect(parseDuration('1h 30m')).toBe(90);
    expect(parseDuration('1.5h')).toBe(90);
    expect(parseDuration('45m')).toBe(45);
    expect(parseDuration('2h')).toBe(120);
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('soon')).toBeNull();
  });

  it('describes estimate against actual time', () => {
    expect(varianceLabel(60, 90)).toEqual({ text: '30m over', tone: 'over' });
    expect(varianceLabel(120, 45)).toEqual({ text: '1h 15m under', tone: 'under' });
    expect(varianceLabel(60, 60)).toEqual({ text: 'On estimate', tone: 'even' });
    expect(varianceLabel(0, 30)).toEqual({ text: 'No estimate', tone: 'none' });
  });

  it('counts a running timer in whole minutes and shows a clock', () => {
    const start = '2026-12-03T10:00:00.000Z';
    expect(minutesSince(start, Date.parse('2026-12-03T10:59:59.000Z'))).toBe(59);
    expect(minutesSince(start, Date.parse('2026-12-03T09:00:00.000Z'))).toBe(0);
    expect(minutesSince('garbage', Date.now())).toBe(0);
    expect(formatClock(5_000)).toBe('0:00:05');
    expect(formatClock(3_729_000)).toBe('1:02:09');
  });
});

describe('dashboard load', () => {
  it('counts open tasks per person, highest first', () => {
    expect(openTasksPerPerson([
      { status: 'todo', assigneeIds: ['a', 'b'] },
      { status: 'in_progress', assigneeIds: ['a'] },
      { status: 'done', assigneeIds: ['b'] },
    ])).toEqual([{ uid: 'a', open: 2 }, { uid: 'b', open: 1 }]);
  });
});

/** A task with only the fields the helpers read, so each test states the facts it depends on. */
function task(over: Partial<{
  title: string; description: string; status: 'todo' | 'in_progress' | 'blocked' | 'done'; priority: 'none' | 'low' | 'medium' | 'high' | 'urgent';
  assigneeIds: string[]; labels: string[]; projectId: string; teamId: string | null; dueDate: string | null; completedAt: string | null;
  estimateMinutes: number; actualMinutes: number;
}> = {}) {
  return {
    title: 'Task', description: '', status: 'todo' as const, priority: 'none' as const, assigneeIds: [] as string[], labels: [] as string[],
    projectId: 'p1', teamId: null as string | null, dueDate: null as string | null, completedAt: null as string | null,
    estimateMinutes: 0, actualMinutes: 0, ...over,
  };
}

describe('task filters', () => {
  const rows = [
    task({ title: 'Write the brief', status: 'todo', priority: 'high', assigneeIds: ['me'], labels: ['Marketing'] }),
    task({ title: 'Ship release', description: 'Tag and publish', status: 'done', priority: 'low', assigneeIds: ['other'], labels: ['Eng'] }),
    task({ title: 'Unowned', status: 'blocked', priority: 'high', assigneeIds: [], labels: [] }),
  ];

  it('is empty until a filter is set', () => {
    expect(isFiltered(EMPTY_TASK_FILTERS)).toBe(false);
    expect(filterTasks(rows, EMPTY_TASK_FILTERS, 'me')).toHaveLength(3);
    expect(isFiltered({ ...EMPTY_TASK_FILTERS, query: '  ' })).toBe(false);
    expect(isFiltered({ ...EMPTY_TASK_FILTERS, status: 'done' })).toBe(true);
  });

  it('searches title, description and labels, ignoring case', () => {
    const f = (query: string) => filterTasks(rows, { ...EMPTY_TASK_FILTERS, query }, 'me').map((t) => t.title);
    expect(f('BRIEF')).toEqual(['Write the brief']);
    expect(f('publish')).toEqual(['Ship release']);
    expect(f('marketing')).toEqual(['Write the brief']);
  });

  it('combines status, priority and assignee with AND', () => {
    const f = (over: Partial<typeof EMPTY_TASK_FILTERS>) => filterTasks(rows, { ...EMPTY_TASK_FILTERS, ...over }, 'me').map((t) => t.title);
    expect(f({ priority: 'high' })).toEqual(['Write the brief', 'Unowned']);
    expect(f({ priority: 'high', status: 'todo' })).toEqual(['Write the brief']);
    expect(f({ assignee: 'me' })).toEqual(['Write the brief']);
    expect(f({ assignee: 'none' })).toEqual(['Unowned']);
    expect(f({ assignee: 'other' })).toEqual(['Ship release']);
    expect(f({ label: 'Eng' })).toEqual(['Ship release']);
  });

  it('lists every label once, A to Z', () => {
    expect(allLabels([{ labels: ['b', 'a'] }, { labels: ['a', 'c'] }, { labels: [] }])).toEqual(['a', 'b', 'c']);
  });
});

describe('reports', () => {
  it('lets owners, admins and managers see reports, and nobody else', () => {
    expect(canSeeReports('owner')).toBe(true);
    expect(canSeeReports('admin')).toBe(true);
    expect(canSeeReports('manager')).toBe(true);
    expect(canSeeReports('member')).toBe(false);
    expect(canSeeReports('guest')).toBe(false);
    expect(canSeeReports(null)).toBe(false);
  });

  it('counts a task toward its own team, else its project team', () => {
    expect(effectiveTeamId({ teamId: 't-own' }, 't-project')).toBe('t-own');
    expect(effectiveTeamId({ teamId: null }, 't-project')).toBe('t-project');
    expect(effectiveTeamId({ teamId: null }, null)).toBeNull();
  });

  it('summarizes done, open, overdue, on-time and minutes', () => {
    const today = '2026-06-10';
    const s = summarizeTasks([
      task({ status: 'done', dueDate: '2026-06-10', completedAt: new Date(2026, 5, 9, 15).toISOString(), estimateMinutes: 60, actualMinutes: 50 }),
      task({ status: 'done', dueDate: '2026-06-01', completedAt: new Date(2026, 5, 3, 9).toISOString(), estimateMinutes: 30, actualMinutes: 45 }),
      task({ status: 'todo', dueDate: '2026-06-05', estimateMinutes: 20, actualMinutes: 0 }),
      task({ status: 'in_progress', dueDate: '2026-06-20', estimateMinutes: 10, actualMinutes: 5 }),
      task({ status: 'blocked', dueDate: null }),
    ], today);
    expect(s).toMatchObject({ total: 5, done: 2, open: 3, overdue: 1, estimate: 120, actual: 100, dueDone: 2, onTime: 1, percent: 40 });
  });

  it('reports zero percent and zero on-time for an empty list', () => {
    expect(summarizeTasks([], '2026-06-10')).toMatchObject({ total: 0, percent: 0, dueDone: 0, onTime: 0 });
  });

  it('gives each person open and done counts and logged minutes, most logged first', () => {
    const today = '2026-06-10';
    const rows = memberWork(
      [
        task({ assigneeIds: ['a', 'b'], status: 'todo', dueDate: '2026-06-01' }),
        task({ assigneeIds: ['a'], status: 'done' }),
      ],
      [{ userId: 'b', minutes: 90 }, { userId: 'c', minutes: 15 }, { userId: 'b', minutes: 10 }],
      today,
    );
    expect(rows).toEqual([
      { uid: 'b', open: 1, done: 0, overdue: 1, logged: 100 },
      { uid: 'c', open: 0, done: 0, overdue: 0, logged: 15 },
      { uid: 'a', open: 1, done: 1, overdue: 1, logged: 0 },
    ]);
  });
});
