/**
 * Task lists for Tasks mode: users/{uid}/task_lists/{id} { name, order, createdAt }.
 * Tasks point at a list with `listId`; tasks without one belong to the default list,
 * which has no document of its own. Writes go through the same entitlement guard as tasks.
 */
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc, type Unsubscribe } from 'firebase/firestore';
import type { TaskList } from '@/types/task';
import { requireAllowed, type DataContext } from './guard';
import { toIso } from './model';
import { deleteTasks } from './repos';

const listsCol = (c: DataContext) => collection(c.db, 'users', c.uid, 'task_lists');

/** Live lists, in manual order (lists created before `order` existed sort by creation time). */
export function subscribeTaskLists(c: DataContext, onData: (lists: TaskList[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    listsCol(c),
    (snap) => {
      const lists = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: typeof data.name === 'string' ? data.name : 'Untitled list',
          order: typeof data.order === 'number' ? data.order : 0,
          createdAt: toIso(data.createdAt) ?? new Date(0).toISOString(),
        } satisfies TaskList;
      });
      onData(lists.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)));
    },
    onError,
  );
}

export async function createTaskList(c: DataContext, name: string): Promise<string> {
  await requireAllowed(c, 'task.create');
  const ref = await addDoc(listsCol(c), { name: name.trim(), order: Date.now(), createdAt: serverTimestamp() });
  return ref.id;
}

export async function renameTaskList(c: DataContext, id: string, name: string): Promise<void> {
  await requireAllowed(c, 'task.update');
  await updateDoc(doc(listsCol(c), id), { name: name.trim() });
}

/** Deleting a list also deletes (soft, like every task delete) the tasks it holds. */
export async function deleteTaskList(c: DataContext, id: string, taskIds: string[]): Promise<void> {
  await deleteTasks(c, taskIds);
  await requireAllowed(c, 'task.delete');
  await deleteDoc(doc(listsCol(c), id));
}
