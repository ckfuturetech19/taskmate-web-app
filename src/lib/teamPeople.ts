import type { MemberDoc } from '@/data/groupsRepo';
import type { Task } from '@/types/task';

export interface MemberStats {
  /** Open team tasks this person is assigned to. */
  assigned: number;
  /** Of those, the ones whose due time has passed. */
  overdue: number;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isValidEmail = (value: string) => value.trim().length <= 254 && EMAIL_RE.test(value.trim());

/**
 * Assignments come from the fields the Android app writes on a team task: `groupMembers` (a list of
 * member ids) and `assignedToId`. Completed tasks are not counted.
 */
export function memberStats(members: MemberDoc[], tasks: Task[], now: Date): Map<string, MemberStats> {
  const stats = new Map<string, MemberStats>(members.map((m) => [m.userId, { assigned: 0, overdue: 0 }]));
  for (const t of tasks) {
    if (t.isCompleted) continue;
    const people = new Set<string>([...(t.groupMembers ?? []), ...(t.assignedToId ? [t.assignedToId] : [])]);
    const late = !!t.dueDate && new Date(t.dueDate).getTime() < now.getTime();
    for (const uid of people) {
      const s = stats.get(uid);
      if (!s) continue;
      s.assigned += 1;
      if (late) s.overdue += 1;
    }
  }
  return stats;
}

export type TaskFilter = 'all' | 'open' | 'done';

/** The team's task list: the words in the title, and the To do / Done choice. */
export function filterTeamTasks(tasks: Task[], query: string, filter: TaskFilter): Task[] {
  const q = query.trim().toLowerCase();
  return tasks.filter((t) => {
    if (filter === 'open' && t.isCompleted) return false;
    if (filter === 'done' && !t.isCompleted) return false;
    return !q || (t.title ?? '').toLowerCase().includes(q);
  });
}
