/**
 * Leave: types, balances, requests and absences. Firestore layout, enforced by ../../taskmate/firestore.rules:
 *
 *   organizations/{orgId}/leaveTypes/{id}                  name, annualDays, active (archived, never deleted)
 *   organizations/{orgId}/leaveBalances/{year_type_uid}    uid, typeId, year, used, pending
 *   organizations/{orgId}/leaveRequests/{id}               uid, typeId, typeName, year, startDate, endDate, days,
 *                                                          reason, status, decidedBy, decidedAt, decisionNote
 *   organizations/{orgId}/leaveAbsences/{requestId}        uid, typeId, typeName, year, startDate, endDate, days (no reason)
 *
 * Every decision is one transaction: the request, its balance and (on approval) its absence move together, and the
 * rules check the arithmetic. Days are reserved (pending) when a request is sent, and become used when it is approved.
 */
import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  LEAVE_NOTE_MAX,
  balanceIdOf,
  daysLeft,
  fitsBalance,
  leaveDays,
  leaveRequestProblem,
  leaveTypeProblem,
  type LeaveStatus,
} from '../lib/orgLeave';
import type { DataContext } from './guard';
import { toIso } from './model';

/* ----------------------------------------------------------------- types */

export interface LeaveType { id: string; name: string; annualDays: number; active: boolean }

export interface LeaveBalance { id: string; uid: string; typeId: string; year: string; used: number; pending: number }

export interface LeaveRequest {
  id: string;
  uid: string;
  typeId: string;
  typeName: string;
  year: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string;
  createdAt: string;
}

export interface Absence {
  id: string;
  uid: string;
  typeId: string;
  typeName: string;
  year: string;
  startDate: string;
  endDate: string;
  days: number;
}

export interface LeaveRequestInput { typeId: string; startDate: string; endDate: string; reason: string }

/* ---------------------------------------------------------------- mappers */

type Raw = Record<string, unknown>;
const EST = { serverTimestamps: 'estimate' } as const;
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const LEAVE_STATUS_VALUES: readonly LeaveStatus[] = ['pending', 'approved', 'rejected', 'cancelled'];

export const typeFromDoc = (id: string, d: Raw): LeaveType => ({
  id,
  name: str(d.name, 'Untitled leave'),
  annualDays: num(d.annualDays),
  active: d.active !== false,
});

export const balanceFromDoc = (id: string, d: Raw): LeaveBalance => ({
  id,
  uid: str(d.uid),
  typeId: str(d.typeId),
  year: str(d.year),
  used: num(d.used),
  pending: num(d.pending),
});

export const requestFromDoc = (id: string, d: Raw): LeaveRequest => ({
  id,
  uid: str(d.uid),
  typeId: str(d.typeId),
  typeName: str(d.typeName, 'Leave'),
  year: str(d.year),
  startDate: str(d.startDate),
  endDate: str(d.endDate),
  days: num(d.days),
  reason: str(d.reason),
  status: LEAVE_STATUS_VALUES.includes(d.status as LeaveStatus) ? (d.status as LeaveStatus) : 'pending',
  decidedBy: typeof d.decidedBy === 'string' ? d.decidedBy : null,
  decidedAt: toIso(d.decidedAt) ?? null,
  decisionNote: str(d.decisionNote),
  createdAt: toIso(d.createdAt) ?? '',
});

export const absenceFromDoc = (id: string, d: Raw): Absence => ({
  id,
  uid: str(d.uid),
  typeId: str(d.typeId),
  typeName: str(d.typeName, 'Leave'),
  year: str(d.year),
  startDate: str(d.startDate),
  endDate: str(d.endDate),
  days: num(d.days),
});

/* ---------------------------------------------------------- subscriptions */

const orgCol = (c: DataContext, orgId: string, name: string) => collection(c.db, 'organizations', orgId, name);

