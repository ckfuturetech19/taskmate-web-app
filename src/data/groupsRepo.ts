/**
 * Groups, in exactly the shape the Android app uses:
 *   groups/{groupId}                   name, description, ownerId, joinCode, id, createdAt, updatedAt
 *   groups/{groupId}/members/{uid}     userId, groupId, role ('OWNER' | 'MEMBER'), joinedAt, id
 *   groups/{groupId}/tasks/{taskId}    task fields + groupId, isGroupTask, isDeleted (soft delete)
 * Joining goes through the `joinGroupWithCode` Cloud Function (members cannot add themselves).
 *
 * Both apps write and read the same documents, so a change on one side appears on the other.
 */
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocs,
  limit as fsLimit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Task } from '@/types/task';
import { requireAllowed, type DataContext } from './guard';
import { taskFromDoc, taskToDoc, toIso } from './model';

export const MAX_OWNED_GROUPS = 5; // same limit as the Android app (GroupRepository.maxGroupsAllowed)

export interface GroupDoc {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  joinCode: string;
  createdAt: string;
  /** Off until the owner turns it on (also for teams created before this field existed). */
  inviteLinkEnabled: boolean;
  /** Email addresses the owner has saved for the team. Nothing is emailed yet. */
  invitedEmails: string[];
}
export interface MemberDoc { userId: string; role: 'OWNER' | 'MEMBER'; joinedAt: string; displayName: string }

type Raw = Record<string, unknown>;
const EST = { serverTimestamps: 'estimate' } as const;

export const groupFromDoc = (id: string, d: Raw): GroupDoc => ({
  id,
  name: typeof d.name === 'string' ? d.name : '',
  description: typeof d.description === 'string' ? d.description : '',
  ownerId: typeof d.ownerId === 'string' ? d.ownerId : '',
  joinCode: typeof d.joinCode === 'string' ? d.joinCode : typeof d.code === 'string' ? d.code : '',
  createdAt: toIso(d.createdAt) ?? new Date(0).toISOString(),
  inviteLinkEnabled: d.inviteLinkEnabled === true,
  invitedEmails: Array.isArray(d.invitedEmails) ? d.invitedEmails.filter((x): x is string => typeof x === 'string') : [],
});

const groupsCol = (c: DataContext) => collection(c.db, 'groups');
const tasksCol = (c: DataContext, groupId: string) => collection(c.db, 'groups', groupId, 'tasks');
const membersCol = (c: DataContext, groupId: string) => collection(c.db, 'groups', groupId, 'members');

/* ------------------------------------------------------------------ reads */

/**
 * Groups you own (query by ownerId, as the Android app does) plus groups you joined, found through
 * your membership documents. Reading memberships across groups needs a Firestore rule that only
 * admins have today; where it is denied the list simply contains the groups you own.
 */
export function subscribeMyGroups(
  c: DataContext,
  onData: (groups: GroupDoc[], meta: { membershipsAvailable: boolean }) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  const owned = new Map<string, GroupDoc>();
  const joined = new Map<string, GroupDoc>();
  const memberUnsubs = new Map<string, Unsubscribe>();
  let membershipsAvailable = true;
  let ready = { owned: false, members: false };

  const emit = () => {
    if (!ready.owned) return;
    const all = new Map<string, GroupDoc>([...joined, ...owned]);
    onData([...all.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), { membershipsAvailable });
  };

  const unsubOwned = onSnapshot(
    query(groupsCol(c), where('ownerId', '==', c.uid)),
    (snap) => {
      owned.clear();
      snap.docs.forEach((d) => owned.set(d.id, groupFromDoc(d.id, d.data(EST))));
      ready = { ...ready, owned: true };
      emit();
    },
    onError,
  );

  const unsubMembers = onSnapshot(
    query(collectionGroup(c.db, 'members'), where('userId', '==', c.uid), fsLimit(25)),
    (snap) => {
      const ids = new Set(snap.docs.map((d) => d.ref.parent.parent?.id).filter((x): x is string => !!x));
      for (const [id, un] of memberUnsubs) if (!ids.has(id)) { un(); memberUnsubs.delete(id); joined.delete(id); }
      for (const id of ids) {
        if (memberUnsubs.has(id) || owned.has(id)) continue;
        memberUnsubs.set(id, onSnapshot(doc(groupsCol(c), id), (g) => {
          if (g.exists()) joined.set(id, groupFromDoc(id, g.data(EST))); else joined.delete(id);
          emit();
        }, () => { joined.delete(id); emit(); }));
      }
      ready = { ...ready, members: true };
      emit();
    },
    () => { membershipsAvailable = false; ready = { ...ready, members: true }; emit(); }, // permission-denied for non-admins today
  );

  return () => { unsubOwned(); unsubMembers(); memberUnsubs.forEach((u) => u()); };
}

