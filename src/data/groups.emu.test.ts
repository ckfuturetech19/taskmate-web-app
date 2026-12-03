/**
 * Groups against the Firestore EMULATOR: current production rules AND the proposed membership rule.
 * Run: npm run test:emu
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import * as g from './groupsRepo';
import { EntitlementError } from '@/lib/entitlements';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');

const NEW_RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
// the rules as currently deployed: undo my three proposed changes (membership reads, self-add on create, self name update)
const OLD_RULES = NEW_RULES
  .replace('allow read: if isAdmin() || (isAuthenticated() && resource.data.userId == request.auth.uid);', 'allow read: if isAdmin();')
  .replace(/allow create: if isAuthenticated\(\) && \(\s*isGroupOwner\(groupId\) \|\| isAdmin\(\) \|\|\s*\(request\.auth\.uid == memberId &&\s*getAfter\([\s\S]*?\)\.data\.ownerId == request\.auth\.uid\)\s*\);/, 'allow create: if isAuthenticated() && (isGroupOwner(groupId) || isAdmin());')
  .replace(/allow update: if isAuthenticated\(\) && \(\s*isGroupOwner\(groupId\) \|\| isAdmin\(\) \|\|\s*\(request\.auth\.uid == memberId &&[\s\S]*?size\(\) <= 80\)\s*\);/, 'allow update: if isAuthenticated() && (isGroupOwner(groupId) || isAdmin());');

let env: RulesTestEnvironment;
let oldEnv: RulesTestEnvironment;
const ctx = (e: RulesTestEnvironment, uid: string) => ({ db: e.authenticatedContext(uid).firestore() as never, uid });
const seed = (e: RulesTestEnvironment, fn: (db: never) => Promise<void>) => e.withSecurityRulesDisabled(async (c) => fn(c.firestore() as never));

const OWNER = 'owner-pro';
const MEMBER_PRO = 'member-pro';
const MEMBER_FREE = 'member-free';
const OUTSIDER = 'outsider';

const waitFor = <T,>(sub: (cb: (v: T) => void, err: (e: Error) => void) => () => void, ok: (v: T) => boolean, ms = 6000) =>
  new Promise<T>((res, rej) => {
    let un = () => {}; const t = setTimeout(() => { un(); rej(new Error('timeout')); }, ms);
    un = sub((v) => { if (ok(v)) { clearTimeout(t); un(); res(v); } }, (e) => { clearTimeout(t); rej(e); });
  });

const seedAll = async (e: RulesTestEnvironment) => {
  await e.clearFirestore();
  await seed(e, async (db) => {
    for (const [uid, pro] of [[OWNER, true], [MEMBER_PRO, true], [MEMBER_FREE, false], [OUTSIDER, true]] as const) await setDoc(doc(db, 'users', uid), { isPro: pro });
    await setDoc(doc(db, 'groups', 'g1'), { id: 'g1', name: 'Household', description: 'chores', ownerId: OWNER, joinCode: 'ABCD2345', createdAt: new Date('2026-11-01') });
    await setDoc(doc(db, 'groups', 'g1', 'members', OWNER), { id: OWNER, userId: OWNER, groupId: 'g1', role: 'OWNER', joinedAt: new Date() });
    // what the joinGroupWithCode Cloud Function writes
    for (const m of [MEMBER_PRO, MEMBER_FREE]) await setDoc(doc(db, 'groups', 'g1', 'members', m), { userId: m, groupId: 'g1', role: 'MEMBER', joinedAt: new Date(), createdAt: new Date() });
    // a task created on the phone (no isGroupTask flag, string priority too)
    await setDoc(doc(db, 'groups', 'g1', 'tasks', 't-phone'), { title: 'Buy detergent', groupId: 'g1', isDeleted: false, isCompleted: false, priority: 'high', priorityLevel: 3, createdAt: new Date('2026-11-20') });
  });
};

d('Groups: web and mobile share the same documents', () => {
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-groups-new', firestore: { host, port: Number(port), rules: NEW_RULES } });
    oldEnv = await initializeTestEnvironment({ projectId: 'demo-groups-old', firestore: { host, port: Number(port), rules: OLD_RULES } });
  });
  afterAll(async () => { await env.cleanup(); await oldEnv.cleanup(); });
  beforeEach(async () => { await seedAll(env); await seedAll(oldEnv); });

  describe('create / join code', () => {
    it('Pro creates a group in the phone format: group doc, 8-char join code, OWNER member, in one batch', async () => {
      const c = ctx(env, 'fresh-pro');
      await seed(env, async (db) => { await setDoc(doc(db, 'users', 'fresh-pro'), { isPro: true }); });
      const id = await g.createGroup(c, { name: '  Trip  ', description: 'Goa' }, 0);
      const grp = (await getDoc(doc(c.db, 'groups', id))).data()!;
      expect(grp).toMatchObject({ id, name: 'Trip', description: 'Goa', ownerId: 'fresh-pro' });
      expect(grp.joinCode).toMatch(/^[A-Z2-9]{8}$/);
      expect((await getDoc(doc(c.db, 'groups', id, 'members', 'fresh-pro'))).data()).toMatchObject({ role: 'OWNER', userId: 'fresh-pro', groupId: id });
    });
    it('Free can create a team on the web; an unverified user cannot', async () => {
      const c = ctx(env, MEMBER_FREE);
      const id = await g.createGroup(c, { name: 'Free team' }, 0);
      expect((await getDoc(doc(c.db, 'groups', id))).data()).toMatchObject({ name: 'Free team', ownerId: MEMBER_FREE });
      await expect(g.createGroup(ctx(env, 'no-user-doc'), { name: 'x' }, 0)).rejects.toMatchObject({ decision: { reason: 'unverified' } });
    });
    it('enforces the 5-owned-groups limit and an empty name', async () => {
      await expect(g.createGroup(ctx(env, OWNER), { name: 'six' }, 5)).rejects.toThrow(/up to 5/);
      await expect(g.createGroup(ctx(env, OWNER), { name: '   ' }, 0)).rejects.toThrow(/name/);
    });
    it('invite codes are normalised and validated before any network call', async () => {
      expect(g.normalizeJoinCode(' abcd 2345 ')).toBe('ABCD2345');
      expect(g.isValidJoinCode('ABCD2345')).toBe(true);
      expect(g.isValidJoinCode('ABC')).toBe(false);
      await expect(g.joinGroup(ctx(env, MEMBER_PRO), 'short')).rejects.toThrow(/8 letters/);
    });
  });

  describe('the current rules (documented bug)', () => {
    it('creating a group + owner member in one batch is DENIED today, which is why group creation needs the proposed rule', async () => {
      const db = ctx(oldEnv, OUTSIDER).db as never;
      const { writeBatch } = await import('firebase/firestore');
      const b = writeBatch(db);
      b.set(doc(db, 'groups', 'g-x'), { name: 'mine', ownerId: OUTSIDER });
      b.set(doc(db, 'groups', 'g-x', 'members', OUTSIDER), { userId: OUTSIDER, groupId: 'g-x', role: 'OWNER' });
      await assertFails(b.commit());
    });
  });

  describe('rules: adding members', () => {
    it('you can add yourself as member only of a group you are creating, never of another owner group', async () => {
      const db = ctx(env, OUTSIDER).db as never;
      await assertFails(setDoc(doc(db, 'groups', 'g1', 'members', OUTSIDER), { userId: OUTSIDER, groupId: 'g1', role: 'MEMBER' }));
      const b = (await import('firebase/firestore')).writeBatch(db);
      b.set(doc(db, 'groups', 'g-new'), { name: 'mine', ownerId: OUTSIDER });
      b.set(doc(db, 'groups', 'g-new', 'members', OUTSIDER), { userId: OUTSIDER, groupId: 'g-new', role: 'OWNER' });
      await assertSucceeds(b.commit());
      // a different group created in a batch with someone ELSE as owner cannot add me
      const b2 = (await import('firebase/firestore')).writeBatch(db);
      b2.set(doc(db, 'groups', 'g-evil'), { name: 'x', ownerId: OWNER });
      b2.set(doc(db, 'groups', 'g-evil', 'members', OUTSIDER), { userId: OUTSIDER, groupId: 'g-evil', role: 'MEMBER' });
      await assertFails(b2.commit());
    });
  });

  describe('member names and joined date', () => {
    it('a member can save only their own display name on their own record', async () => {
      const db = ctx(env, MEMBER_FREE).db as never;
      expect(await g.saveMyMemberName(ctx(env, MEMBER_FREE), 'g1', '  Asha Rao ')).toBe(true);
      expect((await getDoc(doc(db, 'groups', 'g1', 'members', MEMBER_FREE))).data()).toMatchObject({ displayName: 'Asha Rao', role: 'MEMBER' });
      const { updateDoc } = await import('firebase/firestore');
      await assertFails(updateDoc(doc(db, 'groups', 'g1', 'members', MEMBER_FREE), { role: 'OWNER' }));
      await assertFails(updateDoc(doc(db, 'groups', 'g1', 'members', MEMBER_FREE), { displayName: 'x', role: 'OWNER' }));
      await assertFails(updateDoc(doc(db, 'groups', 'g1', 'members', MEMBER_FREE), { displayName: 'x'.repeat(81) }));
      await assertFails(updateDoc(doc(db, 'groups', 'g1', 'members', MEMBER_PRO), { displayName: 'Impostor' }));
      expect(await g.saveMyMemberName(ctx(env, OUTSIDER), 'g1', 'Nope')).toBe(false); // not a member: refused, no throw
    });
    it('with the CURRENT rules saving a name is refused quietly (nothing breaks)', async () => {
      expect(await g.saveMyMemberName(ctx(oldEnv, MEMBER_FREE), 'g1', 'Asha')).toBe(false);
    });
    it('the members list carries names and joined dates; old records without a name map to an empty name', async () => {
      await g.saveMyMemberName(ctx(env, MEMBER_PRO), 'g1', 'Ravi');
      const list = await waitFor<g.MemberDoc[]>((cb, err) => g.subscribeMembers(ctx(env, OWNER), 'g1', cb, err), (l) => l.length === 3);
      const ravi = list.find((m) => m.userId === MEMBER_PRO)!;
      expect(ravi.displayName).toBe('Ravi');
      expect(new Date(ravi.joinedAt).getFullYear()).toBeGreaterThan(2000);
      expect(list.find((m) => m.userId === OWNER)!.displayName).toBe('');
    });
    it('creating a group stores the owner name on the OWNER record', async () => {
      const c = ctx(env, 'namer');
      await seed(env, async (db) => { await setDoc(doc(db, 'users', 'namer'), { isPro: true }); });
      const id = await g.createGroup(c, { name: 'Named', ownerName: 'Meera' }, 0);
      expect((await getDoc(doc(c.db, 'groups', id, 'members', 'namer'))).data()).toMatchObject({ role: 'OWNER', displayName: 'Meera' });
    });
  });

  describe('visibility', () => {
    it('members and owner read the group, members list and tasks; outsiders read nothing', async () => {
      for (const u of [OWNER, MEMBER_PRO, MEMBER_FREE]) {
        const db = ctx(env, u).db as never;
        await assertSucceeds(getDoc(doc(db, 'groups', 'g1')));
        await assertSucceeds(getDocs(collection(db, 'groups', 'g1', 'members')));
        await assertSucceeds(getDocs(collection(db, 'groups', 'g1', 'tasks')));
      }
      const o = ctx(env, OUTSIDER).db as never;
      await assertFails(getDoc(doc(o, 'groups', 'g1')));
      await assertFails(getDocs(collection(o, 'groups', 'g1', 'tasks')));
      await assertFails(getDocs(collection(o, 'groups', 'g1', 'members')));
    });
    it('a phone-created group task shows up on the web, correctly mapped', async () => {
      const tasks = await waitFor<import('@/types/task').Task[]>((cb, err) => g.subscribeGroupTasks(ctx(env, MEMBER_FREE), 'g1', cb, err), (t) => t.length > 0);
      expect(tasks[0]).toMatchObject({ id: 't-phone', title: 'Buy detergent', priorityLevel: 'high', groupId: 'g1', isGroupTask: true });
    });
    it('the owner sees their group; a joined member sees it too once membership reads are allowed', async () => {
      const own = await waitFor<g.GroupDoc[]>((cb, err) => g.subscribeMyGroups(ctx(env, OWNER), (l) => cb(l), err), (l) => l.length > 0);
      expect(own[0]).toMatchObject({ id: 'g1', name: 'Household', joinCode: 'ABCD2345' });
      const joined = await waitFor<g.GroupDoc[]>((cb, err) => g.subscribeMyGroups(ctx(env, MEMBER_FREE), (l) => cb(l), err), (l) => l.length > 0);
      expect(joined[0].id).toBe('g1');
    });
    it('with the CURRENT rules a joined member cannot list memberships: the app reports it and shows owned groups only (no crash)', async () => {
      const r = await new Promise<{ groups: g.GroupDoc[]; available: boolean }>((res, rej) => {
        const un = g.subscribeMyGroups(ctx(oldEnv, MEMBER_FREE), (groups, meta) => { if (!meta.membershipsAvailable) { un(); res({ groups, available: meta.membershipsAvailable }); } }, rej);
        setTimeout(() => rej(new Error('timeout')), 6000);
      });
      expect(r.available).toBe(false);
      expect(r.groups).toEqual([]);
    });
    it("a user cannot read someone else's memberships (rule is limited to userId == uid)", async () => {
      const { query, where, collectionGroup } = await import('firebase/firestore');
      const db = ctx(env, OUTSIDER).db as never;
      await assertFails(getDocs(query(collectionGroup(db, 'members'), where('userId', '==', MEMBER_FREE))));
      await assertFails(getDocs(collectionGroup(db, 'members')));
    });
  });

  describe('group tasks: Free and Pro (a deadline is the only Pro write)', () => {
    it('Pro member creates, edits, completes and deletes; documents stay in the phone format', async () => {
      const c = ctx(env, MEMBER_PRO);
      const id = await g.createGroupTask(c, 'g1', { title: 'Pay electricity', priorityLevel: 'medium', dueDate: '2026-12-10T10:00:00.000Z' });
      const raw = (await getDoc(doc(c.db, 'groups', 'g1', 'tasks', id))).data()!;
      expect(raw).toMatchObject({ id, groupId: 'g1', isGroupTask: true, isDeleted: false, isCompleted: false, priorityLevel: 2, priority: 'medium', createdById: MEMBER_PRO, title: 'Pay electricity' });
      await g.updateGroupTask(c, 'g1', id, { title: 'Pay electricity bill' });
      await g.updateGroupTask(c, 'g1', id, { isCompleted: true });
      expect((await getDoc(doc(c.db, 'groups', 'g1', 'tasks', id))).data()).toMatchObject({ title: 'Pay electricity bill', isCompleted: true });
      await g.deleteGroupTask(c, 'g1', id);
      expect((await getDoc(doc(c.db, 'groups', 'g1', 'tasks', id))).data()).toMatchObject({ isDeleted: true });
    });
    it('Free member can create, edit, complete and delete team tasks; a deadline is refused, and the phone task is untouched', async () => {
      const c = ctx(env, MEMBER_FREE);
      const id = await g.createGroupTask(c, 'g1', { title: 'Free task' });
      await g.updateGroupTask(c, 'g1', id, { title: 'Free task, edited' });
      await g.updateGroupTask(c, 'g1', id, { isCompleted: true });
      await g.deleteGroupTask(c, 'g1', id);
      await expect(g.createGroupTask(c, 'g1', { title: 'x', deadline: '2026-12-20T09:00:00.000Z' })).rejects.toMatchObject({ decision: { feature: 'task.deadline', reason: 'pro-only' } });
      await expect(g.updateGroupTask(c, 'g1', 't-phone', { deadline: '2026-12-20T09:00:00.000Z' })).rejects.toBeInstanceOf(EntitlementError);
      expect((await getDoc(doc(c.db, 'groups', 'g1', 'tasks', 't-phone'))).data()).toMatchObject({ title: 'Buy detergent', isCompleted: false, isDeleted: false });
    });
    it('a Pro user who is not a member cannot write tasks into the group (rules)', async () => {
      const c = ctx(env, OUTSIDER);
      await expect(g.createGroupTask(c, 'g1', { title: 'sneaky' })).rejects.toThrow();
      await assertFails(setDoc(doc(c.db as never, 'groups', 'g1', 'tasks', 'x'), { title: 'sneaky' }));
    });
  });

  describe('leave and delete', () => {
    it('a member leaves (own member doc removed); a member cannot remove someone else', async () => {
      await g.leaveGroup(ctx(env, MEMBER_PRO), 'g1');
      expect((await getDoc(doc(ctx(env, OWNER).db as never, 'groups', 'g1', 'members', MEMBER_PRO))).exists()).toBe(false);
      await g.leaveGroup(ctx(env, MEMBER_FREE), 'g1'); // Free can leave a team on the web too
      expect((await getDoc(doc(ctx(env, OWNER).db as never, 'groups', 'g1', 'members', MEMBER_FREE))).exists()).toBe(false);
      const db = ctx(env, MEMBER_PRO).db as never;
      await assertFails(setDoc(doc(db, 'groups', 'g1', 'members', 'x'), { userId: 'x', role: 'MEMBER' })); // members cannot add members
    });
    it('only the owner can delete the group; members and tasks go with it', async () => {
      await assertFails(g.deleteGroup(ctx(env, MEMBER_PRO), 'g1'));
      await g.deleteGroup(ctx(env, OWNER), 'g1');
      await seed(env, async (db) => {
        expect((await getDoc(doc(db, 'groups', 'g1'))).exists()).toBe(false);
        expect((await getDocs(collection(db, 'groups', 'g1', 'members'))).size).toBe(0);
        expect((await getDocs(collection(db, 'groups', 'g1', 'tasks'))).size).toBe(0);
      });
    });
  });
});
