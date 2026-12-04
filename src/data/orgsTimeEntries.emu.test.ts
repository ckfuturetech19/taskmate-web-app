/**
 * Time entries against the Firestore EMULATOR, with the production rules: tracking time on a day, overtime only where the
 * organization policy allows it for the role, who may save the policy, and listing your own entries across projects.
 * Run like the other emulator suites (see docs/emulators.md).
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collectionGroup, doc, getDocs, setDoc, type Firestore } from 'firebase/firestore';
import * as o from './orgsRepo';
import type { DataContext } from './guard';
import { DEFAULT_TIME_POLICY } from '@/lib/orgTime';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
// A refused write can also show as an evaluation error ("is undefined", "Null value") rather than a permission error.
const DENIED = /permission|evaluation error|insufficient|is undefined|null value|false for/i;

const OWNER = 'te-owner';
const ADMIN = 'te-admin';
const MEM = 'te-mem';
const DAY = '2026-12-04';

let env: RulesTestEnvironment;
let ORG = '';

const ctx = (uid: string): DataContext => ({ db: env.authenticatedContext(uid).firestore() as never, uid });
const fsFor = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;

/** The first result a live query delivers, then stop listening. */
const once = <T,>(subscribe: (ok: (rows: T[]) => void, bad: (e: Error) => void) => () => void) =>
  new Promise<T[]>((resolve, reject) => {
    // The callbacks run later, after `stop` is assigned.
    const stop = subscribe((rows) => { stop(); resolve(rows); }, (e) => { stop(); reject(e); });
  });

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-org-time', firestore: { host, port: Number(port), rules: RULES } });
});
afterAll(async () => { await env.cleanup(); });

async function seed() {
  await env.clearFirestore();
  ORG = await o.createOrganization(ctx(OWNER), { name: 'Acme', description: '', ownerName: 'Olivia' });
  await o.joinWithCode(ctx(ADMIN), await o.createJoinCode(ctx(OWNER), ORG, 'admin'), 'Ada');
  await o.joinWithCode(ctx(MEM), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Mei');
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as unknown as Firestore;
    for (const [id, name] of [['p1', 'Launch'], ['p2', 'Ops']] as const) {
      await setDoc(doc(db, 'organizations', ORG, 'projects', id), {
        name, orgId: ORG, ownerId: OWNER, managerId: null, teamId: null, memberIds: [MEM], description: '',
        status: 'active', priority: 'none', startDate: null, endDate: null, createdAt: new Date(), updatedAt: new Date(),
      });
      await setDoc(doc(db, 'organizations', ORG, 'projects', id, 'tasks', `t-${id}`), {
        title: `Task on ${name}`, orgId: ORG, projectId: id, assigneeIds: [MEM], createdById: OWNER, status: 'todo',
        priority: 'none', estimateMinutes: 0, actualMinutes: 0, createdAt: new Date(), updatedAt: new Date(),
      });
    }
  });
}

d('Organizations: time entries against the rules', () => {
  beforeEach(seed);

  it('a member tracks time on a day, and lists their own entries across projects', async () => {
    await o.startTimer(ctx(MEM), ORG, 'p1', 't-p1', { date: DAY });
    await o.addManualTime(ctx(MEM), ORG, 'p2', 't-p2', { minutes: 45, date: DAY, note: 'review' });
    const rows = await once<o.TimeEntry>((ok, bad) => o.subscribeMyEntries(ctx(MEM), ORG, DAY, DAY, ok, bad));
    const byProject = Object.fromEntries(rows.map((r) => [r.projectId, r]));
    expect(rows).toHaveLength(2);
    expect(byProject.p2).toMatchObject({ minutes: 45, date: DAY, overtime: false, note: 'review', orgId: ORG });
    expect(byProject.p1.endedAt).toBeNull(); // still running
  });

  it('a day outside the requested range is not listed', async () => {
    await o.addManualTime(ctx(MEM), ORG, 'p2', 't-p2', { minutes: 30, date: '2026-12-01' });
    const rows = await once<o.TimeEntry>((ok, bad) => o.subscribeMyEntries(ctx(MEM), ORG, DAY, DAY, ok, bad));
    expect(rows).toHaveLength(0);
  });

  it('overtime is refused while the policy is off, and allowed once an admin turns it on for the role', async () => {
    await expect(o.startTimer(ctx(MEM), ORG, 'p1', 't-p1', { date: DAY, overtime: true })).rejects.toThrow(DENIED);
    await o.setTimePolicy(ctx(ADMIN), ORG, { ...DEFAULT_TIME_POLICY, overtimeAllowed: true, overtimeRoles: ['member'] });
    await expect(o.startTimer(ctx(MEM), ORG, 'p1', 't-p1', { date: DAY, overtime: true })).resolves.toBeTruthy();
  });

  it('overtime is refused for a role the policy does not list', async () => {
    await o.setTimePolicy(ctx(ADMIN), ORG, { ...DEFAULT_TIME_POLICY, overtimeAllowed: true, overtimeRoles: ['manager'] });
    await expect(o.addManualTime(ctx(MEM), ORG, 'p2', 't-p2', { minutes: 60, date: DAY, overtime: true })).rejects.toThrow(DENIED);
  });

  it('only an owner or admin saves the policy', async () => {
    await expect(o.setTimePolicy(ctx(MEM), ORG, DEFAULT_TIME_POLICY)).rejects.toThrow(DENIED);
    await expect(o.setTimePolicy(ctx(ADMIN), ORG, { ...DEFAULT_TIME_POLICY, managerBudgetIncreaseMinutes: 60 })).resolves.toBeUndefined();
  });

  it('nobody reads everyone’s entries through an unfiltered list', async () => {
    await o.addManualTime(ctx(MEM), ORG, 'p2', 't-p2', { minutes: 30, date: DAY });
    await expect(getDocs(collectionGroup(fsFor(MEM), 'timeEntries'))).rejects.toThrow(DENIED);
  });
});