export function subscribeMembers(c: DataContext, groupId: string, onData: (m: MemberDoc[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    membersCol(c, groupId),
    (snap) => onData(snap.docs.map((d) => {
      const x = d.data(EST) as Raw;
      return {
        userId: typeof x.userId === 'string' ? x.userId : d.id,
        role: String(x.role ?? '').toUpperCase() === 'OWNER' ? 'OWNER' : 'MEMBER', // older records may store it in another case
        joinedAt: toIso(x.joinedAt) ?? toIso(x.createdAt) ?? '',
        displayName: typeof x.displayName === 'string' ? x.displayName.trim() : '',
      } as MemberDoc;
    })),
    onError,
  );
}

/** Same query as the Android app (isDeleted == false, newest first). */
export function subscribeGroupTasks(c: DataContext, groupId: string, onData: (t: Task[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(tasksCol(c, groupId), where('isDeleted', '==', false), orderBy('createdAt', 'desc')),
    (snap) => onData(snap.docs.map((d) => ({ ...taskFromDoc(d.id, d.data(EST)), groupId, isGroupTask: true }))),
    onError,
  );
}

/* ----------------------------------------------------------------- writes */

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
export const newJoinCode = (): string => {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
};

export const normalizeJoinCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, '');
export const isValidJoinCode = (code: string) => /^[A-Z0-9]{8}$/.test(code);

/** Create a group and add yourself as OWNER in one atomic batch (same as the Android app). */
export async function createGroup(c: DataContext, input: { name: string; description?: string; ownerName?: string }, ownedCount: number): Promise<string> {
  await requireAllowed(c, 'group.manage');
  if (ownedCount >= MAX_OWNED_GROUPS) throw new Error(`You can own up to ${MAX_OWNED_GROUPS} groups.`);
  const name = input.name.trim();
  if (!name) throw new Error('Give the group a name.');
  const ref = doc(groupsCol(c));
  const now = serverTimestamp();
  const batch = writeBatch(c.db);
  batch.set(ref, { id: ref.id, name, description: (input.description ?? '').trim(), ownerId: c.uid, joinCode: newJoinCode(), createdAt: now, updatedAt: now });
  batch.set(doc(membersCol(c, ref.id), c.uid), { id: c.uid, userId: c.uid, groupId: ref.id, role: 'OWNER', ...(input.ownerName?.trim() ? { displayName: input.ownerName.trim().slice(0, 80) } : {}), joinedAt: now, createdAt: now });
  await batch.commit();
  return ref.id;
}

/** Join with an invite code through the server (members cannot add themselves). Returns the group id. */
export async function joinGroup(c: DataContext, rawCode: string): Promise<string> {
  await requireAllowed(c, 'group.manage');
  const code = normalizeJoinCode(rawCode);
  if (!isValidJoinCode(code)) throw new Error('An invite code has 8 letters and numbers.');
  const [{ getFunctions, httpsCallable, connectFunctionsEmulator }, { default: app }] = await Promise.all([import('firebase/functions'), import('@/lib/firebase')]);
  const fns = getFunctions(app);
  if (import.meta.env.VITE_USE_AUTH_EMULATOR === 'true') {
    try { connectFunctionsEmulator(fns, '127.0.0.1', 5001); } catch { /* already connected */ }
  }
  try {
    const res = await httpsCallable<{ joinCode: string }, { success: boolean; groupId: string; message?: string }>(fns, 'joinGroupWithCode')({ joinCode: code });
    return res.data.groupId;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    if (err.code === 'functions/not-found') throw new Error('No group has that invite code.');
    throw new Error(err.message || 'Could not join the group.');
  }
}

/**
 * Save your own display name on your membership record so other members see who you are.
 * Allowed by the rules only for your own record and only this one field. Best effort: returns false
 * (never throws) if it is not allowed yet.
 */
export async function saveMyMemberName(c: DataContext, groupId: string, name: string): Promise<boolean> {
  const n = name.trim().slice(0, 80);
  if (!n) return false;
  try { await updateDoc(doc(membersCol(c, groupId), c.uid), { displayName: n }); return true; } catch { return false; }
}

/** A member leaves; the owner cannot leave their own group (delete it instead). */
export async function leaveGroup(c: DataContext, groupId: string): Promise<void> {
  await requireAllowed(c, 'group.manage');
  await deleteDoc(doc(membersCol(c, groupId), c.uid));
}

/** Owner deletes the group together with its members and tasks (the Android app removes only the group document). */
export async function deleteGroup(c: DataContext, groupId: string): Promise<void> {
  await requireAllowed(c, 'group.manage');
  const [members, tasks] = await Promise.all([getDocs(membersCol(c, groupId)), getDocs(tasksCol(c, groupId))]);
  const refs = [...tasks.docs, ...members.docs].map((d) => d.ref);
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(c.db);
    refs.slice(i, i + 400).forEach((r) => b.delete(r));
    await b.commit();
  }
  await deleteDoc(doc(groupsCol(c), groupId));
}

