import { useEffect, useState } from 'react';
import { db } from '@/lib/firebase';
import { subscribeTaskLists } from '@/data/taskListRepo';
import type { TaskList } from '@/types/task';

/**
 * The signed-in user's task lists, live, in their order. Empty while loading, when nobody is signed in,
 * or when the lists cannot be read (the list menu then offers the default list only).
 */
export function useTaskLists(uid: string | null): TaskList[] {
  const [lists, setLists] = useState<TaskList[]>([]);
  useEffect(() => {
    if (!uid) return;
    return subscribeTaskLists({ db, uid }, setLists, () => setLists([]));
  }, [uid]);
  return uid ? lists : [];
}
