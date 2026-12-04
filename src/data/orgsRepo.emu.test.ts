/**
 * The organization repository against the Firestore EMULATOR with the production rules file.
 * Every write goes through the functions the UI calls, so these tests cover the real join, invite, role,
 * project, task, comment and time-tracking flows. Run: npm run test:emu
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import * as o from './orgsRepo';
import type { DataContext } from './guard';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');

const OWNER = 'u-owner';
const ADMIN = 'u-admin';
const MGR = 'u-mgr';
const MEM = 'u-mem';
const GUEST = 'u-guest';
const OUT = 'u-out';
const NEW = 'u-new';
const NEW_EMAIL = 'new@example.test';

let env: RulesTestEnvironment;
let ORG = '';

const ctx = (uid: string, email?: string, verified = true): DataContext => ({
  db: env.authenticatedContext(uid, email ? { email, email_verified: verified } : undefined).firestore() as never,
  uid,
});
const raw = <T>(fn: (db: never) => Promise<T>) => env.withSecurityRulesDisabled(async (c) => fn(c.firestore() as never));
/** Reads one document with the rules disabled (the helper above returns nothing, so the snapshot is kept here). */
const readRaw = async (path: string) => {
  let snap: { data: () => Record<string, unknown> | undefined } | undefined;
  await env.withSecurityRulesDisabled(async (c) => { snap = (await getDoc(doc(c.firestore() as never, path))) as never; });
  return snap?.data();
};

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

const rejectsWith = (p: Promise<unknown>, text: RegExp | string) => expect(p).rejects.toThrow(text);
/** The emulator reports a refused rule as "Missing or insufficient permissions", or with the rule trace ("false for ..."). */
const DENIED = /insufficient permissions|permission|false for/i;

/**
 * Writes a pending invitation the way the createOrgInvite callable does, because clients cannot write one (the rules
 * refuse it). `legacy` leaves out the expiry, as invitations made before expiry existed have none.
 */
const seedInvite = async (email: string, role: string, opts: { expiresInDays?: number; legacy?: boolean } = {}): Promise<string> => {
  // withSecurityRulesDisabled returns nothing, so the new id is kept in a variable.
  let id = '';
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as never;
    const ref = doc(collection(db, 'organizations', ORG, 'invites'));
    await setDoc(ref, {
      id: ref.id,
      orgId: ORG,
      email,
      role,
      status: 'pending',
      orgName: 'Acme',
      invitedBy: OWNER,
      invitedByName: 'Ada',
      createdAt: new Date(),
      ...(opts.legacy ? {} : { expiresAt: new Date(Date.now() + (opts.expiresInDays ?? 14) * 86_400_000), tokenHash: 'f'.repeat(64) }),
    });
    id = ref.id;
  });
  return id;
};

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-org-repo', firestore: { host, port: Number(port), rules: RULES } });
});
afterAll(async () => { await env.cleanup(); });