/** Owner turns the invite link on or off. */
export async function setInviteLinkEnabled(c: DataContext, groupId: string, enabled: boolean): Promise<void> {
  await requireAllowed(c, 'group.manage');
  await updateDoc(doc(groupsCol(c), groupId), { inviteLinkEnabled: enabled, updatedAt: serverTimestamp() });
}

/** Owner makes a new invite code; the old code no longer matches the team. */
export async function resetJoinCode(c: DataContext, groupId: string): Promise<string> {
  await requireAllowed(c, 'group.manage');
  const joinCode = newJoinCode();
  await updateDoc(doc(groupsCol(c), groupId), { joinCode, updatedAt: serverTimestamp() });
  return joinCode;
}

/** Owner saves the email invitations for the team. Nothing is emailed yet. */
export async function saveEmailInvites(c: DataContext, groupId: string, emails: string[]): Promise<void> {
  await requireAllowed(c, 'group.manage');
  const clean = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))].slice(0, 50);
  await updateDoc(doc(groupsCol(c), groupId), { invitedEmails: clean, updatedAt: serverTimestamp() });
}

const PRIORITY_NAME = ['low', 'low', 'medium', 'high']; // the Android app maps none -> 'low'

export async function createGroupTask(c: DataContext, groupId: string, input: Partial<Task> & { title: string }): Promise<string> {
  await requireAllowed(c, 'task.create');
  if (input.deadline) await requireAllowed(c, 'task.deadline'); // a deadline is a Pro field
  const ref = doc(tasksCol(c, groupId));
  const base = taskToDoc(input);
  await setDoc(ref, {
    ...base,
    id: ref.id, // the Android app looks group tasks up by this field
    groupId,
    isGroupTask: true,
    priority: PRIORITY_NAME[(base.priorityLevel as number) ?? 0] ?? 'low',
    createdById: c.uid,
    isDeleted: false,
    isCompleted: input.isCompleted ?? false,
    fcmNotificationSent: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateGroupTask(c: DataContext, groupId: string, taskId: string, updates: Partial<Task>): Promise<void> {
  const keys = Object.keys(updates);
  const completionOnly = keys.every((k) => ['isCompleted', 'lastCompletedDate', 'isCompletedToday'].includes(k));
  const subtaskOnly = keys.length === 1 && keys[0] === 'subtasks';
  await requireAllowed(c, completionOnly ? 'task.complete' : subtaskOnly ? 'task.subtask' : 'task.update');
  if (updates.deadline !== undefined) await requireAllowed(c, 'task.deadline'); // only a write that carries a deadline value
  const base = taskToDoc(updates);
  if (base.priorityLevel !== undefined) base.priority = PRIORITY_NAME[base.priorityLevel as number] ?? 'low';
  await updateDoc(doc(tasksCol(c, groupId), taskId), { ...base, updatedAt: serverTimestamp() });
}

export async function deleteGroupTask(c: DataContext, groupId: string, taskId: string): Promise<void> {
  await requireAllowed(c, 'task.delete');
  await updateDoc(doc(tasksCol(c, groupId), taskId), { isDeleted: true, deletedAt: serverTimestamp(), updatedAt: serverTimestamp() });
}
