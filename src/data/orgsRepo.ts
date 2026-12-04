/**
 * Organizations (SaaS workspaces). Firestore layout, enforced by ../taskmate/firestore.rules:
 *
 *   organizations/{orgId}                       name, description, ownerId, logoDataUrl, timeTrackingEnabled
 *   organizations/{orgId}/members/{uid}         userId, orgId, role, displayName, joinedAt, joinedVia
 *   organizations/{orgId}/invites/{id}          email, role, status (pending|accepted|declined), orgName, invitedBy
 *   org_invites/{code}                          orgId, role, expiresAt, createdBy  (join codes, looked up by code)
 *   organizations/{orgId}/departments/{id}      name, description, managerIds
 *   organizations/{orgId}/teams/{id}            name, description, departmentId, managerIds, memberIds
 *   organizations/{orgId}/projects/{id}         name, ownerId, managerId, teamId, memberIds, status, priority, dates
 *   organizations/{orgId}/projects/{id}/milestones|sections|tasks/{id}
 *   .../tasks/{id}/subtasks|comments|attachments|timeEntries/{id}
 *   Task files: Firebase Storage at organizations/{orgId}/projects/{projectId}/tasks/{taskId}/files/{file}
 *   (rules in ../taskmate/storage.rules; the record in attachments says kind 'file' and the storage path)
 *   organizations/{orgId}/activity/{id}         actorId, type, summary, createdAt (staff read; never edited)
 *
 * Personal tasks (users/{uid}/tasks) and legacy groups are untouched by this module.
 * Dates that are days (start, due, end) are stored as 'YYYY-MM-DD' strings; instants are Timestamps.
 */
import {
  arrayRemove,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit as fsLimit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
  type WriteBatch,
} from 'firebase/firestore';
import { resolveTimePolicy, type TimePolicy } from '@/lib/orgTime';
import { deleteObject, getBytes, ref as storageRef, uploadBytes, type FirebaseStorage } from 'firebase/storage';
import { attachmentProblem, attachmentStoragePath } from '../lib/orgFiles';
import { assignedNotice, completedNotice, newlyAssigned, taskLink } from '../lib/notifications';
import { nextDueDay, nextStartDay, occurrenceId, repeatFromDoc, repeatProblem, type OrgRepeat } from '../lib/orgRecurrence';
import { notifyPeople } from './notificationsRepo';
import type { DataContext } from './guard';
import { toIso } from './model';
import { callOrgFunction } from './orgsCallable';

/* ----------------------------------------------------------------- types */

export const ORG_ROLES = ['owner', 'admin', 'hr', 'manager', 'member', 'guest'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];
export const PROJECT_STATUSES = ['planned', 'active', 'on_hold', 'completed', 'archived'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PRIORITIES = ['none', 'low', 'medium', 'high', 'urgent'] as const;
export type OrgPriority = (typeof PRIORITIES)[number];
export const TASK_STATUSES = ['todo', 'in_progress', 'blocked', 'done'] as const;
export type OrgTaskStatus = (typeof TASK_STATUSES)[number];

export interface OrgDoc {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  logoDataUrl: string | null;
  timeTrackingEnabled: boolean;
  /** Standard working day, overtime and budget limits. Read with defaults when the organization has none. */
  timePolicy: TimePolicy;
  createdAt: string;
  /** Org Pro. Written only by the server (billing functions); clients cannot change it. */
  plan: 'free' | 'org_pro';
  /** When the paid Org Pro period ends (ISO), or null. */
  planExpiresAt: string | null;
}
export interface OrgMember { uid: string; orgId: string; role: OrgRole; displayName: string; joinedAt: string }
/** Whether an invitation's email went out. "not_configured" when no mail provider is set up yet. */
export type InviteEmailStatus = 'pending' | 'sent' | 'not_configured' | 'failed';
export interface OrgInvite {
  id: string;
  orgId: string;
  email: string;
  role: OrgRole;
  status: 'pending' | 'accepted' | 'declined';
  orgName: string;
  invitedBy: string;
  invitedByName: string;
  createdAt: string;
  /** When the invitation stops working (ISO). Empty for an invitation made before expiry existed: it stays until answered. */
  expiresAt: string;
  emailStatus: InviteEmailStatus;
}
export interface JoinCode { code: string; orgId: string; role: OrgRole; expiresAt: string; createdBy: string; createdAt: string }
/** A department. `parentId` is set for a subdepartment (one level under a top-level department); null for a top-level one. */
export interface Department { id: string; name: string; description: string; managerIds: string[]; parentId: string | null }
export interface Team { id: string; name: string; description: string; departmentId: string | null; managerIds: string[]; memberIds: string[] }
export interface Project {
  id: string;
  orgId: string;
  name: string;
  description: string;
  ownerId: string;
  managerId: string | null;
  teamId: string | null;
  memberIds: string[];
  status: ProjectStatus;
  priority: OrgPriority;
  startDate: string | null;
  endDate: string | null;
  /** The project's budget in minutes, or null for no budget (see orgsPlan.setProjectBudget). */
  budgetMinutes: number | null;
  createdAt: string;
}
export interface Milestone { id: string; name: string; dueDate: string | null; done: boolean }
export interface Section { id: string; name: string; order: number }
export interface OrgTask {
  id: string;
  orgId: string;
  projectId: string;
  title: string;
  description: string;
  sectionId: string | null;
  /** The team doing this task. Null means the project's team. */
  teamId: string | null;
  assigneeIds: string[];
  createdById: string;
  status: OrgTaskStatus;
  priority: OrgPriority;
  startDate: string | null;
  dueDate: string | null;
  estimateMinutes: number;
  actualMinutes: number;
  dependencyIds: string[];
  labels: string[];
  /** Repeats by this rule. Finishing the task creates the next occurrence. Null for a one-off task. */
  repeat: OrgRepeat | null;
  /** The occurrence created from this task when it was finished. Set once; the id is the same however often it is tried. */
  nextOccurrenceId: string | null;
  completedAt: string | null;
  completedById: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface Subtask { id: string; title: string; done: boolean; createdById: string }
export interface TaskComment { id: string; authorId: string; body: string; createdAt: string; editedAt: string | null }
/** A link (an https address) or a file in Storage. Files keep their storage path, type and size; links have no file fields. */
export interface Attachment { id: string; kind: 'link' | 'file'; name: string; url: string; storagePath: string; contentType: string; size: number; createdById: string; createdAt: string }
export interface TimeEntry {
  id: string; userId: string; orgId: string; startedAt: string; endedAt: string | null; minutes: number; note: string; projectId: string; taskId: string;
  /** The local day (YYYY-MM-DD) the entry counts toward. */
  date: string;
  /** True when the entry is overtime: logged after the standard working day was full, and allowed by the policy. */
  overtime: boolean;
}
export interface ActivityEntry { id: string; actorId: string; actorName: string; type: string; summary: string; projectId: string | null; taskId: string | null; createdAt: string }

type Raw = Record<string, unknown>;
const EST = { serverTimestamps: 'estimate' } as const;
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const strOrNull = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
/** The day a time entry counts toward: YYYY-MM-DD in the person's local time (the rules check this shape). */
const dayKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed as readonly string[]).includes(v as string) ? (v as T) : fallback;

/* -------------------------------------------------------------- mappers */

export const orgFromDoc = (id: string, d: Raw): OrgDoc => ({
  id,
  name: str(d.name, 'Untitled organization'),
  description: str(d.description),
  ownerId: str(d.ownerId),
  logoDataUrl: strOrNull(d.logoDataUrl),
  timeTrackingEnabled: d.timeTrackingEnabled !== false,
  timePolicy: resolveTimePolicy(d.timePolicy),
  createdAt: toIso(d.createdAt) ?? new Date(0).toISOString(),
  plan: d.plan === 'org_pro' ? 'org_pro' : 'free',
  planExpiresAt: toIso(d.planExpiresAt) ?? null,
});

export const memberFromDoc = (uid: string, d: Raw): OrgMember => ({
  uid,
  orgId: str(d.orgId),
  role: oneOf(d.role, ORG_ROLES, 'guest'),
  displayName: str(d.displayName).trim(),
  joinedAt: toIso(d.joinedAt) ?? '',
});

export const inviteFromDoc = (id: string, d: Raw, orgId: string): OrgInvite => ({
  id,
  orgId: str(d.orgId, orgId),
  email: str(d.email),
  role: oneOf(d.role, ORG_ROLES, 'member'),
  status: oneOf(d.status, ['pending', 'accepted', 'declined'] as const, 'pending'),
  orgName: str(d.orgName, 'Organization'),
  invitedBy: str(d.invitedBy),
  invitedByName: str(d.invitedByName),
  createdAt: toIso(d.createdAt) ?? '',
  expiresAt: toIso(d.expiresAt) ?? '',
  emailStatus: oneOf(d.emailStatus, ['pending', 'sent', 'not_configured', 'failed'] as const, 'pending'),
});

export const departmentFromDoc = (id: string, d: Raw): Department => ({ id, name: str(d.name, 'Untitled department'), description: str(d.description), managerIds: strList(d.managerIds), parentId: strOrNull(d.parentId) });

export const teamFromDoc = (id: string, d: Raw): Team => ({
  id,
  name: str(d.name, 'Untitled team'),
  description: str(d.description),
  departmentId: strOrNull(d.departmentId),
  managerIds: strList(d.managerIds),
  memberIds: strList(d.memberIds),
});

export const projectFromDoc = (id: string, d: Raw): Project => ({
  id,
  orgId: str(d.orgId),
  name: str(d.name, 'Untitled project'),
  description: str(d.description),
  ownerId: str(d.ownerId),
  managerId: strOrNull(d.managerId),
  teamId: strOrNull(d.teamId),
  memberIds: strList(d.memberIds),
  status: oneOf(d.status, PROJECT_STATUSES, 'active'),
  priority: oneOf(d.priority, PRIORITIES, 'none'),
  startDate: strOrNull(d.startDate),
  endDate: strOrNull(d.endDate),
  budgetMinutes: typeof d.budgetMinutes === 'number' && d.budgetMinutes >= 0 ? d.budgetMinutes : null,
  createdAt: toIso(d.createdAt) ?? '',
});

export const taskFromDoc = (id: string, d: Raw): OrgTask => ({
  id,
  orgId: str(d.orgId),
  projectId: str(d.projectId),
  title: str(d.title, 'Untitled task'),
  description: str(d.description),
  sectionId: strOrNull(d.sectionId),
  teamId: strOrNull(d.teamId),
  assigneeIds: strList(d.assigneeIds),
  createdById: str(d.createdById),
  status: oneOf(d.status, TASK_STATUSES, 'todo'),
  priority: oneOf(d.priority, PRIORITIES, 'none'),
  startDate: strOrNull(d.startDate),
  dueDate: strOrNull(d.dueDate),
  estimateMinutes: Math.max(0, num(d.estimateMinutes)),
  actualMinutes: Math.max(0, num(d.actualMinutes)),
  dependencyIds: strList(d.dependencyIds),
  labels: strList(d.labels),
  completedAt: toIso(d.completedAt) ?? null,
  completedById: strOrNull(d.completedById),
  repeat: repeatFromDoc(d.repeat),
  nextOccurrenceId: strOrNull(d.nextOccurrenceId),
  createdAt: toIso(d.createdAt) ?? '',
  updatedAt: toIso(d.updatedAt) ?? '',
});

const timeEntryFromDoc = (id: string, d: Raw, projectId: string, taskId: string): TimeEntry => ({
  id,
  userId: str(d.userId),
  orgId: str(d.orgId),
  date: str(d.date),
  overtime: d.overtime === true,
  startedAt: toIso(d.startedAt) ?? '',
  endedAt: toIso(d.endedAt) ?? null,
  minutes: Math.max(0, num(d.minutes)),
  note: str(d.note),
  projectId,
  taskId,
});

/* ---------------------------------------------------------------- paths */

const orgRef = (c: DataContext, orgId: string) => doc(c.db, 'organizations', orgId);
const col = (db: Firestore, ...segments: [string, ...string[]]) => collection(db, ...segments);
const membersCol = (c: DataContext, orgId: string) => col(c.db, 'organizations', orgId, 'members');
const projectsCol = (c: DataContext, orgId: string) => col(c.db, 'organizations', orgId, 'projects');
const tasksCol = (c: DataContext, orgId: string, projectId: string) => col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks');
const taskRef = (c: DataContext, orgId: string, projectId: string, taskId: string) => doc(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId);
const activityCol = (c: DataContext, orgId: string) => col(c.db, 'organizations', orgId, 'activity');

/** Live rows of a query. `parentId` is the id of the document a subcollection document belongs to (its organization). */
function listen<T>(q: ReturnType<typeof query>, map: (id: string, data: Raw, ref: { parentId?: string }) => T, onData: (rows: T[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => map(d.id, d.data(EST) as Raw, { parentId: d.ref.parent.parent?.id }))),
    (e) => onError(e),
  );
}

