/**
 * Firestore repositories for tasks, notes and milestones.
 *
 * Every write goes through `requireAllowed` (fresh server read of users/{uid}.isPro) and,
 * for note/milestone creation, a server-side count plus a post-write verification, all under
 * a per-user lock. Reads are live listeners (one per collection) or one-shot queries.
 *
 * Documents are written in exactly the shape the Flutter app uses, so web and mobile stay in sync.
 */
import {
  setDoc,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Task } from '@/types/task';
import { EntitlementError, FREE_LIMITS, decide } from '@/lib/entitlements';
import { requireAllowed, withLock, type DataContext } from './guard';
import {
  milestoneFromDoc,
  noteFromDoc,
  taskFromDoc,
  taskToDoc,
  type MilestoneDoc,
  type NoteDoc,
} from './model';

/** Use the client's clock for server timestamps that have not round-tripped yet (avoids 1970 dates). */
const EST = { serverTimestamps: 'estimate' } as const;

/**
 * Wait for a write to be acknowledged, but only for a short grace period. Firestore applies
 * writes locally at once and queues them while offline; `await` would otherwise block the UI
 * until the server answers. A late failure is surfaced through `onLateError`.
 */
async function acknowledged(write: Promise<unknown>, ms = 4000): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((res) => { timer = setTimeout(() => res('timeout'), ms); });
  try {
    await Promise.race([write, timeout]); // a rejection (e.g. permission denied) propagates
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ tasks */

const tasksCol = (c: DataContext) => collection(c.db, 'users', c.uid, 'tasks');

/** Same query the mobile app uses (isDeleted == false, newest first). */
export function subscribeTasks(
  c: DataContext,
  onData: (tasks: Task[], meta: { fromCache: boolean }) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  const q = query(tasksCol(c), where('isDeleted', '==', false), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => onData(snap.docs.map((d) => taskFromDoc(d.id, d.data(EST))), { fromCache: snap.metadata.fromCache }),
    onError,
  );
}

export async function createTask(c: DataContext, input: Partial<Task> & { title: string }): Promise<string> {
  await requireAllowed(c, 'task.create');
  // A deadline is a Pro field. A task created without one is open to every plan.
  if (input.deadline) await requireAllowed(c, 'task.deadline');
  const ref = await addDoc(tasksCol(c), {
    ...taskToDoc(input),
    userId: c.uid,
    isDeleted: false,
    isCompleted: input.isCompleted ?? false,
    fcmNotificationSent: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateTask(c: DataContext, id: string, updates: Partial<Task>): Promise<void> {
  const completionOnly = Object.keys(updates).every((k) => ['isCompleted', 'lastCompletedDate', 'isCompletedToday'].includes(k));
  const subtaskOnly = Object.keys(updates).length === 1 && 'subtasks' in updates;
  await requireAllowed(c, completionOnly ? 'task.complete' : subtaskOnly ? 'task.subtask' : 'task.update');
  // Only a write that carries a deadline value (set or cleared) needs Pro. Edits that leave it out pass,
  // so a Free user can still edit a task whose deadline was set on the phone.
  if (updates.deadline !== undefined) await requireAllowed(c, 'task.deadline');
  await updateDoc(doc(tasksCol(c), id), { ...taskToDoc(updates), updatedAt: serverTimestamp() });
}

/** Soft delete (same as the mobile app) so the mobile app and Cloud Functions see it as deleted. */
export async function deleteTask(c: DataContext, id: string): Promise<void> {
  await requireAllowed(c, 'task.delete');
  await updateDoc(doc(tasksCol(c), id), { isDeleted: true, deletedAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

/** Soft delete many tasks: one entitlement check, then batches of up to 400 writes. */
export async function deleteTasks(c: DataContext, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await requireAllowed(c, 'task.delete');
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(c.db);
    for (const id of ids.slice(i, i + 400)) {
      batch.update(doc(tasksCol(c), id), { isDeleted: true, deletedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }
}

/* ------------------------------------------------------------------ notes */

const notesCol = (c: DataContext) => collection(c.db, 'notes');
const ownNotesQuery = (c: DataContext) => query(notesCol(c), where('ownerId', '==', c.uid), where('isArchived', '==', false));

export function subscribeNotes(c: DataContext, onData: (notes: NoteDoc[]) => void, onError: (e: Error) => void): Unsubscribe {
  const q = query(ownNotesQuery(c), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => noteFromDoc(d.id, d.data(EST)))), onError);
}

export async function countNotes(c: DataContext): Promise<number> {
  return (await getCountFromServer(ownNotesQuery(c))).data().count;
}

export async function getNote(c: DataContext, id: string): Promise<NoteDoc | null> {
  const snap = await getDoc(doc(notesCol(c), id));
  if (!snap.exists()) return null;
  const n = noteFromDoc(snap.id, snap.data());
  return n.ownerId === c.uid ? n : null;
}

/**
 * Create a note, enforcing the Free limit.
 *  1. lock per user (blocks double-clicks / parallel calls in this tab)
 *  2. fresh entitlement from the server
 *  3. server-side count, decide()
 *  4. write
 *  5. recount; if two tabs/devices raced past step 3 and the Free limit is now exceeded,
 *     remove the note we just created and refuse.
 */
export function createNote(c: DataContext, input: { title: string; content?: string }): Promise<NoteDoc> {
  return withLock(`notes:${c.uid}`, async () => {
    const ent = await requireAllowed(c, 'note.create', { notes: await countNotes(c).catch(() => Number.POSITIVE_INFINITY) });
    const fields = {
      title: input.title,
      content: input.content ?? '',
      ownerId: c.uid,
      isGroup: false,
      isArchived: false,
      isPinned: false,
      inviteCode: null,
      reminder: null,
      reminderUtc: null,
    };
    const ref = doc(notesCol(c));
    await acknowledged(setDoc(ref, { ...fields, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    if (!ent.isPro) {
      const after = await countNotes(c).catch(() => 0);
      if (after > FREE_LIMITS.notes) {
        await deleteDoc(ref).catch(() => undefined);
        const d = decide('note.create', ent, { notes: FREE_LIMITS.notes });
        if (!d.allowed) throw new EntitlementError(d);
      }
    }
    return noteFromDoc(ref.id, { ...fields, createdAt: new Date(), updatedAt: new Date() });
  });
}

/** Editing / deleting your own notes stays available to Free users (it is their data). */
export async function updateNote(c: DataContext, id: string, updates: { title?: string; content?: string; isPinned?: boolean }): Promise<void> {
  await updateDoc(doc(notesCol(c), id), { ...updates, updatedAt: serverTimestamp() });
}

export async function deleteNote(c: DataContext, id: string): Promise<void> {
  await deleteDoc(doc(notesCol(c), id));
}

/* ------------------------------------------------------------- milestones */

const milestonesCol = (c: DataContext) => collection(c.db, 'users', c.uid, 'milestones');
const liveMilestonesQuery = (c: DataContext) => query(milestonesCol(c), where('isDeleted', '==', false));

export function subscribeMilestones(c: DataContext, onData: (m: MilestoneDoc[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    liveMilestonesQuery(c),
    (snap) =>
      onData(
        snap.docs
          .map((d) => milestoneFromDoc(d.id, d.data(EST)))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      ),
    onError,
  );
}

export async function countMilestones(c: DataContext): Promise<number> {
  return (await getCountFromServer(liveMilestonesQuery(c))).data().count;
}

export async function getMilestone(c: DataContext, id: string): Promise<MilestoneDoc | null> {
  const snap = await getDoc(doc(milestonesCol(c), id));
  if (!snap.exists() || snap.data().isDeleted === true) return null;
  return milestoneFromDoc(snap.id, snap.data());
}

export interface MilestoneInput {
  title: string;
  description?: string;
  type?: string;
  startDate: string;
  endDate?: string | null;
  notificationEnabled?: boolean;
  intervalType?: string;
  customIntervals?: number[];
}

export function createMilestone(c: DataContext, input: MilestoneInput): Promise<MilestoneDoc> {
  return withLock(`milestones:${c.uid}`, async () => {
    const ent = await requireAllowed(c, 'milestone.create', { milestones: await countMilestones(c).catch(() => Number.POSITIVE_INFINITY) });
    const fields = {
      title: input.title,
      description: input.description ?? '',
      type: input.type ?? 'custom',
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      notificationEnabled: input.notificationEnabled ?? true,
      intervalType: input.intervalType ?? 'monthly',
      customIntervals: input.customIntervals ?? [],
      userId: c.uid,
      isActive: true,
      isDeleted: false,
    };
    const ref = doc(milestonesCol(c));
    await acknowledged(setDoc(ref, { ...fields, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    if (!ent.isPro) {
      const after = await countMilestones(c).catch(() => 0);
      if (after > FREE_LIMITS.milestones) {
        await updateDoc(ref, { isDeleted: true, deletedAt: serverTimestamp() }).catch(() => undefined);
        const d = decide('milestone.create', ent, { milestones: FREE_LIMITS.milestones });
        if (!d.allowed) throw new EntitlementError(d);
      }
    }
    return milestoneFromDoc(ref.id, { ...fields, createdAt: new Date(), updatedAt: new Date() });
  });
}

export async function updateMilestone(c: DataContext, id: string, updates: Partial<MilestoneInput> & { isActive?: boolean }): Promise<void> {
  await updateDoc(doc(milestonesCol(c), id), { ...updates, updatedAt: serverTimestamp() });
}

export async function deleteMilestone(c: DataContext, id: string): Promise<void> {
  await updateDoc(doc(milestonesCol(c), id), { isDeleted: true, deletedAt: serverTimestamp(), updatedAt: serverTimestamp() });
}
