/**
 * Repeating organization tasks against the Firestore EMULATOR, with the production rules (../taskmate/firestore.rules).
 * The rule itself, the next occurrence that finishing a task creates (once, by a deterministic id), and what a guest
 * may and may not write. Run with FIRESTORE_EMULATOR_HOST set (see npm run test:emu).
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import * as o from './orgsRepo';
import type { DataContext } from './guard';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');

const OWNER = 'r-owner';
const MGR = 'r-mgr';
const MEM = 'r-mem';
const GUEST = 'r-guest';

let env: RulesTestEnvironment;
let ORG = '';
let PROJECT = '';

const ctx = (uid: string): DataContext => ({ db: env.authenticatedContext(uid).firestore() as never, uid });

/** Resolves with the first snapshot that satisfies `ok`, or rejects with the first error. */
function next<T>(sub: (onData: (v: T) => void, onError: (e: Error) => void) => () => void, ok: (v: T) => boolean = () => true, ms = 8000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let finished = false;
    let unsubscribe: (() => void) | null = null;
    const finish = () => { finished = true; if (unsubscribe) unsubscribe(); };
    const timer = setTimeout(() => { if (!finished) { finish(); reject(new Error('timeout waiting for data')); } }, ms);
    const handle = sub(
      (v) => { if (!finished && ok(v)) { clearTimeout(timer); finish(); resolve(v); } },
      (e) => { if (!finished) { clearTimeout(timer); finish(); reject(e); } },
    );
    if (finished) handle(); else unsubscribe = handle;
  });
}

/** The project's tasks, as a manager sees them, once `pred` holds for the task with this id. */
async function findTask(taskId: string, pred: (t: o.OrgTask) => boolean = () => true): Promise<o.OrgTask> {
  const rows = await next<o.OrgTask[]>(
    (ok, bad) => o.subscribeProjectTasks(ctx(MGR), ORG, PROJECT, true, ok, bad),
    (r) => r.some((t) => t.id === taskId && pred(t)),
  );
  return rows.find((t) => t.id === taskId) as o.OrgTask;
}

/** Every task of the project, once there are `count` of them. */
const allTasks = (count: number) =>
  next<o.OrgTask[]>((ok, bad) => o.subscribeProjectTasks(ctx(MGR), ORG, PROJECT, true, ok, bad), (r) => r.length === count);

const rejectsWith = (p: Promise<unknown>, text: RegExp | string) => expect(p).rejects.toThrow(text);

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-org-recur', firestore: { host, port: Number(port), rules: RULES } });
});
afterAll(async () => { await env.cleanup(); });