/* ----------------------------------------------------------------- reads */

/** One organization you belong to. `joinedAt` is when you joined it (ISO), used to open the first one you joined. */
export interface MyMembership { org: OrgDoc; role: OrgRole; joinedAt: string }

/**
 * Every organization you belong to, live. Memberships are found with the collection-group query on
 * `members` (the rules let you read your own membership records), then each organization is listened to.
 */
export function subscribeMyOrganizations(c: DataContext, onData: (rows: MyMembership[]) => void, onError: (e: Error) => void): Unsubscribe {
  const orgs = new Map<string, OrgDoc>();
  const roles = new Map<string, OrgRole>();
  const joined = new Map<string, string>();
  const orgUnsubs = new Map<string, Unsubscribe>();
  let ready = false;

  const emit = () => {
    if (!ready) return;
    const rows = [...roles.entries()]
      .filter(([id]) => orgs.has(id))
      .map(([id, role]) => ({ org: orgs.get(id)!, role, joinedAt: joined.get(id) ?? '' }))
      .sort((a, b) => a.org.name.localeCompare(b.org.name));
    onData(rows);
  };

  const unsubMembers = onSnapshot(
    query(collectionGroup(c.db, 'members'), where('userId', '==', c.uid)),
    (snap) => {
      const seen = new Set<string>();
      for (const d of snap.docs) {
        // Only organization memberships (organizations/{orgId}/members/{uid}); legacy group members are skipped.
        if (d.ref.parent.parent?.parent?.id !== 'organizations') continue;
        const orgId = d.ref.parent.parent?.id;
        if (!orgId) continue;
        seen.add(orgId);
        const member = memberFromDoc(c.uid, d.data(EST) as Raw);
        roles.set(orgId, member.role);
        joined.set(orgId, member.joinedAt);
        if (!orgUnsubs.has(orgId)) {
          orgUnsubs.set(orgId, onSnapshot(orgRef(c, orgId), (o) => {
            if (o.exists()) orgs.set(orgId, orgFromDoc(orgId, o.data(EST) as Raw)); else { orgs.delete(orgId); roles.delete(orgId); }
            emit();
          }, () => { orgs.delete(orgId); emit(); }));
        }
      }
      for (const [orgId, un] of orgUnsubs) if (!seen.has(orgId)) { un(); orgUnsubs.delete(orgId); roles.delete(orgId); orgs.delete(orgId); }
      ready = true;
      emit();
    },
    onError,
  );

  return () => { unsubMembers(); orgUnsubs.forEach((u) => u()); };
}

