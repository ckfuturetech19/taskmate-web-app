import { useEffect, useMemo, useState } from 'react';
import { db } from '@/lib/firebase';
import { subscribeGroupTasks } from '@/data/groupsRepo';
import { Task, Group } from '@/types/task';

/**
 * Live tasks of every group you belong to: one listener per group (the Android app's query).
 * Groups are capped by the app at 5 owned groups, so this stays a handful of listeners.
 */
export const useGroupTasks = (userId: string | null, groups: Group[]) => {
  const [byGroup, setByGroup] = useState<Record<string, Task[]>>({});
  const [error, setError] = useState<Error | null>(null);
  const ids = useMemo(() => groups.map((g) => g.id).sort().join('|'), [groups]);

  useEffect(() => {
    if (!userId || !ids) { setByGroup({}); return; }
    const unsubs = ids.split('|').map((groupId) =>
      subscribeGroupTasks({ db, uid: userId }, groupId, (tasks) => setByGroup((m) => ({ ...m, [groupId]: tasks })), (e) => setError(e)),
    );
    return () => unsubs.forEach((u) => u());
  }, [userId, ids]);

  const groupTasks = useMemo(() => Object.entries(byGroup).filter(([id]) => ids.split('|').includes(id)).flatMap(([, t]) => t), [byGroup, ids]);
  return { groupTasks, isLoading: false, error, refresh: async () => undefined };
};