export function subscribeLeaveTypes(c: DataContext, orgId: string, onData: (rows: LeaveType[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(orgCol(c, orgId, 'leaveTypes'), (snap) => onData(snap.docs.map((d) => typeFromDoc(d.id, d.data(EST)))), onError);
}

/** The signed-in person's balances for one year. */
export function subscribeMyBalances(c: DataContext, orgId: string, year: string, onData: (rows: LeaveBalance[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(orgCol(c, orgId, 'leaveBalances'), where('uid', '==', c.uid), where('year', '==', year)),
    (snap) => onData(snap.docs.map((d) => balanceFromDoc(d.id, d.data(EST)))),
    onError,
  );
}

/** The signed-in person's own requests, all years. */
export function subscribeMyLeave(c: DataContext, orgId: string, onData: (rows: LeaveRequest[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(orgCol(c, orgId, 'leaveRequests'), where('uid', '==', c.uid)),
    (snap) => onData(snap.docs.map((d) => requestFromDoc(d.id, d.data(EST)))),
    onError,
  );
}

/** How many people one query may name in an `in` filter. */
const IN_LIMIT = 30;

/**
 * Pending requests the person may decide. Owners and admins see every pending request. Anyone else sees the
 * requests of the people named in `scope` (their reports); a long list is read in chunks and merged.
 */
export function subscribeLeaveQueue(
  c: DataContext,
  orgId: string,
  scope: 'all' | string[],
  onData: (rows: LeaveRequest[]) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  const col = orgCol(c, orgId, 'leaveRequests');
  if (scope === 'all') {
    return onSnapshot(query(col, where('status', '==', 'pending')), (snap) => onData(snap.docs.map((d) => requestFromDoc(d.id, d.data(EST)))), onError);
  }
  if (scope.length === 0) {
    onData([]);
    return () => undefined;
  }
  const parts = new Map<number, LeaveRequest[]>();
  const emit = () => onData([...parts.values()].flat());
  const unsubs: Unsubscribe[] = [];
  for (let i = 0, part = 0; i < scope.length; i += IN_LIMIT, part++) {
    const index = part;
    unsubs.push(
      onSnapshot(
        query(col, where('uid', 'in', scope.slice(i, i + IN_LIMIT)), where('status', '==', 'pending')),
        (snap) => {
          parts.set(index, snap.docs.map((d) => requestFromDoc(d.id, d.data(EST))));
          emit();
        },
        onError,
      ),
    );
  }
  return () => unsubs.forEach((u) => u());
}

/** Approved leave in a year, for owners and admins, who may withdraw it. */
export function subscribeApprovedLeave(c: DataContext, orgId: string, year: string, onData: (rows: LeaveRequest[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(orgCol(c, orgId, 'leaveRequests'), where('status', '==', 'approved'), where('year', '==', year)),
    (snap) => onData(snap.docs.map((d) => requestFromDoc(d.id, d.data(EST)))),
    onError,
  );
}

/** Who is away in a year. Staff read it for the team calendar. */
export function subscribeAbsences(c: DataContext, orgId: string, year: string, onData: (rows: Absence[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(orgCol(c, orgId, 'leaveAbsences'), where('year', '==', year)),
    (snap) => onData(snap.docs.map((d) => absenceFromDoc(d.id, d.data(EST)))),
    onError,
  );
}

/* ------------------------------------------------------------ leave types */

/** Creates or changes a leave type. Archiving is `active: false`; a type is never deleted. */
export async function saveLeaveType(c: DataContext, orgId: string, input: { id?: string; name: string; annualDays: number; active: boolean }) {
  const problem = leaveTypeProblem(input);
  if (problem) throw new Error(problem);
  const ref = input.id ? doc(c.db, 'organizations', orgId, 'leaveTypes', input.id) : doc(orgCol(c, orgId, 'leaveTypes'));
  await setDoc(
    ref,
    {
      name: input.name.trim(),
      annualDays: input.annualDays,
      active: input.active,
      updatedAt: serverTimestamp(),
      ...(input.id ? {} : { createdAt: serverTimestamp() }),
    },
    { merge: true },
  );
  return ref.id;
}

/* ------------------------------------------------------------ requests */

/**
 * Sends a leave request. In one transaction: the person must have an employee record and the leave type must be
 * active; the request must fit in what is left for the year; the balance's pending days rise by the request's days.
 */
export async function submitLeave(c: DataContext, orgId: string, input: LeaveRequestInput): Promise<string> {
  const reason = input.reason.trim();
  const problem = leaveRequestProblem({ ...input, reason });
  if (problem) throw new Error(problem);
  const days = leaveDays(input.startDate, input.endDate) ?? 0;
  const year = input.startDate.slice(0, 4);
  const empRef = doc(c.db, 'organizations', orgId, 'employees', c.uid);
  const typeRef = doc(c.db, 'organizations', orgId, 'leaveTypes', input.typeId);
  const balRef = doc(c.db, 'organizations', orgId, 'leaveBalances', balanceIdOf(year, input.typeId, c.uid));
  const reqRef = doc(orgCol(c, orgId, 'leaveRequests'));

  await runTransaction(c.db, async (tx) => {
    if (!(await tx.get(empRef)).exists()) {
      throw new Error('Ask an owner or admin to create your employee record first. Leave is kept against it.');
    }
    const type = await tx.get(typeRef);
    if (!type.exists() || type.data().active !== true) throw new Error('That leave type is not available.');
    const name = str(type.data().name, 'Leave');
    const allowance = num(type.data().annualDays);
    const bal = await tx.get(balRef);
    const used = bal.exists() ? num(bal.data().used) : 0;
    const pending = bal.exists() ? num(bal.data().pending) : 0;
    if (!fitsBalance(allowance, used, pending, days)) {
      throw new Error(`Only ${Math.max(0, daysLeft(allowance, used, pending))} day(s) of ${name} are left for ${year}.`);
    }
    tx.set(reqRef, {
      uid: c.uid,
      typeId: input.typeId,
      typeName: name,
      year,
      startDate: input.startDate,
      endDate: input.endDate,
      days,
      reason,
      status: 'pending',
      decidedBy: null,
      decidedAt: null,
      decisionNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (bal.exists()) tx.update(balRef, { pending: pending + days, updatedAt: serverTimestamp() });
    else tx.set(balRef, { uid: c.uid, typeId: input.typeId, year, used: 0, pending: days, updatedAt: serverTimestamp() });
  });
  return reqRef.id;
}

/**
 * Approves or rejects a pending request. Nobody decides their own (the rules refuse it). An approval moves the days
 * from pending to used and writes the absence in the same commit.
 */
export async function decideLeave(c: DataContext, orgId: string, requestId: string, approve: boolean, note: string): Promise<void> {
  const reqRef = doc(orgCol(c, orgId, 'leaveRequests'), requestId);
  const decisionNote = note.trim().slice(0, LEAVE_NOTE_MAX);
  await runTransaction(c.db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) throw new Error('This request no longer exists.');
    const r = requestFromDoc(snap.id, snap.data());
    if (r.status !== 'pending') throw new Error('This request has already been decided.');
    const balRef = doc(orgCol(c, orgId, 'leaveBalances'), balanceIdOf(r.year, r.typeId, r.uid));
    const bal = await tx.get(balRef);
    if (!bal.exists()) throw new Error('The leave balance for this request is missing.');
    const used = num(bal.data().used);
    const pending = num(bal.data().pending);
    if (approve) {
      const type = await tx.get(doc(orgCol(c, orgId, 'leaveTypes'), r.typeId));
      const allowance = type.exists() ? num(type.data().annualDays) : 0;
      if (used + r.days > allowance) throw new Error('Approving would take this person over their allowance for the year.');
      tx.update(balRef, { used: used + r.days, pending: pending - r.days, updatedAt: serverTimestamp() });
      tx.set(doc(orgCol(c, orgId, 'leaveAbsences'), requestId), {
        uid: r.uid,
        typeId: r.typeId,
        typeName: r.typeName,
        year: r.year,
        startDate: r.startDate,
        endDate: r.endDate,
        days: r.days,
      });
    } else {
      tx.update(balRef, { pending: pending - r.days, updatedAt: serverTimestamp() });
    }
    tx.update(reqRef, {
      status: approve ? 'approved' : 'rejected',
      decidedBy: c.uid,
      decidedAt: serverTimestamp(),
      decisionNote,
      updatedAt: serverTimestamp(),
    });
  });
}

/**
 * Withdraws a request. The person withdraws their own pending request (its days go back). An owner or admin withdraws
 * an approved leave (its days go back and its absence is removed).
 */
export async function withdrawLeave(c: DataContext, orgId: string, requestId: string): Promise<void> {
  const reqRef = doc(orgCol(c, orgId, 'leaveRequests'), requestId);
  await runTransaction(c.db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) throw new Error('This request no longer exists.');
    const r = requestFromDoc(snap.id, snap.data());
    const balRef = doc(orgCol(c, orgId, 'leaveBalances'), balanceIdOf(r.year, r.typeId, r.uid));
    const bal = await tx.get(balRef);
    if (!bal.exists()) throw new Error('The leave balance for this request is missing.');
    const used = num(bal.data().used);
    const pending = num(bal.data().pending);
    if (r.status === 'pending' && r.uid === c.uid) {
      tx.update(balRef, { pending: pending - r.days, updatedAt: serverTimestamp() });
    } else if (r.status === 'approved') {
      tx.update(balRef, { used: used - r.days, updatedAt: serverTimestamp() });
      tx.delete(doc(orgCol(c, orgId, 'leaveAbsences'), requestId));
    } else {
      throw new Error('Only the person can withdraw a pending request, and only an owner or admin can withdraw an approved one.');
    }
    tx.update(reqRef, { status: 'cancelled', decidedBy: c.uid, decidedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
}