/** One organization, live. */
export function subscribeOrg(c: DataContext, orgId: string, onData: (org: OrgDoc | null) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(orgRef(c, orgId), (s) => onData(s.exists() ? orgFromDoc(orgId, s.data(EST) as Raw) : null), onError);
}

/** Your own role in one organization (null when you are not a member). */
export function subscribeMyMembership(c: DataContext, orgId: string, onData: (m: OrgMember | null) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(doc(membersCol(c, orgId), c.uid), (s) => onData(s.exists() ? memberFromDoc(c.uid, s.data(EST) as Raw) : null), onError);
}

export function subscribeMembers(c: DataContext, orgId: string, onData: (m: OrgMember[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(query(membersCol(c, orgId)), (id, d) => memberFromDoc(id, d), onData, onError);
}

/** Pending email invitations for the organization (owners, admins and managers). */
export function subscribeOrgInvites(c: DataContext, orgId: string, onData: (i: OrgInvite[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(query(col(c.db, 'organizations', orgId, 'invites'), where('status', '==', 'pending')), (id, d) => inviteFromDoc(id, d, orgId), onData, onError);
}

/** Pending invitations addressed to the signed-in email. Needs a verified address (the rules check it). */
export function subscribeMyInvites(c: DataContext, email: string, onData: (i: OrgInvite[]) => void, onError: (e: Error) => void): Unsubscribe {
  const address = email.trim().toLowerCase();
  return listen(
    query(collectionGroup(c.db, 'invites'), where('email', '==', address), where('status', '==', 'pending')),
    (id, d, ref) => inviteFromDoc(id, d, ref.parentId ?? ''),
    onData,
    onError,
  );
}

/**
 * Join codes of one organization (owners and admins; the rules allow this list only with the orgId filter).
 * Expired codes are still returned: the caller filters them, so it can show when they lapsed.
 */
export function subscribeJoinCodes(c: DataContext, orgId: string, onData: (codes: JoinCode[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(col(c.db, 'org_invites'), where('orgId', '==', orgId)),
    (code, d) => ({ code, orgId: str(d.orgId), role: oneOf(d.role, ORG_ROLES, 'member'), expiresAt: toIso(d.expiresAt) ?? '', createdBy: str(d.createdBy), createdAt: toIso(d.createdAt) ?? '' }),
    onData,
    onError,
  );
}

export function subscribeDepartments(c: DataContext, orgId: string, onData: (d: Department[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(query(col(c.db, 'organizations', orgId, 'departments')), (id, d) => departmentFromDoc(id, d), onData, onError);
}

export function subscribeTeams(c: DataContext, orgId: string, onData: (t: Team[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(query(col(c.db, 'organizations', orgId, 'teams')), (id, d) => teamFromDoc(id, d), onData, onError);
}

/**
 * Projects you can see. Staff (owner, admin, manager, member) see all of them. A guest sees the projects
 * they are a member of (the rules allow exactly this query for guests).
 */
export function subscribeProjects(c: DataContext, orgId: string, staff: boolean, onData: (p: Project[]) => void, onError: (e: Error) => void): Unsubscribe {
  const q = staff ? query(projectsCol(c, orgId)) : query(projectsCol(c, orgId), where('memberIds', 'array-contains', c.uid));
  return listen(q, (id, d) => projectFromDoc(id, d), onData, onError);
}

export function subscribeProject(c: DataContext, orgId: string, projectId: string, onData: (p: Project | null) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(doc(projectsCol(c, orgId), projectId), (s) => onData(s.exists() ? projectFromDoc(projectId, s.data(EST) as Raw) : null), onError);
}

/**
 * Tasks of one project. Staff see every task; a guest sees only the tasks assigned to them (the rules allow
 * exactly this filter for guests). Sorted newest first on the client.
 */
export function subscribeProjectTasks(c: DataContext, orgId: string, projectId: string, staff: boolean, onData: (t: OrgTask[]) => void, onError: (e: Error) => void): Unsubscribe {
  const q = staff ? query(tasksCol(c, orgId, projectId)) : query(tasksCol(c, orgId, projectId), where('assigneeIds', 'array-contains', c.uid));
  return listen(q, (id, d) => taskFromDoc(id, d), (rows) => onData(rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt))), onError);
}

export function subscribeMilestones(c: DataContext, orgId: string, projectId: string, onData: (m: Milestone[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(col(c.db, 'organizations', orgId, 'projects', projectId, 'milestones')),
    (id, d): Milestone => ({ id, name: str(d.name, 'Milestone'), dueDate: strOrNull(d.dueDate), done: d.done === true }),
    (rows) => onData(rows.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))),
    onError,
  );
}

export function subscribeSections(c: DataContext, orgId: string, projectId: string, onData: (s: Section[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(col(c.db, 'organizations', orgId, 'projects', projectId, 'sections')),
    (id, d): Section => ({ id, name: str(d.name, 'Section'), order: num(d.order) }),
    (rows) => onData(rows.sort((a, b) => a.order - b.order)),
    onError,
  );
}

/** Every task assigned to you, across the organizations you belong to. The caller filters by organization. */
export function subscribeAssignedToMe(c: DataContext, onData: (t: OrgTask[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(collectionGroup(c.db, 'tasks'), where('assigneeIds', 'array-contains', c.uid)),
    (id, d) => taskFromDoc(id, d),
    (rows) => onData(rows.filter((t) => t.orgId !== '')),
    onError,
  );
}

/** Tasks you created in one organization. */
export function subscribeCreatedByMe(c: DataContext, orgId: string, onData: (t: OrgTask[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(collectionGroup(c.db, 'tasks'), where('createdById', '==', c.uid), where('orgId', '==', orgId)),
    (id, d) => taskFromDoc(id, d),
    onData,
    onError,
  );
}

export function subscribeSubtasks(c: DataContext, orgId: string, projectId: string, taskId: string, onData: (s: Subtask[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'subtasks')),
    (id, d): Subtask => ({ id, title: str(d.title), done: d.done === true, createdById: str(d.createdById) }),
    onData,
    onError,
  );
}

export function subscribeComments(c: DataContext, orgId: string, projectId: string, taskId: string, onData: (cs: TaskComment[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'comments')),
    (id, d): TaskComment => ({ id, authorId: str(d.authorId), body: str(d.body), createdAt: toIso(d.createdAt) ?? '', editedAt: toIso(d.editedAt) ?? null }),
    (rows) => onData(rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt))),
    onError,
  );
}

export function subscribeAttachments(c: DataContext, orgId: string, projectId: string, taskId: string, onData: (a: Attachment[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'attachments')),
    (id, d): Attachment => ({
      id,
      kind: d.kind === 'file' ? 'file' : 'link',
      name: str(d.name, 'Link'),
      url: str(d.url),
      storagePath: str(d.storagePath),
      contentType: str(d.contentType),
      size: typeof d.size === 'number' ? d.size : 0,
      createdById: str(d.createdById),
      createdAt: toIso(d.createdAt) ?? '',
    }),
    (rows) => onData(rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt))),
    onError,
  );
}

/**
 * Your own time entries in one organization, from `fromDay` to `toDay` (YYYY-MM-DD, both included), across every project
 * and task. A collection-group query: the rules let it through only when it is filtered on your own id.
 */
export function subscribeMyEntries(c: DataContext, orgId: string, fromDay: string, toDay: string, onData: (e: TimeEntry[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(
      collectionGroup(c.db, 'timeEntries'),
      where('userId', '==', c.uid), where('orgId', '==', orgId), where('date', '>=', fromDay), where('date', '<=', toDay),
    ),
    (id, d) => timeEntryFromDoc(id, d, str(d.projectId), str(d.taskId)),
    (rows) => onData(rows.sort((a, b) => a.startedAt.localeCompare(b.startedAt))),
    onError,
  );
}

/** Saves the organization's time policy. Owners and admins only (the rules check the shape). */
export async function setTimePolicy(c: DataContext, orgId: string, policy: TimePolicy): Promise<void> {
  await updateDoc(doc(c.db, 'organizations', orgId), { timePolicy: policy });
}

/**
 * Time entries of one task. Pass `mineOnly` for anyone who is not a project manager: the rules only allow a
 * list of your own entries (filtered on userId); managers may list everyone's.
 */
export function subscribeTimeEntries(c: DataContext, orgId: string, projectId: string, taskId: string, mineOnly: boolean, onData: (e: TimeEntry[]) => void, onError: (e: Error) => void): Unsubscribe {
  const base = col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'timeEntries');
  return listen(
    mineOnly ? query(base, where('userId', '==', c.uid)) : query(base),
    (id, d) => timeEntryFromDoc(id, d, projectId, taskId),
    (rows) => onData(rows.sort((a, b) => b.startedAt.localeCompare(a.startedAt))),
    onError,
  );
}

export function subscribeActivity(c: DataContext, orgId: string, onData: (a: ActivityEntry[]) => void, onError: (e: Error) => void): Unsubscribe {
  return listen(
    query(activityCol(c, orgId), orderBy('createdAt', 'desc'), fsLimit(50)),
    (id, d): ActivityEntry => ({
      id,
      actorId: str(d.actorId),
      actorName: str(d.actorName, 'Someone'),
      type: str(d.type),
      summary: str(d.summary),
      projectId: strOrNull(d.projectId),
      taskId: strOrNull(d.taskId),
      createdAt: toIso(d.createdAt) ?? '',
    }),
    onData,
    onError,
  );
}

/* ---------------------------------------------------------------- writes */

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
export const newInviteCode = (): string => {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
};
export const normalizeInviteCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, '');
export const isValidInviteCode = (code: string) => /^[A-Z0-9]{8}$/.test(code);
export const normalizeEmail = (raw: string) => raw.trim().toLowerCase();
export const isPlausibleEmail = (raw: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(raw));

const cleanName = (raw: string, max: number, label: string) => {
  const v = raw.trim();
  if (!v) throw new Error(`Give it a ${label}.`);
  if (v.length > max) throw new Error(`The ${label} can be ${max} characters at most.`);
  return v;
};

/** The organization and its owner membership, created in one batch (the rules need both). */
export async function createOrganization(c: DataContext, input: { name: string; description?: string; ownerName?: string }): Promise<string> {
  const name = cleanName(input.name, 80, 'name');
  const ref = doc(col(c.db, 'organizations'));
  const batch = writeBatch(c.db);
  const now = serverTimestamp();
  batch.set(ref, { id: ref.id, name, description: (input.description ?? '').trim().slice(0, 500), ownerId: c.uid, timeTrackingEnabled: true, createdAt: now, updatedAt: now });
  batch.set(doc(membersCol(c, ref.id), c.uid), { userId: c.uid, orgId: ref.id, role: 'owner', displayName: (input.ownerName ?? '').trim().slice(0, 80), joinedAt: now, joinedVia: 'owner' });
  await batch.commit();
  return ref.id;
}

/** Owners and admins edit the name, description, logo and time tracking. Logos are small data URLs. */
export async function updateOrganization(c: DataContext, orgId: string, patch: { name?: string; description?: string; timeTrackingEnabled?: boolean; logoDataUrl?: string | null }) {
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) data.name = cleanName(patch.name, 80, 'name');
  if (patch.description !== undefined) data.description = patch.description.trim().slice(0, 500);
  if (patch.timeTrackingEnabled !== undefined) data.timeTrackingEnabled = patch.timeTrackingEnabled;
  if (patch.logoDataUrl !== undefined) {
    if (patch.logoDataUrl !== null) {
      if (!/^data:image\/(png|jpeg|webp|gif);base64,/.test(patch.logoDataUrl)) throw new Error('The logo must be a PNG, JPEG, WebP or GIF image.');
      if (patch.logoDataUrl.length > 120_000) throw new Error('The logo is too large. Use an image under about 90 KB.');
    }
    data.logoDataUrl = patch.logoDataUrl;
  }
  await updateDoc(orgRef(c, orgId), data);
}

