import { useEffect, useState } from 'react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeMilestones, subscribeNotes } from '@/data/repos';
import type { MilestoneDoc, NoteDoc } from '@/data/model';

interface Live<T> {
  data: T[];
  loading: boolean;
  error: Error | null;
}

/** One live Firestore listener, opened while the component using it is mounted. */
function useLive<T>(subscribe: typeof subscribeNotes | typeof subscribeMilestones, key: string): Live<T> {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [state, setState] = useState<Live<T>>({ data: [], loading: !!uid, error: null });

  useEffect(() => {
    if (!uid) {
      setState({ data: [], loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const unsub = (subscribe as any)(
      { db, uid },
      (data: T[]) => setState({ data, loading: false, error: null }),
      (error: Error) => setState((s) => ({ ...s, loading: false, error })),
    );
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, key]);

  return state;
}

export const useNotes = () => useLive<NoteDoc>(subscribeNotes, 'notes');
export const useMilestones = () => useLive<MilestoneDoc>(subscribeMilestones, 'milestones');
