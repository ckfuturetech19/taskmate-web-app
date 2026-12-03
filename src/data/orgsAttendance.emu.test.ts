/**
 * Attendance against the Firestore EMULATOR, with the production rules (../../taskmate/firestore.rules). Covers the
 * clock: one clock-in per person per day, times that are the server's, clock out once and never again, records that
 * only the person writes, and records that only the person, their reporting manager, owners and admins read.
 *
 * Run with FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 (the usual pair). See docs/emulators.md.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import * as o from './orgsRepo';
import * as hr from './orgsHr';
import * as at from './orgsAttendance';
import type { DataContext } from './guard';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
// A refused query can also show as an evaluation error ("is undefined", "Null value") rather than a permission error.
const DENIED = /permission|evaluation error|insufficient|is undefined|null value/i;

const OWNER = 'at-owner';
const ADMIN = 'at-admin';
const MGR = 'at-mgr';
const MEM = 'at-mem';
const MEM2 = 'at-mem2';
const NOREC = 'at-norec';
const GUEST = 'at-guest';
const DAY = '2026-12-03';

let env: RulesTestEnvironment;
let ORG = '';

const ctx = (uid: string): DataContext => ({ db: env.authenticatedContext(uid).firestore() as never, uid });
const fs = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const recRef = (uid: string, personUid: string, day = DAY) => doc(fs(uid), 'organizations', ORG, 'attendance', `${personUid}_${day}`);
const attendanceCol = (uid: string) => collection(fs(uid), 'organizations', ORG, 'attendance');

const base = (over: Partial<hr.EmployeeInput>): hr.EmployeeInput => ({
  designationId: null, branchId: null, departmentId: null, reportingManagerId: null,
  employmentType: 'full_time', joinedOn: '2026-01-05', exitedOn: null, status: 'active', phone: '', ...over,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-org-attend',
    firestore: { host, port: Number(port), rules: RULES },
  });
});
afterAll(async () => { await env.cleanup(); });

async function seed() {
  await env.clearFirestore();
  ORG = await o.createOrganization(ctx(OWNER), { name: 'Acme', description: '', ownerName: 'Olivia' });
  await o.joinWithCode(ctx(ADMIN), await o.createJoinCode(ctx(OWNER), ORG, 'admin'), 'Ada');
  await o.joinWithCode(ctx(MGR), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Max');
  await o.joinWithCode(ctx(MEM), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Mei');
  await o.joinWithCode(ctx(MEM2), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Milo');
  await o.joinWithCode(ctx(NOREC), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Nia');
  await o.joinWithCode(ctx(GUEST), await o.createJoinCode(ctx(OWNER), ORG, 'guest'), 'Gus');
  await o.setMemberRole(ctx(OWNER), ORG, MGR, 'manager');
  await hr.createEmployeeProfile(ctx(ADMIN), ORG, MGR, base({}));
  await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, base({ reportingManagerId: MGR }));
  await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM2, base({}));
}

d('attendance against the rules', () => {
  beforeEach(seed);

  it('clock in writes the server time once; a second clock-in the same day is refused', async () => {
    await at.clockIn(ctx(MEM), ORG, DAY);
    const rec = (await getDoc(recRef(MEM, MEM))).data();
    expect(rec?.uid).toBe(MEM);
    expect(rec?.outAt).toBeNull();
    expect(rec?.inAt).not.toBeNull();
    await expect(at.clockIn(ctx(MEM), ORG, DAY)).rejects.toThrow('already clocked in');
  });

  it('a person without an employee record, and a guest, cannot clock in', async () => {
    await expect(at.clockIn(ctx(NOREC), ORG, DAY)).rejects.toThrow(DENIED);
    await expect(at.clockIn(ctx(GUEST), ORG, DAY)).rejects.toThrow(DENIED);
  });

  it('a guest, or someone who is no longer a member, cannot clock in even with a leftover employee record', async () => {
    const FORMER = 'at-former';
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore() as unknown as Firestore;
      for (const uid of [GUEST, FORMER]) {
        await setDoc(doc(db, 'organizations', ORG, 'employees', uid), { uid, code: `EMP-${uid}` });
      }
    });
    await expect(at.clockIn(ctx(GUEST), ORG, DAY)).rejects.toThrow(DENIED);
    await expect(at.clockIn(ctx(FORMER), ORG, DAY)).rejects.toThrow(DENIED);
  });

  it('a client-chosen clock-in time is refused: the time must be the server\'s', async () => {
    await expect(setDoc(recRef(MEM, MEM), {
      uid: MEM, date: DAY, inAt: new Date(Date.now() - 3_600_000), outAt: null,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    })).rejects.toThrow(DENIED);
  });

  it('clock out needs a clock-in, happens once, and then the record is closed', async () => {
    await expect(at.clockOut(ctx(MEM2), ORG, DAY)).rejects.toThrow('Clock in first');
    await at.clockIn(ctx(MEM2), ORG, DAY);
    await at.clockOut(ctx(MEM2), ORG, DAY);
    expect((await getDoc(recRef(MEM2, MEM2))).data()?.outAt).not.toBeNull();
    await expect(at.clockOut(ctx(MEM2), ORG, DAY)).rejects.toThrow('already clocked out');
    await expect(updateDoc(recRef(MEM2, MEM2), { outAt: serverTimestamp(), updatedAt: serverTimestamp() })).rejects.toThrow(DENIED);
  });

  it('an open record cannot have its clock-in time changed, even while clocking out', async () => {
    await at.clockIn(ctx(MEM), ORG, DAY);
    await expect(updateDoc(recRef(MEM, MEM), {
      inAt: serverTimestamp(), outAt: serverTimestamp(), updatedAt: serverTimestamp(),
    })).rejects.toThrow(DENIED);
    await at.clockOut(ctx(MEM), ORG, DAY);
  });

  it('nobody clocks in or out for someone else', async () => {
    await expect(setDoc(recRef(MEM2, MEM), {
      uid: MEM, date: DAY, inAt: serverTimestamp(), outAt: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    })).rejects.toThrow(DENIED);
    await at.clockIn(ctx(MEM), ORG, DAY);
    await expect(updateDoc(recRef(MGR, MEM), { outAt: serverTimestamp(), updatedAt: serverTimestamp() })).rejects.toThrow(DENIED);
  });

  it('the person, their reporting manager, owners and admins read a record; other members and guests do not', async () => {
    await at.clockIn(ctx(MEM), ORG, DAY);
    await expect(getDoc(recRef(MEM, MEM))).resolves.toBeDefined();
    await expect(getDoc(recRef(MGR, MEM))).resolves.toBeDefined();
    await expect(getDoc(recRef(ADMIN, MEM))).resolves.toBeDefined();
    await expect(getDoc(recRef(OWNER, MEM))).resolves.toBeDefined();
    await expect(getDoc(recRef(MEM2, MEM))).rejects.toThrow(DENIED);
    await expect(getDoc(recRef(GUEST, MEM))).rejects.toThrow(DENIED);
  });

  it('the person lists their own records, and no one else\'s', async () => {
    await at.clockIn(ctx(MEM), ORG, DAY);
    await at.clockIn(ctx(MEM2), ORG, DAY);
    const mine = await getDocs(query(attendanceCol(MEM), where('uid', '==', MEM)));
    expect(mine.docs.map((x) => x.id)).toEqual([`${MEM}_${DAY}`]);
    await expect(getDocs(query(attendanceCol(MEM), where('uid', '==', MEM2)))).rejects.toThrow(DENIED);
  });

  it('a day board: a manager reads their own reports only; owners read everyone; other members read no one else', async () => {
    await at.clockIn(ctx(MEM), ORG, DAY);
    const reports = query(attendanceCol(MGR), where('uid', 'in', [MEM]), where('date', '==', DAY));
    await expect(getDocs(reports)).resolves.toBeDefined();
    const others = query(attendanceCol(MEM2), where('uid', 'in', [MEM]), where('date', '==', DAY));
    await expect(getDocs(others)).rejects.toThrow(DENIED);
    const everyone = query(attendanceCol(OWNER), where('date', '==', DAY));
    await expect(getDocs(everyone)).resolves.toBeDefined();
    const managerEveryone = query(attendanceCol(MGR), where('date', '==', DAY));
    await expect(getDocs(managerEveryone)).rejects.toThrow(DENIED);
  });

  it('only owners and admins delete a record (to correct it); a member cannot', async () => {
    await at.clockIn(ctx(MEM), ORG, DAY);
    await expect(deleteDoc(recRef(MEM, MEM))).rejects.toThrow(DENIED);
    await expect(deleteDoc(recRef(MEM2, MEM))).rejects.toThrow(DENIED);
    await deleteDoc(recRef(OWNER, MEM));
    expect((await getDoc(recRef(OWNER, MEM))).exists()).toBe(false);
  });
});