/**
 * Join with a code. The server checks the code (organization, role, expiry) and the organization's seat limit, and counts
 * the seat in the same step, so two people joining at once cannot both take the last free seat.
 */
export async function joinWithCode(c: DataContext, rawCode: string, displayName: string): Promise<string> {
  if (!c.uid) throw new Error('Sign in first.');
  const code = normalizeInviteCode(rawCode);
  if (!isValidInviteCode(code)) throw new Error('An invite code has 8 letters and numbers.');
  const res = await callOrgFunction<{ orgId: string; alreadyMember: boolean }>('joinOrgByCode', {
    code,
    displayName: displayName.trim().slice(0, 80),
  });
  return res.orgId;
}

/** Owners and admins create join codes. Only the owner can create a code that grants admin. */
export async function createJoinCode(c: DataContext, orgId: string, role: Exclude<OrgRole, 'owner'>, days = 7): Promise<string> {
  if ((role as OrgRole) === 'owner') throw new Error('An invite code cannot grant the owner role.');
  const code = newInviteCode();
  await setDoc(doc(c.db, 'org_invites', code), {
    orgId,
    role,
    expiresAt: new Date(Date.now() + days * 86_400_000),
    createdBy: c.uid,
    createdAt: serverTimestamp(),
  });
  return code;
}

export async function revokeJoinCode(c: DataContext, code: string) {
  await deleteDoc(doc(c.db, 'org_invites', code));
}

/**
 * Invites an address as a role. The server (createOrgInvite) writes the invitation with its link token and expiry, and
 * sends the email when a mail provider is set up. The rules refuse client-written invitations.
 */
export async function inviteByEmail(c: DataContext, input: { orgId: string; orgName: string; email: string; role: Exclude<OrgRole, 'owner'>; invitedByName: string }): Promise<{ inviteId: string; emailStatus: InviteEmailStatus }> {
  if (!c.uid) throw new Error('Sign in first.');
  const email = normalizeEmail(input.email);
  if (!isPlausibleEmail(email)) throw new Error('Enter a valid email address.');
  return callOrgFunction<{ inviteId: string; emailStatus: InviteEmailStatus }>('createOrgInvite', {
    orgId: input.orgId,
    email,
    role: input.role,
    invitedByName: input.invitedByName.trim().slice(0, 80),
  });
}

/** Sends a pending invitation again: a new link and a new expiry. The earlier link stops working. */
export async function resendInvite(orgId: string, inviteId: string): Promise<{ emailStatus: InviteEmailStatus }> {
  return callOrgFunction<{ emailStatus: InviteEmailStatus }>('resendOrgInvite', { orgId, inviteId });
}

/** Accepts an invitation from its email link. The server checks the token, the expiry and that the verified email matches. */
export async function acceptInviteByToken(token: string): Promise<{ orgId: string; alreadyMember: boolean }> {
  return callOrgFunction<{ orgId: string; alreadyMember: boolean }>('acceptOrgInviteByToken', { token });
}

/**
 * Accepting an invitation from Organizations. The server checks the invitation, the verified email and the seat limit,
 * then joins the person and marks the invitation accepted in one transaction.
 */
export async function acceptInvite(c: DataContext, invite: OrgInvite, displayName: string): Promise<void> {
  if (!c.uid) throw new Error('Sign in first.');
  await callOrgFunction<{ orgId: string; alreadyMember: boolean }>('acceptOrgInviteById', {
    orgId: invite.orgId,
    inviteId: invite.id,
    displayName: displayName.trim().slice(0, 80),
  });
}

/** Deletes the organization (owner only). The server checks the typed name, Org Pro and the subscription, then deletes it. */
export async function deleteOrganization(orgId: string, confirmName: string): Promise<void> {
  await callOrgFunction<{ deleted: boolean }>('deleteOrganization', { orgId, confirmName });
}

