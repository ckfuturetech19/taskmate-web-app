/**
 * Leave against the Firestore EMULATOR, with the production rules (../../taskmate/firestore.rules). Covers the
 * arithmetic the rules enforce: a request reserves its days in the same commit, a decision moves them, nobody decides
 * their own request, balances never pass the allowance, and a request is visible to the person and their approvers only.
 *
 * Run with FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 (the usual pair). See docs/emulators.md.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, doc, getDoc, getDocs, query, updateDoc, where, type Firestore } from 'firebase/firestore';
import * as o from './orgsRepo';
import * as hr from './orgsHr';
import * as lv from './orgsLeave';
import type { DataContext } from './guard';
import { balanceIdOf } from '../lib/orgLeave';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
const DENIED = /permission|evaluation error|insufficient/i;

const OWNER = 'lv-owner';
const ADMIN = 'lv-admin';
const MGR = 'lv-mgr';
const MEM = 'lv-mem';
const MEM2 = 'lv-mem2';
const GUEST = 'lv-guest';
const YEAR = '2026';

let env: RulesTestEnvironment;
let ORG = '';
let ANNUAL = '';

const ctx = (uid: string): DataContext => ({ db: env.authenticatedContext(uid).firestore() as never, uid });
const fs = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const rejectsWith = (p: Promise<unknown>, text: RegExp | string) => expect(p).rejects.toThrow(text);
const requestRef = (uid: string, id: string) => doc(fs(uid), 'organizations', ORG, 'leaveRequests', id);
const balanceRef = (uid: string, personUid: string) => doc(fs(uid), 'organizations', ORG, 'leaveBalances', balanceIdOf(YEAR, ANNUAL, personUid));
const absenceRef = (uid: string, id: string) => doc(fs(uid), 'organizations', ORG, 'leaveAbsences', id);

const base = (over: Partial<hr.EmployeeInput>): hr.EmployeeInput => ({
  designationId: null, branchId: null, departmentId: null, reportingManagerId: null,
  employmentType: 'full_time', joinedOn: '2026-01-05', exitedOn: null, status: 'active', phone: '', ...over,
});

const march = { startDate: '2026-03-02', endDate: '2026-03-04', reason: 'Family trip' }; // 3 days

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-org-leave',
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
  await o.joinWithCode(ctx(GUEST), await o.createJoinCode(ctx(OWNER), ORG, 'guest'), 'Gus');
  await o.setMemberRole(ctx(OWNER), ORG, MGR, 'manager');
  await hr.createEmployeeProfile(ctx(ADMIN), ORG, MGR, base({}));
  await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, base({ reportingManagerId: MGR }));
  await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM2, base({}));
  ANNUAL = await lv.saveLeaveType(ctx(OWNER), ORG, { name: 'Annual', annualDays: 10, active: true });
}

d('leave against the rules', () => {
  beforeEach(seed);

  it('a request reserves its days, and the balance shows them as pending', async () => {
    const id = await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march });
    const bal = await getDoc(balanceRef(MEM, MEM));
    expect(bal.data()).toMatchObject({ pending: 3, used: 0 });
    expect((await getDoc(requestRef(MEM, id))).data()).toMatchObject({ status: 'pending', days: 3, uid: MEM });
  });

  it('a request that does not fit in what is left is refused, with the days that are left', async () => {
    await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march });
    await rejectsWith(
      lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, startDate: '2026-04-01', endDate: '2026-04-08', reason: '' }),
      /Only 7 day\(s\) of Annual are left/,
    );
  });

  it('a request cannot be written without its reservation in the same commit', async () => {
    await rejectsWith(
      addDoc(collection(fs(MEM), 'organizations', ORG, 'leaveRequests'), {
        uid: MEM, typeId: ANNUAL, typeName: 'Annual', year: YEAR, startDate: '2026-05-01', endDate: '2026-05-02', days: 2,
        reason: '', status: 'pending', decidedBy: null, decidedAt: null, decisionNote: '', createdAt: new Date(), updatedAt: new Date(),
      }),
      DENIED,
    );
  });

  it('a balance cannot pass the allowance, and a person cannot lower their own used days', async () => {
    await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march });
    // Control: a valid change to the same balance goes through, so the refusals below are the rules, not a broken path.
    await updateDoc(balanceRef(MEM, MEM), { pending: 7, updatedAt: new Date() });
    await rejectsWith(updateDoc(balanceRef(MEM, MEM), { pending: 11 }), DENIED);
    await rejectsWith(updateDoc(balanceRef(MEM, MEM), { used: 5 }), DENIED);
  });

  it('nobody decides their own request, and a member who does not manage the person cannot decide it', async () => {
    const id = await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march });
    await rejectsWith(lv.decideLeave(ctx(MEM), ORG, id, true, ''), DENIED);
    await rejectsWith(lv.decideLeave(ctx(MEM2), ORG, id, true, ''), DENIED);
    expect((await getDoc(requestRef(MEM, id))).data()?.status).toBe('pending');
  });

  it('a request is visible to the person and to whoever may decide it, not to other members or guests', async () => {
    const id = await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march });
    expect((await getDoc(requestRef(MEM, id))).exists()).toBe(true);
    expect((await getDoc(requestRef(MGR, id))).exists()).toBe(true);
    expect((await getDoc(requestRef(ADMIN, id))).exists()).toBe(true);
    await rejectsWith(getDoc(requestRef(MEM2, id)), DENIED);
    await rejectsWith(getDoc(requestRef(GUEST, id)), DENIED);
  });

  it('a manager approves a report\'s request: the days are used, and an absence without the reason goes to the team', async () => {
    const id = await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march });
    await lv.decideLeave(ctx(MGR), ORG, id, true, 'Enjoy');
    expect((await getDoc(balanceRef(MEM, MEM))).data()).toMatchObject({ used: 3, pending: 0 });
    expect((await getDoc(requestRef(MEM, id))).data()).toMatchObject({ status: 'approved', decidedBy: MGR, decisionNote: 'Enjoy' });
    const absence = await getDoc(absenceRef(MEM2, id));
    expect(absence.data()).toMatchObject({ uid: MEM, days: 3, startDate: '2026-03-02', endDate: '2026-03-04' });
    expect(absence.data()).not.toHaveProperty('reason');
  });

  it('a manager cannot decide a request of someone who does not report to them; the admin can', async () => {
    const id = await lv.submitLeave(ctx(MEM2), ORG, { typeId: ANNUAL, startDate: '2026-06-01', endDate: '2026-06-02', reason: '' });
    await rejectsWith(lv.decideLeave(ctx(MGR), ORG, id, true, ''), DENIED);
    await lv.decideLeave(ctx(ADMIN), ORG, id, true, '');
    expect((await getDoc(requestRef(MEM2, id))).data()?.status).toBe('approved');
  });

  it('a rejection gives the days back and writes no absence', async () => {
    const id = await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, startDate: '2026-07-01', endDate: '2026-07-02', reason: '' });
    await lv.decideLeave(ctx(MGR), ORG, id, false, 'Busy week');
    expect((await getDoc(balanceRef(MEM, MEM))).data()).toMatchObject({ used: 0, pending: 0 });
    expect((await getDoc(requestRef(MEM, id))).data()?.status).toBe('rejected');
    expect((await getDoc(absenceRef(MEM2, id))).exists()).toBe(false);
  });

  it('the person withdraws a pending request, and its days go back', async () => {
    const id = await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march });
    await lv.withdrawLeave(ctx(MEM), ORG, id);
    expect((await getDoc(balanceRef(MEM, MEM))).data()).toMatchObject({ pending: 0, used: 0 });
    expect((await getDoc(requestRef(MEM, id))).data()?.status).toBe('cancelled');
  });

  it('an owner withdraws an approved leave: the days go back and the absence goes; a manager cannot', async () => {
    const id = await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march });
    await lv.decideLeave(ctx(MGR), ORG, id, true, '');
    await rejectsWith(lv.withdrawLeave(ctx(MGR), ORG, id), DENIED);
    await lv.withdrawLeave(ctx(OWNER), ORG, id);
    expect((await getDoc(balanceRef(MEM, MEM))).data()).toMatchObject({ used: 0, pending: 0 });
    expect((await getDoc(absenceRef(MEM2, id))).exists()).toBe(false);
    expect((await getDoc(requestRef(MEM, id))).data()?.status).toBe('cancelled');
  });

  it('a person without an employee record, a guest, cannot request leave', async () => {
    await rejectsWith(lv.submitLeave(ctx(GUEST), ORG, { typeId: ANNUAL, ...march }), /employee record/);
  });

  it('members cannot create or change leave types; an archived type takes no new requests', async () => {
    await rejectsWith(lv.saveLeaveType(ctx(MEM), ORG, { name: 'Bonus', annualDays: 5, active: true }), DENIED);
    await lv.saveLeaveType(ctx(OWNER), ORG, { id: ANNUAL, name: 'Annual', annualDays: 10, active: false });
    await rejectsWith(lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march }), /not available/);
  });

  it('a manager sees only the pending requests of their reports', async () => {
    await lv.submitLeave(ctx(MEM), ORG, { typeId: ANNUAL, ...march });
    await lv.submitLeave(ctx(MEM2), ORG, { typeId: ANNUAL, startDate: '2026-08-03', endDate: '2026-08-03', reason: '' });
    const mine = await getDocs(query(collection(fs(MGR), 'organizations', ORG, 'leaveRequests'), where('uid', 'in', [MEM]), where('status', '==', 'pending')));
    expect(mine.size).toBe(1);
    await rejectsWith(
      getDocs(query(collection(fs(MGR), 'organizations', ORG, 'leaveRequests'), where('uid', 'in', [MEM2]), where('status', '==', 'pending'))),
      DENIED,
    );
  });
});
