/**
 * Pure rules for organizations: the role matrix (mirrors ../taskmate/firestore.rules), task buckets for
 * My Work, project progress, and time formatting. No Firebase imports, so it is unit-tested directly.
 */
import type { OrgPriority, OrgRole, OrgTaskStatus, ProjectStatus } from '@/data/orgsRepo';

export const ROLE_LABEL: Record<OrgRole, string> = { owner: 'Owner', admin: 'Admin', hr: 'HR', manager: 'Manager', member: 'Member', guest: 'Guest' };
export const ROLE_DESCRIPTION: Record<OrgRole, string> = {
  owner: 'Full control, including settings and ownership.',
  admin: 'Manages members, invitations, teams, departments and every project.',
  hr: 'Looks after people: the directory, leave requests and reports. Sees every project, like staff.',
  manager: 'Creates teams and projects and manages the projects they own or manage.',
  member: 'Works on the projects they can see, and creates and edits their tasks.',
  guest: 'Sees only the projects and tasks they are given.',
};

/** Staff are everyone except guests. Guests only see what they are given. */
export const isStaff = (role: OrgRole | null | undefined): boolean => role === 'owner' || role === 'admin' || role === 'hr' || role === 'manager' || role === 'member';
export const canManageOrg = (role: OrgRole | null | undefined): boolean => role === 'owner' || role === 'admin';
export const canCreateProject = (role: OrgRole | null | undefined): boolean => role === 'owner' || role === 'admin' || role === 'manager';
export const canCreateTeam = (role: OrgRole | null | undefined): boolean => canCreateProject(role);
export const canSeeActivity = (role: OrgRole | null | undefined): boolean => isStaff(role);

/** Roles the actor may hand out (owner: admin, hr, manager, member, guest; admin: hr, manager, member, guest). */
export function assignableRoles(actor: OrgRole | null | undefined): Array<Exclude<OrgRole, 'owner'>> {
  if (actor === 'owner') return ['admin', 'hr', 'manager', 'member', 'guest'];
  if (actor === 'admin') return ['hr', 'manager', 'member', 'guest'];
  return [];
}

/** Can the actor change a member's role from `target` to something else? The owner never changes. */
export function canChangeRoleOf(actor: OrgRole | null | undefined, target: OrgRole): boolean {
  if (target === 'owner') return false;
  if (actor === 'owner') return true;
  if (actor === 'admin') return target === 'hr' || target === 'manager' || target === 'member' || target === 'guest';
  return false;
}

/** Can the actor remove this member? Members may leave on their own (except the owner). */
export function canRemoveMember(actor: OrgRole | null | undefined, target: OrgRole, isSelf: boolean): boolean {
  if (target === 'owner') return false;
  if (isSelf) return true;
  if (actor === 'owner') return true;
  if (actor === 'admin') return target === 'hr' || target === 'manager' || target === 'member' || target === 'guest';
  return false;
}

/** Can the actor see this project? Staff see all; guests see the projects they are in or whose team they are in. */
export function canSeeProject(role: OrgRole | null | undefined, project: { memberIds: string[] }, uid: string, inTeam = false): boolean {
  if (!role) return false;
  return isStaff(role) || project.memberIds.includes(uid) || inTeam;
}

/** Can the actor edit tasks in this project (create, edit fields, delete)? Staff, and the project's owner or manager. */
export function canEditProjectTasks(role: OrgRole | null | undefined, project: { ownerId: string; managerId: string | null }, uid: string): boolean {
  if (!role) return false;
  return isStaff(role) || project.ownerId === uid || project.managerId === uid;
}

/** Can the actor manage this project's settings, milestones and membership? */
export function canManageProject(role: OrgRole | null | undefined, project: { ownerId: string; managerId: string | null }, uid: string): boolean {
  if (!role) return false;
  return role === 'owner' || role === 'admin' || role === 'manager' || project.ownerId === uid || project.managerId === uid;
}