/** An organization with an owner, a manager, a member and a guest, and one project the guest works on. */
async function seed() {
  await env.clearFirestore();
  ORG = await o.createOrganization(ctx(OWNER), { name: 'Acme', description: '', ownerName: 'Olivia' });
  await o.joinWithCode(ctx(MEM), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Mei');
  await o.joinWithCode(ctx(MGR), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Max');
  await o.setMemberRole(ctx(OWNER), ORG, MGR, 'manager');
  await o.joinWithCode(ctx(GUEST), await o.createJoinCode(ctx(OWNER), ORG, 'guest'), 'Gus');
  PROJECT = await o.createProject(ctx(MGR), ORG, { name: 'Launch', managerId: MGR, memberIds: [GUEST] });
}

/** A weekly rent task, due Thursday 3 December 2026, assigned to the guest. */
async function weeklyRent(extra: Partial<o.TaskInput> = {}) {
  return o.createTask(ctx(MGR), ORG, PROJECT, {
    title: 'Pay rent',
    dueDate: '2026-12-03',
    startDate: '2026-11-28',
    assigneeIds: [GUEST],
    labels: ['rent'],
    estimateMinutes: 90,
    repeat: { frequency: 'weekly', interval: 1 },
    ...extra,
  });
}

d('a repeat rule', () => {
  beforeEach(seed);

  it('needs a due day and a sensible interval, and the rules refuse a bad rule written directly', async () => {
    await rejectsWith(o.createTask(ctx(MGR), ORG, PROJECT, { title: 'No date', repeat: { frequency: 'weekly', interval: 1 } }), 'needs a due date');
    await rejectsWith(o.createTask(ctx(MGR), ORG, PROJECT, { title: 'Zero', dueDate: '2026-12-03', repeat: { frequency: 'weekly', interval: 0 } }), /Repeat every 1 to 12/);
    await rejectsWith(o.createTask(ctx(MGR), ORG, PROJECT, { title: 'Hourly', dueDate: '2026-12-03', repeat: { frequency: 'hourly' as never, interval: 1 } }), 'how often');

    // Written straight to the database by a manager, so only the rules stand between the write and the data.
    const db = ctx(MGR).db as never;
    const tasks = `organizations/${ORG}/projects/${PROJECT}/tasks`;
    let n = 0;
    const write = (fields: Record<string, unknown>) =>
      setDoc(doc(db, `${tasks}/raw-${n++}`), { orgId: ORG, projectId: PROJECT, title: 'Raw', createdById: MGR, ...fields });
    await expect(write({ dueDate: '2026-12-03', repeat: { frequency: 'hourly', interval: 1 } })).rejects.toThrow(/permission/i);
    await expect(write({ dueDate: '2026-12-03', repeat: { frequency: 'daily', interval: 1, extra: true } })).rejects.toThrow(/permission/i);
    await expect(write({ repeat: { frequency: 'daily', interval: 1 } })).rejects.toThrow(/permission/i);
    await expect(write({ dueDate: '2026-12-03', repeat: { frequency: 'daily', interval: 2 } })).resolves.toBeUndefined();
  });

  it('a repeating task keeps its due day: clearing it is refused, and removing the rule first is allowed', async () => {
    const id = await weeklyRent();
    await rejectsWith(o.updateTask(ctx(MGR), ORG, PROJECT, id, { dueDate: null }, true), 'needs a due date');
    await o.updateTask(ctx(MGR), ORG, PROJECT, id, { repeat: null, dueDate: null }, true);
    const task = await findTask(id, (t) => t.repeat === null);
    expect(task).toMatchObject({ repeat: null, dueDate: null });
  });

  it('only staff who edit the project set the rule; a guest cannot, even on their own task', async () => {
    const id = await weeklyRent();
    await expect(updateDoc(doc(ctx(GUEST).db as never, `organizations/${ORG}/projects/${PROJECT}/tasks/${id}`), { repeat: { frequency: 'daily', interval: 1 } }))
      .rejects.toThrow(/permission/i);
    await o.updateTask(ctx(GUEST), ORG, PROJECT, id, { status: 'in_progress' }, false);
    expect((await findTask(id, (t) => t.status === 'in_progress')).repeat).toEqual({ frequency: 'weekly', interval: 1 });
  });
});

d('the next occurrence', () => {
  beforeEach(seed);

  it('finishing the task creates the next occurrence once, with the same work and the next day', async () => {
    const id = await weeklyRent();
    await o.updateTask(ctx(MGR), ORG, PROJECT, id, { status: 'done' }, true);
    const origin = await findTask(id, (t) => t.status === 'done');

    const next1 = await o.createNextOccurrence(ctx(MGR), ORG, PROJECT, origin);
    expect(next1).toBe(`${id}_2026-12-10`);

    // Asked again with the same stale copy (the link is not in it yet): the same document, not a second one.
    expect(await o.createNextOccurrence(ctx(MGR), ORG, PROJECT, origin)).toBe(next1);
    expect(await allTasks(2)).toHaveLength(2);

    const successor = await findTask(next1 as string);
    expect(successor).toMatchObject({
      status: 'todo',
      dueDate: '2026-12-10',
      startDate: '2026-12-05',
      repeat: { frequency: 'weekly', interval: 1 },
      assigneeIds: [GUEST],
      labels: ['rent'],
      estimateMinutes: 90,
      actualMinutes: 0,
      createdById: MGR,
      nextOccurrenceId: null,
    });
    expect((await findTask(id, (t) => t.nextOccurrenceId === next1)).nextOccurrenceId).toBe(next1);

    // Once linked, a finished task creates nothing more.
    expect(await o.createNextOccurrence(ctx(MGR), ORG, PROJECT, { ...origin, nextOccurrenceId: next1 })).toBeNull();
  });

  it('a guest finishes the task; a manager who opens the project creates the next occurrence', async () => {
    const id = await weeklyRent();
    await o.updateTask(ctx(GUEST), ORG, PROJECT, id, { status: 'done' }, false);
    const origin = await findTask(id, (t) => t.status === 'done');

    await rejectsWith(o.createNextOccurrence(ctx(GUEST), ORG, PROJECT, origin), /permission/i);
    const created = await o.createNextOccurrence(ctx(MGR), ORG, PROJECT, origin);
    expect(created).toBe(`${id}_2026-12-10`);
  });

  it('the chain goes on: the occurrence, once finished, makes the one after it', async () => {
    const id = await weeklyRent();
    await o.updateTask(ctx(MGR), ORG, PROJECT, id, { status: 'done' }, true);
    const first = (await o.createNextOccurrence(ctx(MGR), ORG, PROJECT, await findTask(id, (t) => t.status === 'done'))) as string;

    await o.updateTask(ctx(MGR), ORG, PROJECT, first, { status: 'done' }, true);
    const second = await o.createNextOccurrence(ctx(MGR), ORG, PROJECT, await findTask(first, (t) => t.status === 'done'));
    expect(second).toBe(`${first}_2026-12-17`);
    expect(await allTasks(3)).toHaveLength(3);
  });

  it('a monthly task due on the 31st lands on the last day of a shorter month', async () => {
    const id = await o.createTask(ctx(MGR), ORG, PROJECT, { title: 'Month end', dueDate: '2027-01-31', repeat: { frequency: 'monthly', interval: 1 } });
    await o.updateTask(ctx(MGR), ORG, PROJECT, id, { status: 'done' }, true);
    const created = await o.createNextOccurrence(ctx(MGR), ORG, PROJECT, await findTask(id, (t) => t.status === 'done'));
    expect(created).toBe(`${id}_2027-02-28`);
    expect(await findTask(created as string)).toMatchObject({ dueDate: '2027-02-28' });
  });

  it('a one-off task creates nothing when it is finished', async () => {
    const id = await o.createTask(ctx(MGR), ORG, PROJECT, { title: 'Once', dueDate: '2026-12-03' });
    await o.updateTask(ctx(MGR), ORG, PROJECT, id, { status: 'done' }, true);
    expect(await o.createNextOccurrence(ctx(MGR), ORG, PROJECT, await findTask(id, (t) => t.status === 'done'))).toBeNull();
    expect(await allTasks(1)).toHaveLength(1);
  });
});
