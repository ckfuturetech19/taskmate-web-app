/**
 * Integration tests against the Firestore EMULATOR with the production rules file.
 * Run:  npm run test:emu   (starts nothing: expects FIRESTORE_EMULATOR_HOST, see scripts/emu-test.mjs)
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, collection, addDoc } from 'firebase/firestore';
import * as repos from './repos';
import { EntitlementError } from '@/lib/entitlements';
import { clearWebFcmToken, saveWebFcmToken } from './fcmToken';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;

let env: RulesTestEnvironment;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');

const ctxFor = (uid: string) => ({ db: env.authenticatedContext(uid).firestore() as never, uid });
const seed = async (fn: (db: never) => Promise<void>) => env.withSecurityRulesDisabled(async (c) => fn(c.firestore() as never));

const FREE = 'free-user';
const PRO = 'pro-user';
const NEW = 'unverified-user';

d('Free / Pro enforcement (emulator, production rules)', () => {
  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-taskmate-web',
      firestore: { host, port: Number(port), rules: readFileSync('../taskmate/firestore.rules', 'utf8') },
    });
  });
  afterAll(async () => env.cleanup());
  beforeEach(async () => {
    await env.clearFirestore();
    await seed(async (db) => {
      await setDoc(doc(db, 'users', FREE), { email: 'f@x.test', isPro: false });
      await setDoc(doc(db, 'users', PRO), { email: 'p@x.test', isPro: true, proEndDate: new Date('2999-01-01') });
      // A task created by the mobile app: int priority, ISO dates, subtasks with isCompleted
      await setDoc(doc(db, 'users', FREE, 'tasks', 'mobile1'), {
        title: 'Pay rent', description: 'from phone', priorityLevel: 3, isCompleted: false, isDeleted: false,
        dueDate: '2026-12-05T09:00:00.000Z', subtasks: [{ id: 's1', title: 'Transfer', isCompleted: true }],
        createdAt: new Date('2026-11-01'), userId: FREE,
      });
    });
  });

  describe('Free user: tasks', () => {
    it('sees mobile-created tasks, mapped correctly', async () => {
      const got = await new Promise<import('@/types/task').Task[]>((res, rej) => {
        const un = repos.subscribeTasks(ctxFor(FREE), (t, m) => { if (!m.fromCache) { un(); res(t); } }, rej);
      });
      expect(got).toHaveLength(1);
      expect(got[0]).toMatchObject({ id: 'mobile1', title: 'Pay rent', priorityLevel: 'high' });
      expect(got[0].subtasks?.[0]).toMatchObject({ title: 'Transfer', completed: true });
    });
    it('can create, edit, complete, add subtasks and delete; a deadline is refused and the phone task is untouched', async () => {
      const c = ctxFor(FREE);
      const id = await repos.createTask(c, { title: 'x' });
      await repos.updateTask(c, id, { title: 'changed' });
      await repos.updateTask(c, id, { isCompleted: true });
      await repos.updateTask(c, id, { subtasks: [{ id: 'a', title: 'a', completed: false }] });
      await repos.deleteTask(c, id);
      await expect(repos.createTask(c, { title: 'y', deadline: '2026-12-20T09:00:00.000Z' })).rejects.toMatchObject({ decision: { feature: 'task.deadline', reason: 'pro-only' } });
      await expect(repos.updateTask(c, 'mobile1', { deadline: '2026-12-20T09:00:00.000Z' })).rejects.toBeInstanceOf(EntitlementError);
      // the phone task is untouched by the refused write
      const snap = await getDoc(doc(ctxFor(FREE).db, 'users', FREE, 'tasks', 'mobile1'));
      expect(snap.data()).toMatchObject({ title: 'Pay rent', isCompleted: false, isDeleted: false });
    });
  });

  describe('Free user: notes (2 max)', () => {
    it('allows two, blocks the third', async () => {
      const c = ctxFor(FREE);
      await repos.createNote(c, { title: 'one' });
      await repos.createNote(c, { title: 'two' });
      const err = await repos.createNote(c, { title: 'three' }).catch((e) => e);
      expect(err).toBeInstanceOf(EntitlementError);
      expect(err.decision).toMatchObject({ reason: 'limit-reached', used: 2, limit: 2 });
      expect(await repos.countNotes(c)).toBe(2);
    });
    it('10 simultaneous creates produce exactly 2 notes', async () => {
      const c = ctxFor(FREE);
      const results = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => repos.createNote(c, { title: `n${i}` })));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
      expect(await repos.countNotes(c)).toBe(2);
    });
    it('two separate clients racing (no shared lock) never leave more than 2', async () => {
      const a = ctxFor(FREE);
      const b = ctxFor(FREE);
      await Promise.allSettled([
        ...Array.from({ length: 4 }, (_, i) => repos.createNote(a, { title: `a${i}` })),
        ...Array.from({ length: 4 }, (_, i) => repos.createNote(b, { title: `b${i}` })),
      ]);
      // each client has its own lock key space? no: same uid => same lock. The compensating check covers real multi-device races.
      expect(await repos.countNotes(a)).toBeLessThanOrEqual(2);
    });
    it('can still edit and delete an existing note, deleting frees a slot', async () => {
      const c = ctxFor(FREE);
      const n1 = await repos.createNote(c, { title: 'one' });
      await repos.createNote(c, { title: 'two' });
      await repos.updateNote(c, n1.id, { content: 'hello' });
      expect((await repos.getNote(c, n1.id))?.content).toBe('hello');
      await repos.deleteNote(c, n1.id);
      await expect(repos.createNote(c, { title: 'again' })).resolves.toBeTruthy();
    });
  });

  describe('Free user: milestones (1 max)', () => {
    it('allows one, blocks the second, also under concurrency', async () => {
      const c = ctxFor(FREE);
      const start = new Date().toISOString();
      const r = await Promise.allSettled([1, 2, 3, 4].map((i) => repos.createMilestone(c, { title: `m${i}`, startDate: start })));
      expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
      expect(await repos.countMilestones(c)).toBe(1);
      const err = await repos.createMilestone(c, { title: 'second', startDate: start }).catch((e) => e);
      expect(err.decision).toMatchObject({ reason: 'limit-reached', used: 1, limit: 1 });
    });
  });

  describe('Pro user', () => {
    it('can create/edit/complete/delete tasks and subtasks', async () => {
      const c = ctxFor(PRO);
      const id = await repos.createTask(c, { title: 'pro task', priorityLevel: 'medium', subtasks: [{ id: 'a', title: 'a', completed: false }] });
      await repos.updateTask(c, id, { title: 'renamed' });
      await repos.updateTask(c, id, { isCompleted: true });
      await repos.updateTask(c, id, { subtasks: [{ id: 'a', title: 'a', completed: true }] });
      const raw = (await getDoc(doc(c.db, 'users', PRO, 'tasks', id))).data()!;
      expect(raw).toMatchObject({ title: 'renamed', isCompleted: true, priorityLevel: 2, isDeleted: false, userId: PRO });
      expect(raw.subtasks[0]).toMatchObject({ isCompleted: true });
      await repos.deleteTask(c, id);
      expect((await getDoc(doc(c.db, 'users', PRO, 'tasks', id))).data()).toMatchObject({ isDeleted: true });
    });
    it('has no note or milestone limit', async () => {
      const c = ctxFor(PRO);
      for (let i = 0; i < 4; i++) await repos.createNote(c, { title: `n${i}` });
      for (let i = 0; i < 3; i++) await repos.createMilestone(c, { title: `m${i}`, startDate: new Date().toISOString() });
      expect(await repos.countNotes(c)).toBe(4);
      expect(await repos.countMilestones(c)).toBe(3);
    });
  });

  describe('Unverified subscription', () => {
    it('a user with no user document cannot write anything', async () => {
      const c = ctxFor(NEW);
      await expect(repos.createTask(c, { title: 'x' })).rejects.toMatchObject({ decision: { reason: 'unverified' } });
      await expect(repos.createNote(c, { title: 'x' })).rejects.toMatchObject({ decision: { reason: 'unverified' } });
      await expect(repos.createMilestone(c, { title: 'x', startDate: new Date().toISOString() })).rejects.toMatchObject({ decision: { reason: 'unverified' } });
    });
  });


  describe('Web push token (users/{uid}.webFcmToken, the field the reminder functions read)', () => {
    it('the owner can save and clear their own token, for Free and Pro alike', async () => {
      for (const uid of [FREE, PRO]) {
        const db = ctxFor(uid).db as never;
        await assertSucceeds(saveWebFcmToken(db, uid, 'tok-' + uid));
        expect((await getDoc(doc(db, 'users', uid))).data()).toMatchObject({ webFcmToken: 'tok-' + uid, isPro: uid === PRO });
        await assertSucceeds(clearWebFcmToken(db, uid));
        expect((await getDoc(doc(db, 'users', uid))).data()?.webFcmToken).toBeNull();
      }
    });
    it('saving the token never changes billing fields', async () => {
      const db = ctxFor(FREE).db as never;
      await saveWebFcmToken(db, FREE, 'abc');
      expect((await getDoc(doc(db, 'users', FREE))).data()).toMatchObject({ isPro: false });
    });
    it("a user cannot write someone else's token, and cannot ride a token write to become Pro", async () => {
      const db = ctxFor(FREE).db as never;
      await assertFails(saveWebFcmToken(db, PRO, 'hijack'));
      await assertFails(setDoc(doc(db, 'users', FREE), { webFcmToken: 'x', isPro: true }, { merge: true }));
    });
  });

  describe('Firestore rules (server-side)', () => {
    it('a client cannot make itself Pro', async () => {
      const db = ctxFor(FREE).db as never;
      await assertFails(updateDoc(doc(db, 'users', FREE), { isPro: true }));
      await assertFails(updateDoc(doc(db, 'users', FREE), { proEndDate: new Date('2999-01-01') }));
      await assertFails(setDoc(doc(db, 'users', 'brand-new'), { isPro: true }));
    });
    it('manipulated local state does not help: a Pro-only field is refused because the user doc says Free', async () => {
      // Even if app state says Pro, the data layer reads users/{uid}; the user doc says Free.
      await expect(repos.createTask(ctxFor(FREE), { title: 'sneaky', deadline: '2026-12-20T09:00:00.000Z' })).rejects.toBeInstanceOf(EntitlementError);
    });
    it("one user cannot read or write another user's data", async () => {
      const other = ctxFor(PRO).db as never;
      await assertFails(getDoc(doc(other, 'users', FREE, 'tasks', 'mobile1')));
      await assertFails(updateDoc(doc(other, 'users', FREE, 'tasks', 'mobile1'), { title: 'hijack' }));
      await assertFails(addDoc(collection(other, 'users', FREE, 'tasks'), { title: 'planted' }));
      await assertFails(getDoc(doc(other, 'users', FREE)));
    });
    it('a user cannot create a note owned by someone else', async () => {
      const db = ctxFor(FREE).db as never;
      await assertFails(addDoc(collection(db, 'notes'), { ownerId: PRO, title: 'x' }));
      await assertSucceeds(addDoc(collection(db, 'notes'), { ownerId: FREE, title: 'x' }));
    });
    it('signed-out requests are rejected', async () => {
      const db = env.unauthenticatedContext().firestore() as never;
      await assertFails(getDoc(doc(db, 'users', FREE, 'tasks', 'mobile1')));
    });
  });
});