/** A guest can move the status of a task that is assigned to them (not its title or assignees). */
export function canUpdateAssignedTaskOnly(role: OrgRole | null | undefined, task: { assigneeIds: string[] }, uid: string): boolean {
  return !!role && task.assigneeIds.includes(uid);
}

/* ------------------------------------------------------------- dates */

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Local calendar day as YYYY-MM-DD. */
export function ymd(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Add whole days to a YYYY-MM-DD string (pure calendar arithmetic, no time zone shifts). */
export function addDays(day: string, n: number): string {
  if (!DAY.test(day)) return day;
  const [y, m, d] = day.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d) + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

export function isDay(v: unknown): v is string {
  return typeof v === 'string' && DAY.test(v);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  if (!isDay(from) || !isDay(to)) return 0;
  const utc = (day: string) => {
    const [y, m, d] = day.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/* ----------------------------------------------------------- My Work */

export type TaskBucket = 'overdue' | 'today' | 'upcoming' | 'later' | 'no_date' | 'done';
export const BUCKET_LABEL: Record<TaskBucket, string> = { overdue: 'Overdue', today: 'Today', upcoming: 'Next 7 days', later: 'Later', no_date: 'No due date', done: 'Done' };

/**
 * Which list a task belongs to on My Work. Done tasks are always "done"; an upcoming task is due within
 * `horizonDays` after today (today excluded).
 */
export function taskBucket(task: { status: OrgTaskStatus; dueDate: string | null }, today: string, horizonDays = 7): TaskBucket {
  if (task.status === 'done') return 'done';
  if (!isDay(task.dueDate)) return 'no_date';
  if (task.dueDate < today) return 'overdue';
  if (task.dueDate === today) return 'today';
  if (task.dueDate <= addDays(today, horizonDays)) return 'upcoming';
  return 'later';
}

export function countBuckets<T extends { status: OrgTaskStatus; dueDate: string | null }>(tasks: T[], today: string): Record<TaskBucket, number> {
  const out: Record<TaskBucket, number> = { overdue: 0, today: 0, upcoming: 0, later: 0, no_date: 0, done: 0 };
  for (const t of tasks) out[taskBucket(t, today)] += 1;
  return out;
}

/* ------------------------------------------------------------ progress */

/** Share of tasks that are done. A project with no tasks is at 0%. */
export function progressOf(tasks: Array<{ status: OrgTaskStatus }>): { done: number; total: number; percent: number } {
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === 'done').length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/** A task cannot be finished while a task it depends on is still open. Returns the blocking task ids. */
export function openDependencies(task: { dependencyIds: string[] }, byId: Map<string, { status: OrgTaskStatus }>): string[] {
  return task.dependencyIds.filter((id) => {
    const dep = byId.get(id);
    return !!dep && dep.status !== 'done';
  });
}

/* --------------------------------------------------------- priorities */

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = { planned: 'Planned', active: 'Active', on_hold: 'On hold', completed: 'Completed', archived: 'Archived' };
export const PRIORITY_RANK: Record<OrgPriority, number> = { urgent: 4, high: 3, medium: 2, low: 1, none: 0 };
export const PRIORITY_LABEL: Record<OrgPriority, string> = { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low', none: 'None' };
export const STATUS_LABEL: Record<OrgTaskStatus, string> = { todo: 'To do', in_progress: 'In progress', blocked: 'Blocked', done: 'Done' };

/** Open tasks first, then by due date (earliest first, no date last), then by priority (highest first). */
export function sortTasks<T extends { status: OrgTaskStatus; dueDate: string | null; priority: OrgPriority; title: string }>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1;
    const da = isDay(a.dueDate) ? a.dueDate : '9999-12-31';
    const db = isDay(b.dueDate) ? b.dueDate : '9999-12-31';
    if (da !== db) return da < db ? -1 : 1;
    if (PRIORITY_RANK[a.priority] !== PRIORITY_RANK[b.priority]) return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    return a.title.localeCompare(b.title);
  });
}

/* ----------------------------------------------------------------- time */

/** 0 -> "0m", 45 -> "45m", 60 -> "1h", 90 -> "1h 30m". */
export function formatMinutes(total: number): string {
  const m = Math.max(0, Math.round(Number.isFinite(total) ? total : 0));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h}h` : `${h}h ${rest}m`;
}

/**
 * Read a duration typed by a person: "90", "1h 30m", "1.5h", "45m", "2h". Returns null when it is not a duration.
 * A bare number means minutes.
 */
export function parseDuration(text: string): number | null {
  const s = text.trim().toLowerCase();
  if (!s) return null;
  const bare = /^\d+$/.exec(s);
  if (bare) return Number(s);
  const hours = /^(\d+(?:\.\d+)?)\s*h$/.exec(s);
  if (hours) return Math.round(Number(hours[1]) * 60);
  const mixed = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?$/.exec(s);
  if (mixed && (mixed[1] || mixed[2])) return Number(mixed[1] ?? 0) * 60 + Number(mixed[2] ?? 0);
  return null;
}

/** Estimate against actual: "1h 30m over", "45m under", "On estimate", or "No estimate". */
export function varianceLabel(estimate: number, actual: number): { text: string; tone: 'over' | 'under' | 'even' | 'none' } {
  if (estimate <= 0) return { text: 'No estimate', tone: 'none' };
  const diff = Math.round(actual - estimate);
  if (diff > 0) return { text: `${formatMinutes(diff)} over`, tone: 'over' };
  if (diff < 0) return { text: `${formatMinutes(-diff)} under`, tone: 'under' };
  return { text: 'On estimate', tone: 'even' };
}

/** Whole minutes a running timer has been going (never negative). */
export function minutesSince(startIso: string, nowMs: number): number {
  const start = new Date(startIso).getTime();
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.floor((nowMs - start) / 60_000));
}

/** Clock for a running timer: 0:00:05, 1:02:09. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/* ------------------------------------------------------------ dashboard */

/** Team load: open tasks per assignee, highest first. Tasks with no assignee are left out. */
export function openTasksPerPerson(tasks: Array<{ status: OrgTaskStatus; assigneeIds: string[] }>): Array<{ uid: string; open: number }> {
  const counts = new Map<string, number>();
  for (const t of tasks) {
    if (t.status === 'done') continue;
    for (const uid of t.assigneeIds) counts.set(uid, (counts.get(uid) ?? 0) + 1);
  }
  return [...counts.entries()].map(([uid, open]) => ({ uid, open })).sort((a, b) => b.open - a.open || a.uid.localeCompare(b.uid));
}

/* ------------------------------------------------------------- filters */

export interface TaskFilters {
  /** Free text: title, description or label. */
  query: string;
  status: OrgTaskStatus | 'all';
  priority: OrgPriority | 'all';
  /** 'any', 'none' (nobody assigned), 'me', or a member's uid. */
  assignee: string;
  /** A label, or 'all'. */
  label: string | 'all';
}

export const EMPTY_TASK_FILTERS: TaskFilters = { query: '', status: 'all', priority: 'all', assignee: 'any', label: 'all' };

export function isFiltered(f: TaskFilters): boolean {
  return f.query.trim() !== '' || f.status !== 'all' || f.priority !== 'all' || f.assignee !== 'any' || f.label !== 'all';
}

/** The tasks that match every filter that is set. Search is case-insensitive and reads title, description and labels. */
export function filterTasks<T extends { title: string; description: string; status: OrgTaskStatus; priority: OrgPriority; assigneeIds: string[]; labels: string[] }>(
  tasks: T[],
  f: TaskFilters,
  uid: string,
): T[] {
  const q = f.query.trim().toLowerCase();
  return tasks.filter((t) => {
    if (q && !(t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.labels.some((l) => l.toLowerCase().includes(q)))) return false;
    if (f.status !== 'all' && t.status !== f.status) return false;
    if (f.priority !== 'all' && t.priority !== f.priority) return false;
    if (f.assignee === 'none') {
      if (t.assigneeIds.length > 0) return false;
    } else if (f.assignee !== 'any') {
      const who = f.assignee === 'me' ? uid : f.assignee;
      if (!t.assigneeIds.includes(who)) return false;
    }
    if (f.label !== 'all' && !t.labels.includes(f.label)) return false;
    return true;
  });
}

/** Every label used on these tasks, A to Z. */
export function allLabels(tasks: Array<{ labels: string[] }>): string[] {
  return [...new Set(tasks.flatMap((t) => t.labels))].sort((a, b) => a.localeCompare(b));
}

/* ------------------------------------------------------------- reports */

/** Who may open the reports (time and productivity across the organization): owners, admins and managers. */
export const canSeeReports = (role: OrgRole | null | undefined): boolean => role === 'owner' || role === 'admin' || role === 'hr' || role === 'manager';

export interface ReportTask {
  projectId: string;
  status: OrgTaskStatus;
  dueDate: string | null;
  completedAt: string | null;
  estimateMinutes: number;
  actualMinutes: number;
  assigneeIds: string[];
  /** The task's own team, or null for the project's team. */
  teamId: string | null;
}

/** The team a task counts toward: its own team, otherwise the team of its project. */
export function effectiveTeamId(task: { teamId: string | null }, projectTeamId: string | null | undefined): string | null {
  return task.teamId ?? projectTeamId ?? null;
}

export interface WorkSummary {
  total: number;
  done: number;
  open: number;
  overdue: number;
  estimate: number;
  actual: number;
  /** Done tasks that had a due date, and how many of them were finished on or before it. */
  dueDone: number;
  onTime: number;
  /** Share of tasks done, 0 to 100. */
  percent: number;
}

/** Local day of an ISO instant, or null when it is not a date. */
function dayOf(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? ymd(d) : null;
}

/** Totals for a set of tasks, measured against `today` (YYYY-MM-DD). */
export function summarizeTasks(tasks: ReportTask[], today: string): WorkSummary {
  let done = 0;
  let overdue = 0;
  let estimate = 0;
  let actual = 0;
  let dueDone = 0;
  let onTime = 0;
  for (const t of tasks) {
    estimate += t.estimateMinutes;
    actual += t.actualMinutes;
    if (t.status === 'done') {
      done += 1;
      const finished = dayOf(t.completedAt);
      if (isDay(t.dueDate) && finished) {
        dueDone += 1;
        if (finished <= t.dueDate) onTime += 1;
      }
    } else if (isDay(t.dueDate) && t.dueDate < today) {
      overdue += 1;
    }
  }
  const total = tasks.length;
  return { total, done, open: total - done, overdue, estimate, actual, dueDone, onTime, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

export interface MemberWork {
  uid: string;
  open: number;
  done: number;
  overdue: number;
  /** Minutes logged by this person (from time entries). */
  logged: number;
}

/**
 * What each person has on their plate and what they logged. `entries` are time entries (userId, minutes);
 * people with no tasks and no logged time are left out.
 */
export function memberWork(tasks: ReportTask[], entries: Array<{ userId: string; minutes: number }>, today: string): MemberWork[] {
  const rows = new Map<string, MemberWork>();
  const row = (uid: string) => {
    let r = rows.get(uid);
    if (!r) {
      r = { uid, open: 0, done: 0, overdue: 0, logged: 0 };
      rows.set(uid, r);
    }
    return r;
  };
  for (const t of tasks) {
    for (const uid of t.assigneeIds) {
      const r = row(uid);
      if (t.status === 'done') r.done += 1;
      else {
        r.open += 1;
        if (isDay(t.dueDate) && t.dueDate < today) r.overdue += 1;
      }
    }
  }
  for (const e of entries) row(e.userId).logged += e.minutes;
  return [...rows.values()].sort((a, b) => b.logged - a.logged || b.open - a.open || a.uid.localeCompare(b.uid));
}