/** The owner's copy of the organization's records, as JSON (the right of access). The server checks the owner. */
export async function exportOrganization(orgId: string): Promise<unknown> {
  return callOrgFunction<unknown>('exportOrganization', { orgId });
}

export async function declineInvite(c: DataContext, invite: OrgInvite) {
  await updateDoc(doc(col(c.db, 'organizations', invite.orgId, 'invites'), invite.id), { status: 'declined' });
}

export async function revokeInvite(c: DataContext, orgId: string, inviteId: string) {
  await deleteDoc(doc(col(c.db, 'organizations', orgId, 'invites'), inviteId));
}

/** Owners set any role except owner; admins set manager, member and guest. The rules enforce this. */
export async function setMemberRole(c: DataContext, orgId: string, uid: string, role: Exclude<OrgRole, 'owner'>) {
  if ((role as OrgRole) === 'owner') throw new Error('Ownership cannot be given away here.');
  await updateDoc(doc(membersCol(c, orgId), uid), { role });
}

export async function setMyDisplayName(c: DataContext, orgId: string, name: string) {
  await updateDoc(doc(membersCol(c, orgId), c.uid), { displayName: cleanName(name, 80, 'name') });
}

/**
 * Remove a member. Their place in teams and projects, and their assignments on tasks, are cleared first
 * (best effort, in batches), then their membership is deleted. Returns how many writes failed in the clean-up.
 */
export async function removeMember(c: DataContext, input: { orgId: string; uid: string; projects: Project[]; teams: Team[] }): Promise<{ failed: number }> {
  let failed = 0;
  for (const t of input.teams) {
    if (!t.memberIds.includes(input.uid) && !t.managerIds.includes(input.uid)) continue;
    await updateDoc(doc(col(c.db, 'organizations', input.orgId, 'teams'), t.id), { memberIds: arrayRemove(input.uid), managerIds: arrayRemove(input.uid) }).catch(() => { failed += 1; });
  }
  for (const p of input.projects) {
    const patch: Record<string, unknown> = {};
    if (p.memberIds.includes(input.uid)) patch.memberIds = arrayRemove(input.uid);
    if (p.managerId === input.uid) patch.managerId = null;
    if (Object.keys(patch).length) await updateDoc(doc(projectsCol(c, input.orgId), p.id), patch).catch(() => { failed += 1; });
    const assigned = await getDocs(query(tasksCol(c, input.orgId, p.id), where('assigneeIds', 'array-contains', input.uid))).catch(() => null);
    if (!assigned) { failed += 1; continue; }
    for (let i = 0; i < assigned.docs.length; i += 400) {
      const batch = writeBatch(c.db);
      assigned.docs.slice(i, i + 400).forEach((t) => batch.update(t.ref, { assigneeIds: arrayRemove(input.uid) }));
      await batch.commit().catch(() => { failed += 1; });
    }
  }
  // People who reported to the removed person have no reporting manager now, so their records stay editable.
  const reports = await getDocs(query(col(c.db, 'organizations', input.orgId, 'employees'), where('reportingManagerId', '==', input.uid))).catch(() => null);
  if (!reports) failed += 1;
  else {
    for (let i = 0; i < reports.docs.length; i += 400) {
      const batch = writeBatch(c.db);
      reports.docs.slice(i, i + 400).forEach((r) => batch.update(r.ref, { reportingManagerId: null, updatedAt: serverTimestamp() }));
      await batch.commit().catch(() => { failed += 1; });
    }
  }
  await deleteDoc(doc(membersCol(c, input.orgId), input.uid));
  return { failed };
}

/** Leave an organization (not as the owner). */
export async function leaveOrganization(c: DataContext, orgId: string) {
  await deleteDoc(doc(membersCol(c, orgId), c.uid));
}

/* ------------------------------------------------- departments and teams */

/**
 * A parent must be a top-level department other than the one being changed. The rules check the same on the write;
 * this check gives the person the reason before anything is sent.
 */
async function assertParentDepartment(c: DataContext, orgId: string, parentId: string, editingId: string | null) {
  if (editingId && parentId === editingId) throw new Error('A department cannot be its own parent.');
  const parent = await getDoc(doc(col(c.db, 'organizations', orgId, 'departments'), parentId));
  if (!parent.exists()) throw new Error('That department no longer exists.');
  if (str(parent.data().parentId)) throw new Error('Subdepartments sit one level under a department, so the parent must be a top-level department.');
}

async function hasSubdepartments(c: DataContext, orgId: string, departmentId: string): Promise<boolean> {
  const kids = await getDocs(query(col(c.db, 'organizations', orgId, 'departments'), where('parentId', '==', departmentId), fsLimit(1)));
  return !kids.empty;
}

