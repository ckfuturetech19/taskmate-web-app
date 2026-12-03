/**
 * Planning: weekly allocations and project budgets. Firestore layout, enforced by ../../taskmate/firestore.rules:
 *
 *   organizations/{orgId}/allocations/{projectId}_{uid}_{weekStart}   projectId, uid, weekStart, minutes, updatedBy, updatedAt
 *   organizations/{orgId}/projects/{projectId}  budgetMinutes (optional; null or minutes)
 *
 * An allocation is written by the project's managers and is removed by setting it to zero minutes.
 */
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, type Unsubscribe } from 'firebase/firestore';
import { allocationIdOf } from '../lib/orgPlan';
import type { DataContext } from './guard';

export interface Allocation {
  id: string;
  projectId: string;
  uid: string;
  weekStart: string;
  minutes: number;
}

type Raw = Record<string, unknown>;
const EST = { serverTimestamps: 'estimate' } as const;

export const allocationFromDoc = (id: string, d: Raw): Allocation => ({
  id,
  projectId: typeof d.projectId === 'string' ? d.projectId : '',
  uid: typeof d.uid === 'string' ? d.uid : '',
  weekStart: typeof d.weekStart === 'string' ? d.weekStart : '',
  minutes: typeof d.minutes === 'number' && d.minutes > 0 ? d.minutes : 0,
});

const allocCol = (c: DataContext, orgId: string) => collection(c.db, 'organizations', orgId, 'allocations');

/** The signed-in person's allocations for one week, on every project. */
export function subscribeMyWeek(
  c: DataContext,
  orgId: string,
  weekStart: string,
  onData: (rows: Allocation[]) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(allocCol(c, orgId), where('uid', '==', c.uid), where('weekStart', '==', weekStart)),
    (snap) => onData(snap.docs.map((d) => allocationFromDoc(d.id, d.data(EST)))),
    onError,
  );
}

/** Everyone's allocations on one project for one week. Managers of the project and owners and admins may read it. */
export function subscribeProjectWeek(
  c: DataContext,
  orgId: string,
  projectId: string,
  weekStart: string,
  onData: (rows: Allocation[]) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(allocCol(c, orgId), where('projectId', '==', projectId), where('weekStart', '==', weekStart)),
    (snap) => onData(snap.docs.map((d) => allocationFromDoc(d.id, d.data(EST)))),
    onError,
  );
}

/** Everyone's allocations for one week, across projects. Owners and admins only. */
export function subscribeAllWeek(
  c: DataContext,
  orgId: string,
  weekStart: string,
  onData: (rows: Allocation[]) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(allocCol(c, orgId), where('weekStart', '==', weekStart)),
    (snap) => onData(snap.docs.map((d) => allocationFromDoc(d.id, d.data(EST)))),
    onError,
  );
}

/** Plan `minutes` for a person on a project in a week. Zero removes the plan for that week. */
export async function setAllocation(
  c: DataContext,
  orgId: string,
  input: { projectId: string; uid: string; weekStart: string; minutes: number },
): Promise<void> {
  const ref = doc(c.db, 'organizations', orgId, 'allocations', allocationIdOf(input.projectId, input.uid, input.weekStart));
  if (input.minutes <= 0) {
    await deleteDoc(ref);
    return;
  }
  await setDoc(ref, {
    projectId: input.projectId,
    uid: input.uid,
    weekStart: input.weekStart,
    minutes: Math.round(input.minutes),
    updatedBy: c.uid,
    updatedAt: serverTimestamp(),
  });
}

/** Set a project's budget in minutes, or clear it with null. The project's managers only; the rules check the value. */
export async function setProjectBudget(c: DataContext, orgId: string, projectId: string, minutes: number | null): Promise<void> {
  await updateDoc(doc(c.db, 'organizations', orgId, 'projects', projectId), {
    budgetMinutes: minutes === null ? null : Math.round(minutes),
    updatedAt: serverTimestamp(),
  });
}
