import { useEffect, useState } from 'react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import * as o from '@/data/orgsRepo';
import { progressOf } from '@/lib/orgLogic';

/** `logged` is the minutes logged on the project's tasks (the sum of their actual minutes). */
export type Progress = { done: number; total: number; percent: number; logged: number };

/**
 * Progress for each project (done tasks out of all tasks), from live task listeners. Only staff can read every
 * project's tasks, so for anyone else the map stays empty and the UI shows no progress.
 */
export function useProjectProgress(orgId: string, projectIds: string[], staff: boolean): Record<string, Progress> {
  const { user } = useAuth();
  const uid = user?.id ?? '';
  const [map, setMap] = useState<Record<string, Progress>>({});
  const key = `${uid}|${orgId}|${staff}|${projectIds.join(',')}`;

  useEffect(() => {
    if (!uid || !orgId || !staff || projectIds.length === 0) {
      setMap({});
      return;
    }
    const byProject: Record<string, Progress> = {};
    const unsubs = projectIds.map((projectId) =>
      o.subscribeProjectTasks({ db, uid }, orgId, projectId, true, (rows) => {
        byProject[projectId] = { ...progressOf(rows), logged: rows.reduce((sum, t) => sum + t.actualMinutes, 0) };
        setMap({ ...byProject });
      }, () => {
        delete byProject[projectId];
        setMap({ ...byProject });
      }),
    );
    return () => unsubs.forEach((u) => u());
    // Rebuilt from `key`, which lists everything the listeners depend on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return map;
}