/** Owners and admins. `parentId` places it under a top-level department; omit it for a top-level one. */
export async function createDepartment(c: DataContext, orgId: string, input: { name: string; description?: string; parentId?: string | null; managerIds?: string[] }) {
  const parentId = input.parentId || null;
  if (parentId) await assertParentDepartment(c, orgId, parentId, null);
  const ref = doc(col(c.db, 'organizations', orgId, 'departments'));
  await setDoc(ref, {
    id: ref.id,
    name: cleanName(input.name, 80, 'name'),
    description: (input.description ?? '').trim().slice(0, 300),
    parentId,
    managerIds: [...new Set(input.managerIds ?? [])],
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/**
 * Edit a department. A department with subdepartments stays top-level: moving it under another is refused.
 * Setting `parentId` to null makes it top-level again.
 */
export async function updateDepartment(c: DataContext, orgId: string, departmentId: string, patch: { name?: string; description?: string; managerIds?: string[]; parentId?: string | null }) {
  const data: Record<string, unknown> = {};
  if (patch.name !== undefined) data.name = cleanName(patch.name, 80, 'name');
  if (patch.description !== undefined) data.description = patch.description.trim().slice(0, 300);
  if (patch.managerIds !== undefined) data.managerIds = [...new Set(patch.managerIds)];
  if (patch.parentId !== undefined) {
    const parentId = patch.parentId || null;
    if (parentId) {
      await assertParentDepartment(c, orgId, parentId, departmentId);
      if (await hasSubdepartments(c, orgId, departmentId)) throw new Error('This department has subdepartments, so it stays at the top level.');
    }
    data.parentId = parentId;
  }
  await updateDoc(doc(col(c.db, 'organizations', orgId, 'departments'), departmentId), data);
}

/**
 * Delete a department. Its subdepartments must be moved or deleted first. Its teams stay, without a department,
 * in the same write as the delete.
 */
export async function deleteDepartment(c: DataContext, orgId: string, departmentId: string) {
  if (await hasSubdepartments(c, orgId, departmentId)) throw new Error('Move or delete its subdepartments first.');
  // Employee records lose the department first, so none points at a department that is gone.
  const people = await getDocs(query(col(c.db, 'organizations', orgId, 'employees'), where('departmentId', '==', departmentId)));
  for (let i = 0; i < people.docs.length; i += 400) {
    const batch = writeBatch(c.db);
    people.docs.slice(i, i + 400).forEach((p) => batch.update(p.ref, { departmentId: null, updatedAt: serverTimestamp() }));
    await batch.commit();
  }
  const teams = await getDocs(query(col(c.db, 'organizations', orgId, 'teams'), where('departmentId', '==', departmentId)));
  const batch = writeBatch(c.db);
  teams.forEach((t) => batch.update(t.ref, { departmentId: null }));
  batch.delete(doc(col(c.db, 'organizations', orgId, 'departments'), departmentId));
  await batch.commit();
}

export async function createTeam(c: DataContext, orgId: string, input: { name: string; description?: string; departmentId?: string | null; managerIds?: string[]; memberIds?: string[] }) {
  const ref = doc(col(c.db, 'organizations', orgId, 'teams'));
  await setDoc(ref, {
    id: ref.id,
    name: cleanName(input.name, 80, 'name'),
    description: (input.description ?? '').trim().slice(0, 300),
    departmentId: input.departmentId ?? null,
    managerIds: [...new Set(input.managerIds ?? [])],
    memberIds: [...new Set(input.memberIds ?? [])],
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateTeam(c: DataContext, orgId: string, teamId: string, patch: Partial<Pick<Team, 'name' | 'description' | 'departmentId' | 'managerIds' | 'memberIds'>>) {
  const data: Record<string, unknown> = {};
  if (patch.name !== undefined) data.name = cleanName(patch.name, 80, 'name');
  if (patch.description !== undefined) data.description = patch.description.trim().slice(0, 300);
  if (patch.departmentId !== undefined) data.departmentId = patch.departmentId;
  if (patch.managerIds !== undefined) data.managerIds = [...new Set(patch.managerIds)];
  if (patch.memberIds !== undefined) data.memberIds = [...new Set(patch.memberIds)];
  await updateDoc(doc(col(c.db, 'organizations', orgId, 'teams'), teamId), data);
}

export async function deleteTeam(c: DataContext, orgId: string, teamId: string) {
  await deleteDoc(doc(col(c.db, 'organizations', orgId, 'teams'), teamId));
}

/* -------------------------------------------------------------- projects */

export interface ProjectInput {
  name: string;
  description?: string;
  managerId?: string | null;
  teamId?: string | null;
  memberIds?: string[];
  status?: ProjectStatus;
  priority?: OrgPriority;
  startDate?: string | null;
  endDate?: string | null;
}

const dayOrNull = (v: string | null | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/** Creating a project: owners, admins and managers. The creator becomes the project owner. */
export async function createProject(c: DataContext, orgId: string, input: ProjectInput): Promise<string> {
  const ref = doc(projectsCol(c, orgId));
  const start = dayOrNull(input.startDate);
  const end = dayOrNull(input.endDate);
  if (start && end && end < start) throw new Error('The end date is before the start date.');
  await setDoc(ref, {
    id: ref.id,
    orgId,
    name: cleanName(input.name, 120, 'name'),
    description: (input.description ?? '').trim().slice(0, 2000),
    ownerId: c.uid,
    managerId: input.managerId ?? null,
    teamId: input.teamId ?? null,
    memberIds: [...new Set(input.memberIds ?? [])],
    status: input.status ?? 'active',
    priority: input.priority ?? 'none',
    startDate: start,
    endDate: end,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateProject(c: DataContext, orgId: string, projectId: string, patch: Partial<ProjectInput>) {
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) data.name = cleanName(patch.name, 120, 'name');
  if (patch.description !== undefined) data.description = patch.description.trim().slice(0, 2000);
  if (patch.managerId !== undefined) data.managerId = patch.managerId;
  if (patch.teamId !== undefined) data.teamId = patch.teamId;
  if (patch.memberIds !== undefined) data.memberIds = [...new Set(patch.memberIds)];
  if (patch.status !== undefined) data.status = patch.status;
  if (patch.priority !== undefined) data.priority = patch.priority;
  if (patch.startDate !== undefined) data.startDate = dayOrNull(patch.startDate);
  if (patch.endDate !== undefined) data.endDate = dayOrNull(patch.endDate);
  await updateDoc(doc(projectsCol(c, orgId), projectId), data);
}

export async function deleteProject(c: DataContext, orgId: string, projectId: string) {
  await deleteDoc(doc(projectsCol(c, orgId), projectId));
}

export async function upsertMilestone(c: DataContext, orgId: string, projectId: string, m: { id?: string; name: string; dueDate?: string | null; done?: boolean }) {
  const ref = doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'milestones'), m.id);
  await setDoc(ref, { name: cleanName(m.name, 120, 'name'), dueDate: dayOrNull(m.dueDate), done: m.done === true, updatedAt: serverTimestamp() }, { merge: true });
  return ref.id;
}

export async function deleteMilestone(c: DataContext, orgId: string, projectId: string, id: string) {
  await deleteDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'milestones'), id));
}

export async function upsertSection(c: DataContext, orgId: string, projectId: string, s: { id?: string; name: string; order?: number }) {
  const ref = doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'sections'), s.id);
  await setDoc(ref, { name: cleanName(s.name, 80, 'name'), order: s.order ?? Date.now(), updatedAt: serverTimestamp() }, { merge: true });
  return ref.id;
}

export async function deleteSection(c: DataContext, orgId: string, projectId: string, id: string) {
  await deleteDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'sections'), id));
}

/* ----------------------------------------------------------------- tasks */

export interface TaskInput {
  title: string;
  description?: string;
  sectionId?: string | null;
  teamId?: string | null;
  assigneeIds?: string[];
  status?: OrgTaskStatus;
  priority?: OrgPriority;
  startDate?: string | null;
  dueDate?: string | null;
  estimateMinutes?: number;
  dependencyIds?: string[];
  labels?: string[];
  repeat?: OrgRepeat | null;
}

const minutes = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), 100_000) : 0);

/**
 * Tells people about a task change. Best effort: a notification that cannot be written is logged and never
 * fails the change it reports. The actor's name comes from their membership, so the text says who acted.
 */
async function tellPeople(c: DataContext, orgId: string, projectId: string, taskId: string, taskTitle: string, kind: 'assigned' | 'completed', recipients: string[]) {
  if (recipients.length === 0) return;
  try {
    const me = await getDoc(doc(col(c.db, 'organizations', orgId, 'members'), c.uid));
    const actor = me.exists() ? str(me.data().displayName) : '';
    const notice = kind === 'assigned' ? assignedNotice(taskTitle, actor) : completedNotice(taskTitle, actor);
    await notifyPeople(c, recipients, { orgId, type: kind === 'assigned' ? 'task.assigned' : 'task.completed', ...notice, link: taskLink(orgId, projectId, taskId) });
  } catch (e) {
    console.warn('Could not send a task notification', e);
  }
}

