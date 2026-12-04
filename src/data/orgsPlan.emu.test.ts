/**
 * Planning against the Firestore EMULATOR, with the production rules (../../taskmate/firestore.rules): who may plan a
 * person's week on a project (its managers only), what each person reads, the value limits, and who may set a budget.
 *
 * Run with FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 (the usual pair). See docs/emulators.md.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';
import * as o from './orgsRepo';
import * as pl from './orgsPlan';
import type { DataContext } from './guard';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
// A refused query can also show as an evaluation error ("is undefined", "Null value") rather than a permission error.
const DENIED = /permission|evaluation error|insufficient|is undefined|null value/i;

const OWNER = 'pl-owner';
const ADMIN = 'pl-admin';
const MGR = 'pl-mgr'; // manages p1
const MEM = 'pl-mem'; // works on p1
const MEM2 = 'pl-mem2'; // not on p1
const MGR2 = 'pl-mgr2'; // manages p2 only
const STRANGER = 'pl-stranger'; // not a member of the organization
const WEEK = '2026-11-30';

let env: RulesTestEnvironment;
let ORG = '';

const ctx = (uid: string): DataContext => ({ db: env.authenticatedContext(uid).firestore() as never, uid });
const fs = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const allocCol = (uid: string) => collection(fs(uid), 'organizations', ORG, 'allocations');
const projectRef = (uid: string, id: string) => doc(fs(uid), 'organizations', ORG, 'projects', id);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-org-plan',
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
  await o.joinWithCode(ctx(MGR2), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Nico');
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as unknown as Firestore;
    const project = (id: string, name: string, ownerId: string, memberIds: string[]) => setDoc(doc(db, 'organizations', ORG, 'projects', id), {
      name, orgId: ORG, ownerId, managerId: null, teamId: null, memberIds, description: '',
      status: 'active', priority: 'none', startDate: null, endDate: null, createdAt: new Date(), updatedAt: new Date(),
    });
    await project('p1', 'Launch', MGR, [MEM]);
    await project('p2', 'Ops', MGR2, []);
  });
}

d('planning against the rules', () => {
  beforeEach(seed);

  it('a project manager plans a person\'s week; the person reads it, and someone else does not', async () => {
    await pl.setAllocation(ctx(MGR), ORG, { projectId: 'p1', uid: MEM, weekStart: WEEK, minutes: 600 });
    const mine = await getDocs(query(allocCol(MEM), where('uid', '==', MEM), where('weekStart', '==', WEEK)));
    expect(mine.docs.map((x) => x.data().minutes)).toEqual([600]);
    await expect(getDocs(query(allocCol(MEM2), where('uid', '==', MEM), where('weekStart', '==', WEEK)))).rejects.toThrow(DENIED);
  });

  it('a member cannot plan, and a manager of another project cannot plan this one', async () => {
    await expect(pl.setAllocation(ctx(MEM), ORG, { projectId: 'p1', uid: MEM, weekStart: WEEK, minutes: 60 })).rejects.toThrow(DENIED);
    await expect(pl.setAllocation(ctx(MGR2), ORG, { projectId: 'p1', uid: MEM, weekStart: WEEK, minutes: 60 })).rejects.toThrow(DENIED);
  });

  it('the allocation id must name its own project, person and week', async () => {
    await expect(setDoc(doc(fs(MGR), 'organizations', ORG, 'allocations', 'not-the-id'), {
      projectId: 'p1', uid: MEM, weekStart: WEEK, minutes: 60, updatedBy: MGR, updatedAt: new Date(),
    })).rejects.toThrow(DENIED);
  });

  it('a plan is between one minute and a week, and only for a member of the organization', async () => {
    const write = (uid: string, minutes: number) => setDoc(doc(fs(MGR), 'organizations', ORG, 'allocations', `p1_${uid}_${WEEK}`), {
      projectId: 'p1', uid, weekStart: WEEK, minutes, updatedBy: MGR, updatedAt: new Date(),
    });
    await expect(write(MEM, -5)).rejects.toThrow(DENIED);
    await expect(write(MEM, 10081)).rejects.toThrow(DENIED);
    await expect(write(STRANGER, 60)).rejects.toThrow(DENIED);
    await expect(write(MEM, 10080)).resolves.toBeUndefined();
  });

  it('a manager reads everyone planned on the project; a manager of another project does not; owners read every week', async () => {
    await pl.setAllocation(ctx(MGR), ORG, { projectId: 'p1', uid: MEM, weekStart: WEEK, minutes: 300 });
    const onProject = await getDocs(query(allocCol(MGR), where('projectId', '==', 'p1'), where('weekStart', '==', WEEK)));
    expect(onProject.size).toBe(1);
    await expect(getDocs(query(allocCol(MGR2), where('projectId', '==', 'p1'), where('weekStart', '==', WEEK)))).rejects.toThrow(DENIED);
    await expect(getDocs(query(allocCol(MGR), where('weekStart', '==', WEEK)))).rejects.toThrow(DENIED);
    await expect(getDocs(query(allocCol(OWNER), where('weekStart', '==', WEEK)))).resolves.toBeDefined();
  });

  it('clearing a plan removes it; a member cannot remove one', async () => {
    await pl.setAllocation(ctx(MGR), ORG, { projectId: 'p1', uid: MEM, weekStart: WEEK, minutes: 240 });
    const ref = doc(fs(MEM), 'organizations', ORG, 'allocations', `p1_${MEM}_${WEEK}`);
    await expect(deleteDoc(ref)).rejects.toThrow(DENIED);
    await pl.setAllocation(ctx(MGR), ORG, { projectId: 'p1', uid: MEM, weekStart: WEEK, minutes: 0 });
    // The page asks with a query, which finds nothing once the plan is cleared.
    const left = await getDocs(query(allocCol(MGR), where('projectId', '==', 'p1'), where('weekStart', '==', WEEK)));
    expect(left.size).toBe(0);
  });

  it('a manager raises a budget only as far as the organization allows; only an admin removes it', async () => {
    // The default allowance is zero: a manager cannot set a budget until an owner or admin allows an increase.
    await expect(pl.setProjectBudget(ctx(MGR), ORG, 'p1', 1200)).rejects.toThrow(DENIED);
    await updateDoc(doc(fs(ADMIN), 'organizations', ORG), { timePolicy: { managerBudgetIncreaseMinutes: 1500 } });
    await pl.setProjectBudget(ctx(MGR), ORG, 'p1', 1200);
    expect((await getDoc(projectRef(MEM, 'p1'))).data()?.budgetMinutes).toBe(1200);
    await expect(pl.setProjectBudget(ctx(MEM), ORG, 'p1', 60)).rejects.toThrow(DENIED);
    await expect(pl.setProjectBudget(ctx(MGR), ORG, 'p1', -5)).rejects.toThrow(DENIED);
    await expect(pl.setProjectBudget(ctx(MGR), ORG, 'p1', null)).rejects.toThrow(DENIED);
    await pl.setProjectBudget(ctx(ADMIN), ORG, 'p1', null);
    expect((await getDoc(projectRef(MGR, 'p1'))).data()?.budgetMinutes).toBeNull();
  });
});