/** A fresh organization with an owner, an admin, a manager, a member and a guest, joined the way people really join. */
async function seedOrganization() {
  await env.clearFirestore();
  ORG = await o.createOrganization(ctx(OWNER, 'owner@example.test'), { name: 'Acme', description: 'Test org', ownerName: 'Olivia' });
  await o.joinWithCode(ctx(ADMIN), await o.createJoinCode(ctx(OWNER), ORG, 'admin'), 'Ada');
  await o.joinWithCode(ctx(MEM), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Mei');
  await o.joinWithCode(ctx(MGR), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Max');
  await o.setMemberRole(ctx(OWNER), ORG, MGR, 'manager');
  await o.joinWithCode(ctx(GUEST), await o.createJoinCode(ctx(OWNER), ORG, 'guest'), 'Gus');
}

d('Organization repository: flows against the rules', () => {
  beforeEach(seedOrganization);

  describe('organizations', () => {
    it('the owner sees the organization with the owner role', async () => {
      const rows = await next((ok, bad) => o.subscribeMyOrganizations(ctx(OWNER), ok, bad), (r) => r.some((x) => x.org.id === ORG));
      expect(rows.find((x) => x.org.id === ORG)).toMatchObject({ role: 'owner', org: { name: 'Acme', ownerId: OWNER } });
    });

    it('an organization needs a name', async () => {
      await rejectsWith(o.createOrganization(ctx(OWNER), { name: '   ' }), 'Give it a name.');
    });

    it('a logo must be a small image, and only managers of the organization change it', async () => {
      await rejectsWith(o.updateOrganization(ctx(OWNER), ORG, { logoDataUrl: 'data:text/html;base64,AAAA' }), 'PNG, JPEG, WebP or GIF');
      await rejectsWith(o.updateOrganization(ctx(OWNER), ORG, { logoDataUrl: `data:image/png;base64,${'A'.repeat(130_000)}` }), 'too large');
      await o.updateOrganization(ctx(ADMIN), ORG, { logoDataUrl: 'data:image/png;base64,iVBORw0KGgo=' });
      await rejectsWith(o.updateOrganization(ctx(MEM), ORG, { name: 'Renamed' }), /insufficient permissions|permission/i);
    });

    it('lists every member with their role', async () => {
      const members = await next((ok, bad) => o.subscribeMembers(ctx(MEM), ORG, ok, bad), (m) => m.length === 5);
      expect(Object.fromEntries(members.map((m) => [m.uid, m.role]))).toEqual({ [OWNER]: 'owner', [ADMIN]: 'admin', [MGR]: 'manager', [MEM]: 'member', [GUEST]: 'guest' });
    });
  });

  describe('joining and inviting', () => {
    it('a code joins at the role the code grants', async () => {
      const members = await next((ok, bad) => o.subscribeMembers(ctx(OWNER), ORG, ok, bad), (m) => m.length === 5);
      expect(members.find((m) => m.uid === GUEST)?.role).toBe('guest');
    });

    it('an expired code is refused', async () => {
      await raw((db) => setDoc(doc(db, 'org_invites/OLD12345'), { orgId: ORG, role: 'member', expiresAt: new Date('2020-01-01'), createdBy: OWNER }));
      await rejectsWith(o.joinWithCode(ctx(OUT), 'OLD12345', 'Out'), 'expired');
    });

    it('an unknown code is refused, and a malformed one is refused before any request', async () => {
      await rejectsWith(o.joinWithCode(ctx(OUT), 'NOPE2345', 'Out'), 'No organization has that invite code');
      await rejectsWith(o.joinWithCode(ctx(OUT), 'SHORT', 'Out'), '8 letters');
    });

    it('joining again is a no-op', async () => {
      const code = await o.createJoinCode(ctx(OWNER), ORG, 'member');
      await o.joinWithCode(ctx(OUT), code, 'Out');
      await expect(o.joinWithCode(ctx(OUT), code, 'Out')).resolves.toBe(ORG);
    });

    it('a member cannot create codes; a revoked code no longer joins', async () => {
      await rejectsWith(o.createJoinCode(ctx(MEM), ORG, 'member'), /insufficient permissions|permission/i);
      const code = await o.createJoinCode(ctx(OWNER), ORG, 'member');
      await o.revokeJoinCode(ctx(OWNER), code);
      await rejectsWith(o.joinWithCode(ctx(OUT), code, 'Out'), 'No organization has that invite code');
    });

    it('a code cannot grant the owner role', async () => {
      await rejectsWith(o.createJoinCode(ctx(OWNER), ORG, 'owner' as never), 'owner role');
    });

    it('admins list the organization\'s join codes; members cannot', async () => {
      const code = await o.createJoinCode(ctx(OWNER), ORG, 'guest', 3);
      const codes = await next((ok, bad) => o.subscribeJoinCodes(ctx(ADMIN), ORG, ok, bad), (list) => list.some((x) => x.code === code));
      expect(codes.find((x) => x.code === code)).toMatchObject({ orgId: ORG, role: 'guest', createdBy: OWNER });
      await expect(next((ok, bad) => o.subscribeJoinCodes(ctx(MEM), ORG, ok, bad), () => true)).rejects.toMatchObject({ code: 'permission-denied' });
    });

    it('an invitation for a verified invitee is accepted by them, and they join', async () => {
      const invId = await seedInvite(NEW_EMAIL, 'member');
      const invite = await next((ok, bad) => o.subscribeMyInvites(ctx(NEW, NEW_EMAIL, true), NEW_EMAIL, ok, bad), (list) => list.some((i) => i.id === invId));
      const mine = invite.find((i) => i.id === invId)!;
      expect(mine).toMatchObject({ role: 'member', status: 'pending', orgName: 'Acme', email: NEW_EMAIL });
      await o.acceptInvite(ctx(NEW, NEW_EMAIL, true), mine, 'Nia');
      const rows = await next((ok, bad) => o.subscribeMyOrganizations(ctx(NEW, NEW_EMAIL), ok, bad), (r) => r.some((x) => x.org.id === ORG));
      expect(rows.find((x) => x.org.id === ORG)?.role).toBe('member');
      const pending = await next((ok, bad) => o.subscribeOrgInvites(ctx(ADMIN), ORG, ok, bad), () => true);
      expect(pending.some((i) => i.id === invId)).toBe(false);
    });

    it('an unverified address cannot see invitations addressed to it', async () => {
      await seedInvite(NEW_EMAIL, 'member');
      await expect(next((ok, bad) => o.subscribeMyInvites(ctx(NEW, NEW_EMAIL, false), NEW_EMAIL, ok, bad), () => true)).rejects.toThrow();
    });

    it('a declined invitation no longer shows as pending', async () => {
      const invId = await seedInvite(NEW_EMAIL, 'member');
      const invite = await next((ok, bad) => o.subscribeMyInvites(ctx(NEW, NEW_EMAIL, true), NEW_EMAIL, ok, bad), (list) => list.some((i) => i.id === invId));
      await o.declineInvite(ctx(NEW, NEW_EMAIL, true), invite.find((i) => i.id === invId)!);
      const after = await next((ok, bad) => o.subscribeOrgInvites(ctx(OWNER), ORG, ok, bad), () => true);
      expect(after.some((i) => i.id === invId)).toBe(false);
    });

    it('nobody writes an invitation from the client: an owner, an admin and a manager are all refused', async () => {
      for (const uid of [OWNER, ADMIN, MGR]) {
        await rejectsWith(
          setDoc(doc(ctx(uid).db, `organizations/${ORG}/invites/client-${uid}`), {
            id: `client-${uid}`, orgId: ORG, email: NEW_EMAIL, role: 'member', status: 'pending', orgName: 'Acme', invitedBy: uid, invitedByName: 'Ada', createdAt: new Date(),
          }),
          /insufficient permissions|permission/i,
        );
      }
    });

    it('an invitation past its expiry cannot be accepted, but the invitee can still decline it', async () => {
      const expiredId = await seedInvite(NEW_EMAIL, 'member', { expiresInDays: -1 });
      const invite = await next((ok, bad) => o.subscribeMyInvites(ctx(NEW, NEW_EMAIL, true), NEW_EMAIL, ok, bad), (list) => list.some((i) => i.id === expiredId));
      const mine = invite.find((i) => i.id === expiredId)!;
      await rejectsWith(o.acceptInvite(ctx(NEW, NEW_EMAIL, true), mine, 'Nia'), /insufficient permissions|permission/i);
      await o.declineInvite(ctx(NEW, NEW_EMAIL, true), mine);
      const after = await next((ok, bad) => o.subscribeOrgInvites(ctx(OWNER), ORG, ok, bad), () => true);
      expect(after.some((i) => i.id === expiredId)).toBe(false);
    });

    it('an invitation made before expiry existed still accepts once, and an answered one cannot be accepted again', async () => {
      const LEG = 'u-legacy';
      const LEG_EMAIL = 'legacy@example.test';
      const legacyId = await seedInvite(LEG_EMAIL, 'member', { legacy: true });
      const invite = await next((ok, bad) => o.subscribeMyInvites(ctx(LEG, LEG_EMAIL, true), LEG_EMAIL, ok, bad), (list) => list.some((i) => i.id === legacyId));
      const mine = invite.find((i) => i.id === legacyId)!;
      await o.acceptInvite(ctx(LEG, LEG_EMAIL, true), mine, 'Lee');
      await rejectsWith(o.acceptInvite(ctx(LEG, LEG_EMAIL, true), mine, 'Lee'), /insufficient permissions|permission/i);
    });
  });

  describe('invitation links', () => {
    it('clients cannot read or write the link lookups: only the server holds them', async () => {
      const lookup = doc(ctx(ADMIN).db, `org_invite_tokens/${'f'.repeat(64)}`);
      await rejectsWith(getDoc(lookup), DENIED);
      await rejectsWith(setDoc(lookup, { orgId: ORG, inviteId: 'x', expiresAt: new Date() }), DENIED);
    });
  });

  describe('roles and removal', () => {
    it('an admin can make a member a manager, but cannot make an admin', async () => {
      await o.setMemberRole(ctx(ADMIN), ORG, MEM, 'manager');
      await rejectsWith(o.setMemberRole(ctx(ADMIN), ORG, GUEST, 'admin'), /insufficient permissions|permission/i);
      await rejectsWith(o.setMemberRole(ctx(ADMIN), ORG, GUEST, 'owner' as never), 'Ownership');
    });

    it('removing a member clears their team, project and task places, then they lose access', async () => {
      const teamId = await o.createTeam(ctx(MGR), ORG, { name: 'Design', managerIds: [MGR], memberIds: [GUEST, MEM] });
      const projectId = await o.createProject(ctx(MGR), ORG, { name: 'Launch', managerId: MGR, teamId, memberIds: [GUEST] });
      const taskId = await o.createTask(ctx(MGR), ORG, projectId, { title: 'Guest task', assigneeIds: [GUEST] });
      const projects = await next((ok, bad) => o.subscribeProjects(ctx(OWNER), ORG, true, ok, bad), (p) => p.length === 1);
      const teams = await next((ok, bad) => o.subscribeTeams(ctx(OWNER), ORG, ok, bad), (t) => t.length === 1);

      const { failed } = await o.removeMember(ctx(OWNER), { orgId: ORG, uid: GUEST, projects, teams });
      expect(failed).toBe(0);

      const team = await next((ok, bad) => o.subscribeTeams(ctx(OWNER), ORG, ok, bad), () => true);
      expect(team[0].memberIds).not.toContain(GUEST);
      const project = await next((ok, bad) => o.subscribeProject(ctx(OWNER), ORG, projectId, ok, bad), () => true);
      expect(project?.memberIds).not.toContain(GUEST);
      const task = await readRaw(`organizations/${ORG}/projects/${projectId}/tasks/${taskId}`);
      expect(task?.assigneeIds).not.toContain(GUEST);
      await expect(next((ok, bad) => o.subscribeProject(ctx(GUEST), ORG, projectId, ok, bad), (p) => p !== null)).rejects.toThrow();
    });

    it('a member leaves on their own, and cannot remove other members', async () => {
      await rejectsWith(
        o.removeMember(ctx(MEM), { orgId: ORG, uid: GUEST, projects: [], teams: [] }),
        /insufficient permissions|permission/i,
      );
      await o.leaveOrganization(ctx(MEM), ORG);
      await expect(getDoc(doc(ctx(MEM).db as never, `organizations/${ORG}/members/${MEM}`))).rejects.toThrow();
    });
  });

  describe('teams, projects and tasks', () => {
    it('a manager creates projects; a member cannot', async () => {
      await expect(o.createProject(ctx(MGR), ORG, { name: 'Launch' })).resolves.toEqual(expect.any(String));
      await rejectsWith(o.createProject(ctx(MEM), ORG, { name: 'Nope' }), /insufficient permissions|permission/i);
    });

    it('a project needs a valid date range', async () => {
      await rejectsWith(o.createProject(ctx(MGR), ORG, { name: 'Backwards', startDate: '2027-02-01', endDate: '2027-01-01' }), 'before the start date');
    });

    it('a guest sees only the tasks assigned to them; a guest cannot create tasks', async () => {
      const projectId = await o.createProject(ctx(MGR), ORG, { name: 'Launch', memberIds: [GUEST] });
      await o.createTask(ctx(MGR), ORG, projectId, { title: 'For the guest', assigneeIds: [GUEST] });
      await o.createTask(ctx(MGR), ORG, projectId, { title: 'For the member', assigneeIds: [MEM] });
      const guestView = await next((ok, bad) => o.subscribeProjectTasks(ctx(GUEST), ORG, projectId, false, ok, bad), (t) => t.length === 1);
      expect(guestView.map((t) => t.title)).toEqual(['For the guest']);
      await rejectsWith(o.createTask(ctx(GUEST), ORG, projectId, { title: 'Mine' }), /insufficient permissions|permission/i);
    });

    it('an assignee moves their own task on, and cannot rename it', async () => {
      const projectId = await o.createProject(ctx(MGR), ORG, { name: 'Launch', memberIds: [GUEST] });
      const taskId = await o.createTask(ctx(MGR), ORG, projectId, { title: 'Ship it', assigneeIds: [GUEST] });
      await o.updateTask(ctx(GUEST), ORG, projectId, taskId, { status: 'done' }, false);
      const row = await readRaw(`organizations/${ORG}/projects/${projectId}/tasks/${taskId}`);
      expect(row).toMatchObject({ status: 'done', completedById: GUEST });
      await rejectsWith(o.updateTask(ctx(GUEST), ORG, projectId, taskId, { title: 'Renamed' }, true), /insufficient permissions|permission/i);
    });

    it('a task depends on others and its dependencies are kept', async () => {
      const projectId = await o.createProject(ctx(MGR), ORG, { name: 'Launch' });
      const first = await o.createTask(ctx(MGR), ORG, projectId, { title: 'First' });
      const second = await o.createTask(ctx(MGR), ORG, projectId, { title: 'Second', dependencyIds: [first], dueDate: '2027-03-01', estimateMinutes: 90 });
      const rows = await next((ok, bad) => o.subscribeProjectTasks(ctx(MGR), ORG, projectId, true, ok, bad), (t) => t.length === 2);
      expect(rows.find((t) => t.id === second)).toMatchObject({ dependencyIds: [first], dueDate: '2027-03-01', estimateMinutes: 90 });
    });

    it('a team manager changes the team; a plain team member cannot', async () => {
      const teamId = await o.createTeam(ctx(MGR), ORG, { name: 'Design', managerIds: [MGR], memberIds: [MEM] });
      await o.updateTeam(ctx(MGR), ORG, teamId, { memberIds: [MEM, GUEST] });
      await rejectsWith(o.updateTeam(ctx(MEM), ORG, teamId, { name: 'Renamed' }), /insufficient permissions|permission/i);
    });
  });

  describe('comments, subtasks and links', () => {
    let projectId = '';
    let taskId = '';
    beforeEach(async () => {
      projectId = await o.createProject(ctx(MGR), ORG, { name: 'Launch', memberIds: [GUEST] });
      taskId = await o.createTask(ctx(MGR), ORG, projectId, { title: 'Write spec', assigneeIds: [GUEST, MEM] });
    });

    it('people who can see a task comment on it; an author edits only their own comment', async () => {
      await o.addComment(ctx(GUEST), ORG, projectId, taskId, '  On it  ');
      const comments = await next((ok, bad) => o.subscribeComments(ctx(MEM), ORG, projectId, taskId, ok, bad), (c) => c.length === 1);
      expect(comments[0]).toMatchObject({ body: 'On it', authorId: GUEST });
      await rejectsWith(o.editComment(ctx(MEM), ORG, projectId, taskId, comments[0].id, 'Mine now'), /insufficient permissions|permission/i);
      await o.editComment(ctx(GUEST), ORG, projectId, taskId, comments[0].id, 'On it today');
      await rejectsWith(o.addComment(ctx(MEM), ORG, projectId, taskId, '   '), 'Write something');
    });

    it('outsiders cannot comment on a task', async () => {
      await rejectsWith(o.addComment(ctx(OUT), ORG, projectId, taskId, 'Hi'), /insufficient permissions|permission/i);
    });

    it('subtasks are added and ticked off', async () => {
      await o.addSubtask(ctx(MEM), ORG, projectId, taskId, 'Draft');
      const subs = await next((ok, bad) => o.subscribeSubtasks(ctx(MGR), ORG, projectId, taskId, ok, bad), (s) => s.length === 1);
      await o.setSubtaskDone(ctx(MEM), ORG, projectId, taskId, subs[0].id, true);
      const after = await next((ok, bad) => o.subscribeSubtasks(ctx(MGR), ORG, projectId, taskId, ok, bad), (s) => s[0]?.done === true);
      expect(after[0]).toMatchObject({ title: 'Draft', done: true });
    });

    it('attachments are https links only', async () => {
      await rejectsWith(o.addAttachmentLink(ctx(MEM), ORG, projectId, taskId, { name: 'Spec', url: 'http://example.test/spec' }), 'https://');
      await o.addAttachmentLink(ctx(MEM), ORG, projectId, taskId, { name: 'Spec', url: 'https://example.test/spec' });
      const links = await next((ok, bad) => o.subscribeAttachments(ctx(GUEST), ORG, projectId, taskId, ok, bad), (a) => a.length === 1);
      expect(links[0]).toMatchObject({ name: 'Spec', url: 'https://example.test/spec' });
    });
  });

  describe('time tracking', () => {
    let projectId = '';
    let taskId = '';
    beforeEach(async () => {
      projectId = await o.createProject(ctx(MGR), ORG, { name: 'Launch', memberIds: [GUEST] });
      taskId = await o.createTask(ctx(MGR), ORG, projectId, { title: 'Write spec', assigneeIds: [MEM], estimateMinutes: 60 });
    });

    it('a timer starts on the profile and stops into the task actual minutes', async () => {
      const entryId = await o.startTimer(ctx(MEM), ORG, projectId, taskId);
      const profile = await readRaw(`user_profiles/${MEM}`);
      expect(profile?.activeTimer).toMatchObject({ orgId: ORG, taskId, entryId });
      // The server records when the timer started; backdate it so the stop reports 45 minutes the server can confirm.
      await raw((db) => updateDoc(doc(db, `organizations/${ORG}/projects/${projectId}/tasks/${taskId}/timeEntries/${entryId}`), { startedAt: new Date(Date.now() - 45 * 60_000) }));
      const startedAt = new Date(Date.now() - 45 * 60_000).toISOString();
      const minutes = await o.stopTimer(ctx(MEM), { orgId: ORG, projectId, taskId, entryId }, startedAt, 'Drafting');
      expect(minutes).toBeGreaterThanOrEqual(45);
      const task = await readRaw(`organizations/${ORG}/projects/${projectId}/tasks/${taskId}`);
      expect(task?.actualMinutes).toBe(minutes);
      const after = await readRaw(`user_profiles/${MEM}`);
      expect(after?.activeTimer).toBeNull();
    });

    it('manual time adds to actual minutes, and deleting it takes the minutes back off', async () => {
      await o.addManualTime(ctx(MEM), ORG, projectId, taskId, { minutes: 50, date: '2027-01-05', note: 'Outline' });
      const entries = await next((ok, bad) => o.subscribeTimeEntries(ctx(MEM), ORG, projectId, taskId, true, ok, bad), (e) => e.length === 1);
      expect(entries[0]).toMatchObject({ userId: MEM, minutes: 50, note: 'Outline' });
      const task = await readRaw(`organizations/${ORG}/projects/${projectId}/tasks/${taskId}`);
      expect(task?.actualMinutes).toBe(50);
      await o.deleteTimeEntry(ctx(MEM), ORG, projectId, taskId, entries[0]);
      const back = await readRaw(`organizations/${ORG}/projects/${projectId}/tasks/${taskId}`);
      expect(back?.actualMinutes).toBe(0);
    });

    it('a manager lists everyone entries on a task; a guest with no access is refused, and lists only their own', async () => {
      await o.addManualTime(ctx(MEM), ORG, projectId, taskId, { minutes: 30, date: '2027-01-05' });
      const all = await next((ok, bad) => o.subscribeTimeEntries(ctx(MGR), ORG, projectId, taskId, false, ok, bad), (e) => e.length === 1);
      expect(all[0].userId).toBe(MEM);
      await expect(next((ok, bad) => o.subscribeTimeEntries(ctx(GUEST), ORG, projectId, taskId, false, ok, bad), () => true)).rejects.toMatchObject({ code: 'permission-denied' });
      const mine = await next((ok, bad) => o.subscribeTimeEntries(ctx(GUEST), ORG, projectId, taskId, true, ok, bad), () => true);
      expect(mine).toEqual([]);
    });

    it('nothing is recorded while time tracking is off', async () => {
      await o.updateOrganization(ctx(OWNER), ORG, { timeTrackingEnabled: false });
      await rejectsWith(o.addManualTime(ctx(MEM), ORG, projectId, taskId, { minutes: 20, date: '2027-01-05' }), /insufficient permissions|permission/i);
    });

    it('a guest who is not assigned to a task cannot log time on it', async () => {
      await rejectsWith(o.addManualTime(ctx(GUEST), ORG, projectId, taskId, { minutes: 20, date: '2027-01-05' }), /insufficient permissions|permission/i);
    });

    it('a manual entry needs a positive number of minutes', async () => {
      await rejectsWith(o.addManualTime(ctx(MEM), ORG, projectId, taskId, { minutes: 0, date: '2027-01-05' }), 'Enter how many minutes');
    });
  });

  describe('task teams and time reports', () => {
    let projectId = '';
    let taskId = '';
    beforeEach(async () => {
      projectId = await o.createProject(ctx(MGR), ORG, { name: 'Launch', memberIds: [GUEST] });
      taskId = await o.createTask(ctx(MGR), ORG, projectId, { title: 'Draft brief', assigneeIds: [MEM] });
    });

    it('a task keeps its own team, and clearing it returns the task to the project team', async () => {
      const teamId = await o.createTeam(ctx(MGR), ORG, { name: 'Design', managerIds: [MGR], memberIds: [MEM] });
      const other = await o.createTask(ctx(MGR), ORG, projectId, { title: 'Review', teamId });
      const rows = await next((ok, bad) => o.subscribeProjectTasks(ctx(MGR), ORG, projectId, true, ok, bad), (t) => t.length === 2);
      expect(rows.find((t) => t.id === other)).toMatchObject({ teamId });
      expect(rows.find((t) => t.id === taskId)).toMatchObject({ teamId: null });
      await o.updateTask(ctx(MGR), ORG, projectId, other, { teamId: null }, true);
      const after = await readRaw(`organizations/${ORG}/projects/${projectId}/tasks/${other}`);
      expect(after?.teamId).toBeNull();
    });

    it('a manager reads the time logged on each task; a guest who cannot read it gets the task listed as denied', async () => {
      await o.addManualTime(ctx(MEM), ORG, projectId, taskId, { minutes: 40, date: '2027-01-05' });
      const tasks = await next((ok, bad) => o.subscribeProjectTasks(ctx(MGR), ORG, projectId, true, ok, bad), (t) => t.some((x) => x.actualMinutes === 40));
      const manager = await o.fetchTimeEntries(ctx(MGR), tasks);
      expect(manager.denied).toEqual([]);
      expect(manager.entries).toEqual([expect.objectContaining({ userId: MEM, minutes: 40, taskId })]);
      const guest = await o.fetchTimeEntries(ctx(GUEST), tasks);
      expect(guest.entries).toEqual([]);
      expect(guest.denied).toEqual([taskId]);
    });

    it('a task with no minutes logged is not read at all', async () => {
      const tasks = await next((ok, bad) => o.subscribeProjectTasks(ctx(MGR), ORG, projectId, true, ok, bad), (t) => t.length === 1);
      await expect(o.fetchTimeEntries(ctx(MGR), tasks)).resolves.toEqual({ entries: [], denied: [] });
    });
  });

  describe('activity', () => {
    it('staff read the feed; a guest cannot', async () => {
      await o.logActivity(ctx(MEM), ORG, { type: 'task.created', summary: 'Mei created a task', actorName: 'Mei' });
      const feed = await next((ok, bad) => o.subscribeActivity(ctx(MEM), ORG, ok, bad), (a) => a.length === 1);
      expect(feed[0]).toMatchObject({ type: 'task.created', actorName: 'Mei' });
      await expect(next((ok, bad) => o.subscribeActivity(ctx(GUEST), ORG, ok, bad), () => true)).rejects.toThrow();
    });

    it('an entry is always written as the signed-in person', async () => {
      await o.logActivity(ctx(MEM), ORG, { type: 'x', summary: 'by mei', actorName: 'Mei' });
      const feed = await next((ok, bad) => o.subscribeActivity(ctx(OWNER), ORG, ok, bad), (a) => a.length === 1);
      expect(feed[0].actorId).toBe(MEM);
    });
  });
});