/** Staff with project access create tasks. The creator is recorded and never changes. */
export async function createTask(c: DataContext, orgId: string, projectId: string, input: TaskInput): Promise<string> {
  const ref = doc(tasksCol(c, orgId, projectId));
  const start = dayOrNull(input.startDate);
  const due = dayOrNull(input.dueDate);
  if (start && due && due < start) throw new Error('The due date is before the start date.');
  const problem = repeatProblem(input.repeat, due);
  if (problem) throw new Error(problem);
  const title = cleanName(input.title, 300, 'title');
  const assignees = [...new Set(input.assigneeIds ?? [])];
  await setDoc(ref, {
    orgId,
    projectId,
    title,
    description: (input.description ?? '').trim().slice(0, 5000),
    sectionId: input.sectionId ?? null,
    teamId: input.teamId ?? null,
    assigneeIds: assignees,
    createdById: c.uid,
    status: input.status ?? 'todo',
    priority: input.priority ?? 'none',
    startDate: start,
    dueDate: due,
    estimateMinutes: minutes(input.estimateMinutes),
    actualMinutes: 0,
    dependencyIds: [...new Set(input.dependencyIds ?? [])],
    labels: [...new Set((input.labels ?? []).map((l) => l.trim()).filter(Boolean))].slice(0, 20),
    repeat: input.repeat ? { frequency: input.repeat.frequency, interval: input.repeat.interval } : null,
    nextOccurrenceId: null,
    completedAt: null,
    completedById: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await tellPeople(c, orgId, projectId, ref.id, title, 'assigned', newlyAssigned([], assignees, c.uid));
  return ref.id;
}

/**
 * Edit a task. Staff with access (`fullAccess`) can change any field. An assignee changes only their own
 * progress: status, the estimate, and (through time entries) actual minutes. The rules reject anything else.
 */
export async function updateTask(c: DataContext, orgId: string, projectId: string, taskId: string, patch: Partial<TaskInput>, fullAccess: boolean) {
  const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
  // The task as it is now, read when a notification may follow (new assignees, or a task being completed) and when
  // its due day or repeat rule changes, because a repeating task must keep a due day.
  const dueOrRepeat = fullAccess && (patch.dueDate !== undefined || patch.repeat !== undefined);
  const watching = (fullAccess && patch.assigneeIds !== undefined) || patch.status === 'done' || dueOrRepeat;
  const before = watching ? await getDoc(taskRef(c, orgId, projectId, taskId)) : null;
  if (patch.status !== undefined) {
    data.status = patch.status;
    data.completedAt = patch.status === 'done' ? serverTimestamp() : null;
    data.completedById = patch.status === 'done' ? c.uid : null;
  }
  if (fullAccess) {
    if (patch.title !== undefined) data.title = cleanName(patch.title, 300, 'title');
    if (patch.description !== undefined) data.description = patch.description.trim().slice(0, 5000);
    if (patch.sectionId !== undefined) data.sectionId = patch.sectionId;
    if (patch.teamId !== undefined) data.teamId = patch.teamId;
    if (patch.assigneeIds !== undefined) data.assigneeIds = [...new Set(patch.assigneeIds)];
    if (patch.priority !== undefined) data.priority = patch.priority;
    if (patch.startDate !== undefined) data.startDate = dayOrNull(patch.startDate);
    if (patch.dueDate !== undefined) data.dueDate = dayOrNull(patch.dueDate);
    if (dueOrRepeat) {
      // The task after this change: its new due day and rule, or the ones it has now.
      const stored: Record<string, unknown> = before?.exists() ? before.data() : {};
      const due = patch.dueDate !== undefined ? dayOrNull(patch.dueDate) : dayOrNull(str(stored.dueDate) || null);
      const rule = patch.repeat !== undefined ? patch.repeat : repeatFromDoc(stored.repeat);
      const problem = repeatProblem(rule, due);
      if (problem) throw new Error(problem);
      if (patch.repeat !== undefined) data.repeat = patch.repeat ? { frequency: patch.repeat.frequency, interval: patch.repeat.interval } : null;
    }
    if (patch.dependencyIds !== undefined) data.dependencyIds = [...new Set(patch.dependencyIds)];
    if (patch.labels !== undefined) data.labels = [...new Set(patch.labels.map((l) => l.trim()).filter(Boolean))].slice(0, 20);
  }
  // Anyone who works on the task may set its estimate. The rules allow exactly this field for an assignee too.
  if (patch.estimateMinutes !== undefined) data.estimateMinutes = minutes(patch.estimateMinutes);
  await updateDoc(taskRef(c, orgId, projectId, taskId), data);

  if (before?.exists()) {
    const now = before.data();
    const title = str(now.title) || 'A task';
    if (fullAccess && patch.assigneeIds !== undefined) {
      await tellPeople(c, orgId, projectId, taskId, title, 'assigned', newlyAssigned(strList(now.assigneeIds), data.assigneeIds as string[], c.uid));
    }
    if (patch.status === 'done' && now.status !== 'done' && str(now.createdById) && str(now.createdById) !== c.uid) {
      await tellPeople(c, orgId, projectId, taskId, title, 'completed', [str(now.createdById)]);
    }
  }
}

/**
 * Creates the occurrence that follows a finished repeating task, at most once. Its id comes from the task and the
 * day it falls due, so two people who both see the finished task write the same document, never two. The copy
 * keeps the assignees, team, section, priority, labels, estimate and rule; it starts to do and at zero minutes.
 * Only staff who can edit the project's tasks reach this (the rules check the create and the link on the original).
 * Returns the new occurrence's id, or null when there is nothing to create.
 */
export async function createNextOccurrence(c: DataContext, orgId: string, projectId: string, origin: OrgTask): Promise<string | null> {
  if (!origin.repeat || origin.status !== 'done' || !origin.dueDate || origin.nextOccurrenceId) return null;
  const rule = origin.repeat;
  const dueDay = nextDueDay(origin.dueDate, rule);
  const id = occurrenceId(origin.id, dueDay);
  if (!(await getDoc(taskRef(c, orgId, projectId, id))).exists()) {
    await setDoc(taskRef(c, orgId, projectId, id), {
      orgId,
      projectId,
      title: origin.title,
      description: origin.description,
      sectionId: origin.sectionId,
      teamId: origin.teamId,
      assigneeIds: origin.assigneeIds,
      createdById: c.uid,
      status: 'todo',
      priority: origin.priority,
      startDate: nextStartDay(origin.startDate, origin.dueDate, dueDay),
      dueDate: dueDay,
      estimateMinutes: origin.estimateMinutes,
      actualMinutes: 0,
      dependencyIds: [],
      labels: origin.labels,
      repeat: { frequency: rule.frequency, interval: rule.interval },
      nextOccurrenceId: null,
      completedAt: null,
      completedById: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await updateDoc(taskRef(c, orgId, projectId, origin.id), { nextOccurrenceId: id });
  return id;
}

/** Delete a task: a project manager, or the staff member who created it. */
export async function deleteTask(c: DataContext, orgId: string, projectId: string, taskId: string) {
  await deleteDoc(taskRef(c, orgId, projectId, taskId));
}

/* -------------------------------------------- subtasks, comments, links */

export async function addSubtask(c: DataContext, orgId: string, projectId: string, taskId: string, title: string) {
  await setDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'subtasks')), { title: cleanName(title, 300, 'title'), done: false, createdById: c.uid, createdAt: serverTimestamp() });
}
export async function setSubtaskDone(c: DataContext, orgId: string, projectId: string, taskId: string, subtaskId: string, done: boolean) {
  await updateDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'subtasks'), subtaskId), { done });
}
export async function deleteSubtask(c: DataContext, orgId: string, projectId: string, taskId: string, subtaskId: string) {
  await deleteDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'subtasks'), subtaskId));
}

export async function addComment(c: DataContext, orgId: string, projectId: string, taskId: string, body: string) {
  const text = body.trim();
  if (!text) throw new Error('Write something before posting.');
  if (text.length > 4000) throw new Error('Comments can be 4000 characters at most.');
  await setDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'comments')), { authorId: c.uid, body: text, createdAt: serverTimestamp() });
}
export async function editComment(c: DataContext, orgId: string, projectId: string, taskId: string, commentId: string, body: string) {
  await updateDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'comments'), commentId), { body: body.trim(), editedAt: serverTimestamp() });
}
export async function deleteComment(c: DataContext, orgId: string, projectId: string, taskId: string, commentId: string) {
  await deleteDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'comments'), commentId));
}

/** Adds a link to a task. Only https addresses are accepted. */
export async function addAttachmentLink(c: DataContext, orgId: string, projectId: string, taskId: string, input: { name: string; url: string }) {
  const url = input.url.trim();
  if (!/^https:\/\/.+/.test(url)) throw new Error('Links must start with https://');
  await setDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'attachments')), {
    kind: 'link',
    name: (input.name.trim() || url).slice(0, 120),
    url: url.slice(0, 2000),
    createdById: c.uid,
    createdAt: serverTimestamp(),
  });
}

/**
 * Adds a file to a task. The file goes to Storage under the task's own folder, then its record is written
 * with the path, type and size. A file the rules would refuse is turned away before the upload starts.
 */
