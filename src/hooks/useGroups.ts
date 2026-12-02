import { useEffect, useState } from 'react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeGroupTasks, subscribeMembers, subscribeMyGroups, type GroupDoc, type MemberDoc } from '@/data/groupsRepo';
import type { Task } from '@/types/task';

/** Groups you own plus groups you joined (where the database rules let the app find them). */
export const useMyGroups = () => {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [state, setState] = useState<{ groups: GroupDoc[]; loading: boolean; membershipsAvailable: boolean; error: Error | null }>({ groups: [], loading: !!uid, membershipsAvailable: true, error: null });
  useEffect(() => {
    if (!uid) { setState({ groups: [], loading: false, membershipsAvailable: true, error: null }); return; }
    setState((s) => ({ ...s, loading: true }));
    return subscribeMyGroups(
      { db, uid },
      (groups, meta) => setState({ groups, loading: false, membershipsAvailable: meta.membershipsAvailable, error: null }),
      (error) => setState((s) => ({ ...s, loading: false, error })),
    );
  }, [uid]);
  return state;
};

export const useGroupMembers = (groupId: string | undefined) => {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [state, setState] = useState<{ members: MemberDoc[]; loading: boolean; error: Error | null }>({ members: [], loading: true, error: null });
  useEffect(() => {
    if (!uid || !groupId) return;
    setState({ members: [], loading: true, error: null });
    return subscribeMembers({ db, uid }, groupId, (members) => setState({ members, loading: false, error: null }), (error) => setState({ members: [], loading: false, error }));
  }, [uid, groupId]);
  return state;
};

/** Live tasks of one group (the Android app's query). */
export const useGroupTasksOf = (groupId: string | undefined) => {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [state, setState] = useState<{ tasks: Task[]; loading: boolean; error: Error | null }>({ tasks: [], loading: true, error: null });
  useEffect(() => {
    if (!uid || !groupId) return;
    setState({ tasks: [], loading: true, error: null });
    return subscribeGroupTasks({ db, uid }, groupId, (tasks) => setState({ tasks, loading: false, error: null }), (error) => setState({ tasks: [], loading: false, error }));
  }, [uid, groupId]);
  return state;
};
