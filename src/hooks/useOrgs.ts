import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import type { DataContext } from '@/data/guard';
import * as o from '@/data/orgsRepo';
import * as n from '@/data/notificationsRepo';
import * as hr from '@/data/orgsHr';
import * as lv from '@/data/orgsLeave';
import * as at from '@/data/orgsAttendance';
import * as pl from '@/data/orgsPlan';
import * as dm from '@/data/orgsDomains';

export interface Live<T> { data: T; loading: boolean; error: Error | null }
type Subscribe<T> = (onData: (v: T) => void, onError: (e: Error) => void) => () => void;

/** The signed-in person's Firestore context, or null while signed out. */
export function useDataContext(): DataContext | null {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  return useMemo(() => (uid ? { db, uid } : null), [uid]);
}

/**
 * Subscribe while `subscribe` is set. `key` names every input of the subscription: when it changes, the old
 * listener is removed and a new one starts. Errors (for example a denied read) are returned, never thrown.
 */
export function useLive<T>(initial: T, subscribe: Subscribe<T> | null, key: string): Live<T> {
  const [state, setState] = useState<Live<T>>({ data: initial, loading: !!subscribe, error: null });
  useEffect(() => {
    if (!subscribe) {
      setState({ data: initial, loading: false, error: null });
      return;
    }
    setState({ data: initial, loading: true, error: null });
    return subscribe(
      (data) => setState({ data, loading: false, error: null }),
      (error) => setState({ data: initial, loading: false, error }),
    );
    // The subscription is rebuilt from `key`, which lists everything it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

const NONE: never[] = [];

/* ---------------------------------------------------------- organizations */

export function useMyOrgs() {
  const c = useDataContext();
  return useLive(NONE as o.MyMembership[], c ? (ok, bad) => o.subscribeMyOrganizations(c, ok, bad) : null, `my-orgs:${c?.uid ?? ''}`);
}

export function useOrgDoc(orgId: string) {
  const c = useDataContext();
  return useLive<o.OrgDoc | null>(null, c && orgId ? (ok, bad) => o.subscribeOrg(c, orgId, ok, bad) : null, `org:${c?.uid ?? ''}:${orgId}`);
}

export function useMyMembership(orgId: string) {
  const c = useDataContext();
  return useLive<o.OrgMember | null>(null, c && orgId ? (ok, bad) => o.subscribeMyMembership(c, orgId, ok, bad) : null, `membership:${c?.uid ?? ''}:${orgId}`);
}

export function useOrgMembers(orgId: string, enabled = true) {
  const c = useDataContext();
  return useLive(NONE as o.OrgMember[], c && orgId && enabled ? (ok, bad) => o.subscribeMembers(c, orgId, ok, bad) : null, `members:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

/** The signed-in person's notification inbox, newest first. */
export function useNotifications() {
  const c = useDataContext();
  return useLive(NONE as n.AppNotification[], c ? (ok, bad) => n.subscribeNotifications(c, ok, bad) : null, `notifications:${c?.uid ?? ''}`);
}

/** Company email domains of an organization, live. Owners and admins only; the rules refuse everyone else. */
export function useOrgDomains(orgId: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as dm.OrgDomain[], c && orgId && enabled ? (ok, bad) => dm.subscribeOrgDomains(c, orgId, ok, bad) : null, `domains:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

export function useOrgInvites(orgId: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as o.OrgInvite[], c && orgId && enabled ? (ok, bad) => o.subscribeOrgInvites(c, orgId, ok, bad) : null, `invites:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

/** Join codes of an organization (owners and admins). */
export function useJoinCodes(orgId: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as o.JoinCode[], c && orgId && enabled ? (ok, bad) => o.subscribeJoinCodes(c, orgId, ok, bad) : null, `codes:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

/** Pending invitations to the signed-in address. Only offered once the address is verified. */
export function useMyInvites() {
  const c = useDataContext();
  const { user } = useAuth();
  const email = user?.email ?? '';
  const verified = !!auth.currentUser?.emailVerified;
  return useLive(NONE as o.OrgInvite[], c && email && verified ? (ok, bad) => o.subscribeMyInvites(c, email, ok, bad) : null, `my-invites:${c?.uid ?? ''}:${email}:${verified}`);
}

export function useDepartments(orgId: string, enabled = true) {
  const c = useDataContext();
  return useLive(NONE as o.Department[], c && orgId && enabled ? (ok, bad) => o.subscribeDepartments(c, orgId, ok, bad) : null, `depts:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

export function useTeams(orgId: string, enabled = true) {
  const c = useDataContext();
  return useLive(NONE as o.Team[], c && orgId && enabled ? (ok, bad) => o.subscribeTeams(c, orgId, ok, bad) : null, `teams:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

export function useActivity(orgId: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as o.ActivityEntry[], c && orgId && enabled ? (ok, bad) => o.subscribeActivity(c, orgId, ok, bad) : null, `activity:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

/* ---------------------------------------------------------------- projects */

export function useProjects(orgId: string, staff: boolean) {
  const c = useDataContext();
  return useLive(NONE as o.Project[], c && orgId ? (ok, bad) => o.subscribeProjects(c, orgId, staff, ok, bad) : null, `projects:${c?.uid ?? ''}:${orgId}:${staff}`);
}

export function useProject(orgId: string, projectId: string) {
  const c = useDataContext();
  return useLive<o.Project | null>(null, c && orgId && projectId ? (ok, bad) => o.subscribeProject(c, orgId, projectId, ok, bad) : null, `project:${c?.uid ?? ''}:${orgId}:${projectId}`);
}

/** Project names across several organizations, keyed `orgId/projectId`, for lists that span organizations. */
export function useProjectNames(targets: Array<{ orgId: string; staff: boolean }>): Map<string, string> {
  const c = useDataContext();
  const [names, setNames] = useState<Map<string, string>>(() => new Map());
  const key = `${c?.uid ?? ''}|${targets.map((t) => `${t.orgId}:${t.staff ? 'staff' : 'guest'}`).join(',')}`;
  useEffect(() => {
    if (!c) {
      setNames(new Map());
      return;
    }
    const perOrg = new Map<string, Map<string, string>>();
    const publish = () => {
      const all = new Map<string, string>();
      perOrg.forEach((byId, orgId) => byId.forEach((name, id) => all.set(`${orgId}/${id}`, name)));
      setNames(all);
    };
    const unsubs = targets.map((t) =>
      o.subscribeProjects(
        c,
        t.orgId,
        t.staff,
        (rows) => { perOrg.set(t.orgId, new Map(rows.map((p) => [p.id, p.name]))); publish(); },
        () => { perOrg.delete(t.orgId); publish(); },
      ),
    );
    return () => unsubs.forEach((u) => u());
    // The subscriptions are rebuilt from `key`, which lists every target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return names;
}

export function useProjectTasks(orgId: string, projectId: string, staff: boolean) {
  const c = useDataContext();
  return useLive(NONE as o.OrgTask[], c && orgId && projectId ? (ok, bad) => o.subscribeProjectTasks(c, orgId, projectId, staff, ok, bad) : null, `ptasks:${c?.uid ?? ''}:${orgId}:${projectId}:${staff}`);
}

/**
 * Every task across the given projects, live. Staff list tasks project by project (the rules allow that; an
 * organization-wide query would only return the tasks the person is assigned to).
 */
export function useAllOrgTasks(orgId: string, projectIds: string[], staff: boolean): Live<o.OrgTask[]> {
  const c = useDataContext();
  const [state, setState] = useState<Live<o.OrgTask[]>>({ data: NONE as o.OrgTask[], loading: true, error: null });
  const key = `${c?.uid ?? ''}|${orgId}|${staff}|${projectIds.join(',')}`;
  useEffect(() => {
    if (!c || !orgId || projectIds.length === 0) {
      setState({ data: NONE as o.OrgTask[], loading: false, error: null });
      return;
    }
    const parts = new Map<string, o.OrgTask[]>();
    setState({ data: NONE as o.OrgTask[], loading: true, error: null });
    const unsubs = projectIds.map((projectId) =>
      o.subscribeProjectTasks(
        c,
        orgId,
        projectId,
        staff,
        (rows) => {
          parts.set(projectId, rows);
          setState({ data: [...parts.values()].flat(), loading: false, error: null });
        },
        (error) => setState({ data: NONE as o.OrgTask[], loading: false, error }),
      ),
    );
    return () => unsubs.forEach((u) => u());
    // The subscriptions are rebuilt from `key`, which lists every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

export function useSections(orgId: string, projectId: string) {
  const c = useDataContext();
  return useLive(NONE as o.Section[], c && orgId && projectId ? (ok, bad) => o.subscribeSections(c, orgId, projectId, ok, bad) : null, `sections:${c?.uid ?? ''}:${orgId}:${projectId}`);
}

export function useMilestones(orgId: string, projectId: string) {
  const c = useDataContext();
  return useLive(NONE as o.Milestone[], c && orgId && projectId ? (ok, bad) => o.subscribeMilestones(c, orgId, projectId, ok, bad) : null, `milestones:${c?.uid ?? ''}:${orgId}:${projectId}`);
}

/* ------------------------------------------------------------------ tasks */

export function useAssignedToMe() {
  const c = useDataContext();
  return useLive(NONE as o.OrgTask[], c ? (ok, bad) => o.subscribeAssignedToMe(c, ok, bad) : null, `assigned:${c?.uid ?? ''}`);
}

export function useCreatedByMe(orgId: string) {
  const c = useDataContext();
  return useLive(NONE as o.OrgTask[], c && orgId ? (ok, bad) => o.subscribeCreatedByMe(c, orgId, ok, bad) : null, `created:${c?.uid ?? ''}:${orgId}`);
}

export function useTaskDetails(orgId: string, projectId: string, taskId: string, mineOnly: boolean) {
  const c = useDataContext();
  const base = `${c?.uid ?? ''}:${orgId}:${projectId}:${taskId}`;
  const subs = useLive(NONE as o.Subtask[], c && taskId ? (ok, bad) => o.subscribeSubtasks(c, orgId, projectId, taskId, ok, bad) : null, `subs:${base}`);
  const comments = useLive(NONE as o.TaskComment[], c && taskId ? (ok, bad) => o.subscribeComments(c, orgId, projectId, taskId, ok, bad) : null, `comments:${base}`);
  const links = useLive(NONE as o.Attachment[], c && taskId ? (ok, bad) => o.subscribeAttachments(c, orgId, projectId, taskId, ok, bad) : null, `links:${base}`);
  const time = useLive(NONE as o.TimeEntry[], c && taskId ? (ok, bad) => o.subscribeTimeEntries(c, orgId, projectId, taskId, mineOnly, ok, bad) : null, `time:${base}:${mineOnly}`);
  return { subs, comments, links, time };
}

/* ------------------------------------------------------------------ timer */

export interface ActiveTimer { orgId: string; projectId: string; taskId: string; entryId: string; startedAt: string }

/** The timer this person has running, if any (kept on their profile, one at a time). */
export function useActiveTimer(): ActiveTimer | null {
  const c = useDataContext();
  const [timer, setTimer] = useState<ActiveTimer | null>(null);
  useEffect(() => {
    if (!c) { setTimer(null); return; }
    return onSnapshot(
      doc(c.db, 'user_profiles', c.uid),
      (snap) => {
        const t = snap.data()?.activeTimer as Partial<ActiveTimer> | null | undefined;
        setTimer(t && t.orgId && t.projectId && t.taskId && t.entryId && t.startedAt ? (t as ActiveTimer) : null);
      },
      () => setTimer(null),
    );
  }, [c?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return timer;
}

/* ------------------------------------------------------------------ people */

/** Employee records of an organization (staff only; the rules refuse guests). */
export function useEmployees(orgId: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as hr.Employee[], c && orgId && enabled ? (ok, bad) => hr.subscribeEmployees(c, orgId, ok, bad) : null, `employees:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

export function useDesignations(orgId: string, enabled = true) {
  const c = useDataContext();
  return useLive(NONE as hr.Designation[], c && orgId && enabled ? (ok, bad) => hr.subscribeDesignations(c, orgId, ok, bad) : null, `designations:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

export function useBranches(orgId: string, enabled = true) {
  const c = useDataContext();
  return useLive(NONE as hr.Branch[], c && orgId && enabled ? (ok, bad) => hr.subscribeBranches(c, orgId, ok, bad) : null, `branches:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

/** Documents kept for one employee. The rules show them to the employee and to owners and admins only. */
export function useEmployeeDocuments(orgId: string, uid: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as hr.EmployeeDocument[], c && orgId && uid && enabled ? (ok, bad) => hr.subscribeEmployeeDocuments(c, orgId, uid, ok, bad) : null, `docs:${c?.uid ?? ''}:${orgId}:${uid}:${enabled}`);
}

/* ------------------------------------------------------------------- leave */

export function useLeaveTypes(orgId: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as lv.LeaveType[], c && orgId && enabled ? (ok, bad) => lv.subscribeLeaveTypes(c, orgId, ok, bad) : null, `leave-types:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

export function useMyBalances(orgId: string, year: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as lv.LeaveBalance[], c && orgId && enabled ? (ok, bad) => lv.subscribeMyBalances(c, orgId, year, ok, bad) : null, `balances:${c?.uid ?? ''}:${orgId}:${year}:${enabled}`);
}

export function useMyLeave(orgId: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as lv.LeaveRequest[], c && orgId && enabled ? (ok, bad) => lv.subscribeMyLeave(c, orgId, ok, bad) : null, `my-leave:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

/** Pending requests the person may decide: 'all' for owners and admins, otherwise the requests of the people in `scope`. */
export function useLeaveQueue(orgId: string, scope: 'all' | string[], enabled: boolean) {
  const c = useDataContext();
  const key = scope === 'all' ? 'all' : scope.join(',');
  return useLive(NONE as lv.LeaveRequest[], c && orgId && enabled ? (ok, bad) => lv.subscribeLeaveQueue(c, orgId, scope, ok, bad) : null, `leave-queue:${c?.uid ?? ''}:${orgId}:${key}:${enabled}`);
}

export function useApprovedLeave(orgId: string, year: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as lv.LeaveRequest[], c && orgId && enabled ? (ok, bad) => lv.subscribeApprovedLeave(c, orgId, year, ok, bad) : null, `approved-leave:${c?.uid ?? ''}:${orgId}:${year}:${enabled}`);
}

export function useAbsences(orgId: string, year: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as lv.Absence[], c && orgId && enabled ? (ok, bad) => lv.subscribeAbsences(c, orgId, year, ok, bad) : null, `absences:${c?.uid ?? ''}:${orgId}:${year}:${enabled}`);
}

export function useMyAttendance(orgId: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as at.AttendanceRecord[], c && orgId && enabled ? (ok, bad) => at.subscribeMyAttendance(c, orgId, ok, bad) : null, `my-attendance:${c?.uid ?? ''}:${orgId}:${enabled}`);
}

export function useDayBoard(orgId: string, date: string, scope: 'all' | string[], enabled: boolean) {
  const c = useDataContext();
  const key = scope === 'all' ? 'all' : scope.join(',');
  return useLive(NONE as at.AttendanceRecord[], c && orgId && enabled ? (ok, bad) => at.subscribeDayBoard(c, orgId, date, scope, ok, bad) : null, `day-board:${c?.uid ?? ''}:${orgId}:${date}:${key}:${enabled}`);
}

export function useMyWeek(orgId: string, weekStart: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as pl.Allocation[], c && orgId && enabled ? (ok, bad) => pl.subscribeMyWeek(c, orgId, weekStart, ok, bad) : null, `my-week:${c?.uid ?? ''}:${orgId}:${weekStart}:${enabled}`);
}

/** Your own time entries in one organization for a range of days (YYYY-MM-DD, both included). */
export function useMyEntries(orgId: string, fromDay: string, toDay: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as o.TimeEntry[], c && orgId && enabled ? (ok, bad) => o.subscribeMyEntries(c, orgId, fromDay, toDay, ok, bad) : null, `my-entries:${c?.uid ?? ''}:${orgId}:${fromDay}:${toDay}:${enabled}`);
}

export function useProjectWeek(orgId: string, projectId: string, weekStart: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as pl.Allocation[], c && orgId && projectId && enabled ? (ok, bad) => pl.subscribeProjectWeek(c, orgId, projectId, weekStart, ok, bad) : null, `project-week:${c?.uid ?? ''}:${orgId}:${projectId}:${weekStart}:${enabled}`);
}

export function useAllWeek(orgId: string, weekStart: string, enabled: boolean) {
  const c = useDataContext();
  return useLive(NONE as pl.Allocation[], c && orgId && enabled ? (ok, bad) => pl.subscribeAllWeek(c, orgId, weekStart, ok, bad) : null, `all-week:${c?.uid ?? ''}:${orgId}:${weekStart}:${enabled}`);
}