export async function addAttachmentFile(c: DataContext, storage: FirebaseStorage, orgId: string, projectId: string, taskId: string, file: File, maxBytes?: number): Promise<void> {
  const problem = attachmentProblem(file, maxBytes);
  if (problem) throw new Error(problem);
  const record = doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'attachments'));
  const path = attachmentStoragePath(orgId, projectId, taskId, record.id, file.name);
  await uploadBytes(storageRef(storage, path), file, { contentType: file.type, customMetadata: { uploadedBy: c.uid } });
  await setDoc(record, {
    kind: 'file',
    name: file.name.trim().slice(0, 120),
    storagePath: path,
    contentType: file.type,
    size: file.size,
    createdById: c.uid,
    createdAt: serverTimestamp(),
  });
}

/**
 * Reads a file's bytes through Storage. Each read is checked by the storage rules; a shared download link would
 * stay open after the person lost access to the task, so none is made.
 */
export async function readAttachmentFile(storage: FirebaseStorage, att: Attachment): Promise<Blob> {
  if (att.kind !== 'file' || !att.storagePath.startsWith('organizations/')) throw new Error('This attachment is not a file.');
  const bytes = await getBytes(storageRef(storage, att.storagePath));
  return new Blob([bytes], { type: att.contentType || 'application/octet-stream' });
}

/** Removes an attachment. A file is deleted from Storage first, so the record is never left pointing at nothing. */
export async function deleteAttachment(c: DataContext, storage: FirebaseStorage, orgId: string, projectId: string, taskId: string, att: Attachment) {
  if (att.kind === 'file') {
    try {
      await deleteObject(storageRef(storage, att.storagePath));
    } catch (e) {
      if ((e as { code?: string }).code !== 'storage/object-not-found') throw e;
    }
  }
  await deleteDoc(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'attachments'), att.id));
}

/* --------------------------------------------------------- time tracking */

/**
 * Start a timer on a task. One timer runs per person at a time: the active timer is kept on the user profile,
 * which the rules let only the user write. Returns the new entry id.
 */
export async function startTimer(
  c: DataContext, orgId: string, projectId: string, taskId: string, opts: { date?: string; overtime?: boolean } = {},
): Promise<string> {
  const date = opts.date ?? dayKey(new Date());
  if (!DAY_KEY.test(date)) throw new Error('Pick a valid date.');
  const ref = doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'timeEntries'));
  const batch = writeBatch(c.db);
  batch.set(ref, {
    userId: c.uid, orgId, projectId, taskId, date, overtime: opts.overtime === true,
    startedAt: serverTimestamp(), endedAt: null, minutes: 0, note: '', createdAt: serverTimestamp(),
  });
  batch.set(doc(c.db, 'user_profiles', c.uid), { activeTimer: { orgId, projectId, taskId, entryId: ref.id, startedAt: new Date().toISOString() } }, { merge: true });
  await batch.commit();
  return ref.id;
}

/**
 * Stop the running timer: the entry gets its end and minutes, the task's actual minutes grow by the same
 * amount, and the profile forgets the timer, all in one batch.
 */
export async function stopTimer(c: DataContext, timer: { orgId: string; projectId: string; taskId: string; entryId: string }, startedAtIso: string, note = '') {
  const elapsed = elapsedMinutes(startedAtIso, new Date().toISOString());
  const batch = writeBatch(c.db);
  const entry = doc(c.db, 'organizations', timer.orgId, 'projects', timer.projectId, 'tasks', timer.taskId, 'timeEntries', timer.entryId);
  batch.update(entry, { endedAt: serverTimestamp(), minutes: elapsed, note: note.trim().slice(0, 500), updatedAt: serverTimestamp() });
  batch.update(taskRef(c, timer.orgId, timer.projectId, timer.taskId), { actualMinutes: increment(elapsed), updatedAt: serverTimestamp() });
  batch.set(doc(c.db, 'user_profiles', c.uid), { activeTimer: null }, { merge: true });
  await batch.commit();
  return elapsed;
}

/** Record time you already spent: a finished entry, added to the task's actual minutes. */
export async function addManualTime(
  c: DataContext, orgId: string, projectId: string, taskId: string, input: { minutes: number; date: string; note?: string; overtime?: boolean },
) {
  const mins = minutes(input.minutes);
  if (mins <= 0) throw new Error('Enter how many minutes you worked.');
  if (mins > 24 * 60) throw new Error('A single entry can be a day (1440 minutes) at most.');
  if (!DAY_KEY.test(input.date)) throw new Error('Pick a valid date.');
  const start = new Date(`${input.date}T09:00:00`);
  if (Number.isNaN(start.getTime())) throw new Error('Pick a valid date.');
  const end = new Date(start.getTime() + mins * 60_000);
  const batch = writeBatch(c.db);
  batch.set(doc(col(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'timeEntries')), {
    userId: c.uid, orgId, projectId, taskId, date: input.date, overtime: input.overtime === true,
    startedAt: start, endedAt: end, minutes: mins, note: (input.note ?? '').trim().slice(0, 500), createdAt: serverTimestamp(),
  });
  batch.update(taskRef(c, orgId, projectId, taskId), { actualMinutes: increment(mins), updatedAt: serverTimestamp() });
  await batch.commit();
}

/** Delete one of your entries and take its minutes back off the task. */
export async function deleteTimeEntry(c: DataContext, orgId: string, projectId: string, taskId: string, entry: TimeEntry) {
  const batch = writeBatch(c.db);
  batch.delete(doc(c.db, 'organizations', orgId, 'projects', projectId, 'tasks', taskId, 'timeEntries', entry.id));
  if (entry.minutes > 0) batch.update(taskRef(c, orgId, projectId, taskId), { actualMinutes: increment(-entry.minutes), updatedAt: serverTimestamp() });
  await batch.commit();
}

/**
 * Time entries of several tasks, read on demand for reports. Only tasks with recorded time are read. The rules let
 * project managers (and owners and admins) read everyone's entries; a task whose entries are refused is returned
 * in `denied` rather than failing the whole report.
 */
export async function fetchTimeEntries(c: DataContext, tasks: OrgTask[]): Promise<{ entries: TimeEntry[]; denied: string[] }> {
  const withTime = tasks.filter((t) => t.actualMinutes > 0);
  const results = await Promise.all(withTime.map(async (t) => {
    try {
      const snap = await getDocs(collection(c.db, 'organizations', t.orgId, 'projects', t.projectId, 'tasks', t.id, 'timeEntries'));
      return { entries: snap.docs.map((d) => timeEntryFromDoc(d.id, d.data(EST) as Raw, t.projectId, t.id)), denied: null };
    } catch {
      return { entries: [] as TimeEntry[], denied: t.id };
    }
  }));
  return {
    entries: results.flatMap((r) => r.entries),
    denied: results.flatMap((r) => (r.denied ? [r.denied] : [])),
  };
}

/** Minutes between two ISO instants, rounded down, never negative. */
export function elapsedMinutes(startIso: string, endIso: string): number {
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 60_000) : 0;
}

/* --------------------------------------------------------------- activity */

/** Append an activity entry. Best effort: a failed log never fails the action it describes. */
export async function logActivity(c: DataContext, orgId: string, input: { type: string; summary: string; actorName?: string; projectId?: string | null; taskId?: string | null }) {
  try {
    await setDoc(doc(activityCol(c, orgId)), {
      actorId: c.uid,
      actorName: (input.actorName ?? '').trim().slice(0, 80),
      type: input.type,
      summary: input.summary.slice(0, 300),
      projectId: input.projectId ?? null,
      taskId: input.taskId ?? null,
      orgId,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Activity is a convenience feed; the action itself already succeeded.
  }
}

/** Batch helper for callers that want the activity write in the same batch as their change. */
export function activityInBatch(batch: WriteBatch, c: DataContext, orgId: string, input: { type: string; summary: string; actorName?: string }) {
  batch.set(doc(activityCol(c, orgId)), { actorId: c.uid, actorName: input.actorName ?? '', type: input.type, summary: input.summary, projectId: null, taskId: null, orgId, createdAt: serverTimestamp() });
}

