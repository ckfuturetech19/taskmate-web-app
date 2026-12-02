import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { subscribeTasks } from '@/data/repos';
import { Task } from '@/types/task';

/**
 * Live task list for the signed-in user: ONE Firestore listener on users/{uid}/tasks
 * (same query as the mobile app). Mobile-created tasks appear here in real time.
 * `isLoading` is true until the first snapshot; `isOffline` while serving from cache.
 */
export const useTaskData = (userId: string | null) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(!!userId);
  const [isOffline, setIsOffline] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!userId) {
      setTasks([]);
      setIsLoading(false);
      setError(null);
      return;
    }
    setIsLoading(true);
    const unsub = subscribeTasks(
      { db, uid: userId },
      (list, meta) => {
        setTasks(list);
        setIsOffline(meta.fromCache);
        setError(null);
        setIsLoading(false);
      },
      (e) => {
        setError(e);
        setIsLoading(false);
      },
    );
    return unsub;
  }, [userId]);

  // The listener keeps data fresh; kept for API compatibility with existing callers.
  const refresh = useCallback(async () => undefined, []);

  return { tasks, isLoading, isOffline, error, refresh };
};
