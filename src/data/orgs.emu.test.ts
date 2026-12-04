/**
 * Organization rules against the Firestore EMULATOR, using the production rules file (../taskmate/firestore.rules).
 * Each test signs in as one of the roles (owner, admin, manager, member, guest) or as an outsider, and checks
 * what the backend allows. Run: npm run test:emu
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');

const OWNER = 'u-owner';
const OWNER_EMAIL = 'owner@example.test';
const ADMIN = 'u-admin';
const MGR = 'u-mgr';
const MEM = 'u-mem';
const GUEST = 'u-guest';
const OUT = 'u-out';
const OUT_EMAIL = 'out@example.test';
const NEW = 'u-new';
const NEW_EMAIL = 'new@example.test';

let env: RulesTestEnvironment;

/** A client signed in as `uid`. Email claims are passed the way Firebase Auth puts them in the ID token. */
const as = (uid: string, email?: string, verified = true) =>
  env.authenticatedContext(uid, email ? { email, email_verified: verified } : undefined).firestore() as never;

/** Runs a write with security rules disabled: used for setup that is not part of the behaviour under test. */
const raw = (fn: (db: never) => Promise<unknown>) => env.withSecurityRulesDisabled(async (c) => fn(c.firestore() as never));

const seedAll = async () => {
  await env.clearFirestore();
  await raw(async (db) => {
    const put = (path: string, data: object) => setDoc(doc(db, path), data);
    await put('organizations/o1', { id: 'o1', name: 'Acme', ownerId: OWNER, timeTrackingEnabled: true, createdAt: new Date('2026-11-01') });
    const people: Array<[string, string, string]> = [[OWNER, 'owner', 'Olivia'], [ADMIN, 'admin', 'Ada'], [MGR, 'manager', 'Max'], [MEM, 'member', 'Mei'], [GUEST, 'guest', 'Gus']];
    for (const [uid, role, name] of people) {
      await put(`organizations/o1/members/${uid}`, { userId: uid, orgId: 'o1', role, displayName: name, joinedAt: new Date('2026-11-02') });
    }
    await put('organizations/o1/departments/d1', { name: 'Engineering' });
    await put('organizations/o1/teams/t1', { name: 'Design', departmentId: 'd1', managerIds: [MGR], memberIds: [MEM] });
    await put('organizations/o1/projects/p1', { name: 'Launch', orgId: 'o1', ownerId: MGR, managerId: null, teamId: 't1', memberIds: [GUEST], status: 'active', priority: 'high', progress: 0 });
    await put('organizations/o1/projects/p2', { name: 'Ops', orgId: 'o1', ownerId: OWNER, managerId: null, teamId: null, memberIds: [], status: 'active', priority: 'none', progress: 0 });
    await put('organizations/o1/projects/p1/milestones/m1', { name: 'Beta', dueDate: new Date('2027-01-01') });
    // Assigned to the guest, in a project the guest can see.
    await put('organizations/o1/projects/p1/tasks/t-a', { title: 'Guest task', orgId: 'o1', projectId: 'p1', assigneeIds: [GUEST], createdById: MGR, status: 'todo', priority: 'none', estimateMinutes: 60, actualMinutes: 0 });
    await put('organizations/o1/projects/p1/tasks/t-b', { title: 'Member task', orgId: 'o1', projectId: 'p1', assigneeIds: [MEM], createdById: MGR, status: 'todo', priority: 'none', estimateMinutes: 30, actualMinutes: 0 });
    // Assigned to the guest, but in a project the guest cannot see: the assignee still sees the task.
    await put('organizations/o1/projects/p2/tasks/t-c', { title: 'Ops assigned to guest', orgId: 'o1', projectId: 'p2', assigneeIds: [GUEST], createdById: OWNER, status: 'todo', priority: 'none', estimateMinutes: 0, actualMinutes: 0 });
    await put('organizations/o1/projects/p2/tasks/t-d', { title: 'Ops internal', orgId: 'o1', projectId: 'p2', assigneeIds: [], createdById: OWNER, status: 'todo', priority: 'none', estimateMinutes: 0, actualMinutes: 0 });
    await put('organizations/o1/projects/p1/tasks/t-a/comments/c1', { authorId: GUEST, body: 'hello', createdAt: new Date() });
    // Started 20 minutes ago on the server's clock, so a stop may report up to about 21 minutes.
    await put('organizations/o1/projects/p1/tasks/t-a/timeEntries/te1', { userId: GUEST, startedAt: new Date(Date.now() - 20 * 60_000), endedAt: null, minutes: 0 });
    await put('organizations/o1/invites/inv1', { email: NEW_EMAIL, role: 'member', status: 'pending', orgId: 'o1', orgName: 'Acme', invitedBy: OWNER, createdAt: new Date() });
    await put('org_invites/CODE1234', { orgId: 'o1', role: 'member', expiresAt: new Date('2099-01-01'), createdBy: OWNER });
    await put('org_invites/OLDCODE1', { orgId: 'o1', role: 'member', expiresAt: new Date('2020-01-01'), createdBy: OWNER });
    await put('org_invites/ADMINCD1', { orgId: 'o1', role: 'admin', expiresAt: new Date('2099-01-01'), createdBy: OWNER });
    await put('organizations/o2', { id: 'o2', name: 'Other', ownerId: 'u-other', timeTrackingEnabled: true });
    await put('org_invites/O2CODE01', { orgId: 'o2', role: 'member', expiresAt: new Date('2099-01-01'), createdBy: 'u-other' });
  });
};

d('Organizations: backend rules', () => {
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-orgs', firestore: { host, port: Number(port), rules: RULES } });
  });
  afterAll(async () => { await env.cleanup(); });
  beforeEach(seedAll);

  describe('creating an organization', () => {
    it('creates the organization and its owner member in one batch', async () => {
      const db = as(OWNER, OWNER_EMAIL);
      const b = writeBatch(db);
      b.set(doc(db, 'organizations/o9'), { id: 'o9', name: 'Newco', ownerId: OWNER, timeTrackingEnabled: true });
      b.set(doc(db, 'organizations/o9/members', OWNER), { userId: OWNER, orgId: 'o9', role: 'owner' });
      await assertSucceeds(b.commit());
    });

    it('refuses an owner member without the organization in the same batch', async () => {
      await assertFails(setDoc(doc(as(OWNER), 'organizations/o9/members', OWNER), { userId: OWNER, orgId: 'o9', role: 'owner' }));
    });

    it('refuses an organization owned by someone else', async () => {
      await assertFails(setDoc(doc(as(MEM), 'organizations/o9'), { id: 'o9', name: 'Stolen', ownerId: OWNER }));
    });

    it('requires a name of 1 to 80 characters', async () => {
      await assertFails(setDoc(doc(as(OWNER), 'organizations/o9'), { id: 'o9', name: '', ownerId: OWNER }));
      await assertFails(setDoc(doc(as(OWNER), 'organizations/o9'), { id: 'o9', name: 'x'.repeat(81), ownerId: OWNER }));
    });

    it('refuses a batch that makes the creator a non-owner member', async () => {
      const db = as(OWNER, OWNER_EMAIL);
      const b = writeBatch(db);
      b.set(doc(db, 'organizations/o9'), { id: 'o9', name: 'Newco', ownerId: OWNER });
      b.set(doc(db, 'organizations/o9/members', OWNER), { userId: OWNER, orgId: 'o9', role: 'admin' });
      await assertFails(b.commit());
    });
  });

  describe('joining with a code', () => {
    it('joins at the role the code grants', async () => {
      await assertSucceeds(setDoc(doc(as(OUT, 'out@example.test'), 'organizations/o1/members', OUT), { userId: OUT, orgId: 'o1', role: 'member', inviteCode: 'CODE1234' }));
    });

    it('refuses a role other than the one the code grants', async () => {
      await assertFails(setDoc(doc(as(OUT), 'organizations/o1/members', OUT), { userId: OUT, orgId: 'o1', role: 'admin', inviteCode: 'CODE1234' }));
    });

    it('refuses an expired code', async () => {
      await assertFails(setDoc(doc(as(OUT), 'organizations/o1/members', OUT), { userId: OUT, orgId: 'o1', role: 'member', inviteCode: 'OLDCODE1' }));
    });

    it('refuses a code from another organization', async () => {
      await assertFails(setDoc(doc(as(OUT), 'organizations/o1/members', OUT), { userId: OUT, orgId: 'o1', role: 'member', inviteCode: 'O2CODE01' }));
    });

    it('lets an admin code (made by the owner) grant admin', async () => {
      await assertSucceeds(setDoc(doc(as(OUT), 'organizations/o1/members', OUT), { userId: OUT, orgId: 'o1', role: 'admin', inviteCode: 'ADMINCD1' }));
    });

    it('refuses a join with no code and no invitation', async () => {
      await assertFails(setDoc(doc(as(OUT), 'organizations/o1/members', OUT), { userId: OUT, orgId: 'o1', role: 'member' }));
    });

    it('refuses adding somebody else as a member', async () => {
      await assertFails(setDoc(doc(as(OUT), 'organizations/o1/members', NEW), { userId: NEW, orgId: 'o1', role: 'member', inviteCode: 'CODE1234' }));
    });

    it('refuses an owner member, whatever the code', async () => {
      await assertFails(setDoc(doc(as(OUT), 'organizations/o1/members', OUT), { userId: OUT, orgId: 'o1', role: 'owner', inviteCode: 'CODE1234' }));
    });
  });

  describe('accepting an email invitation', () => {
    it('a verified invitee joins and marks the invitation accepted in one batch', async () => {
      const db = as(NEW, NEW_EMAIL, true);
      const b = writeBatch(db);
      b.set(doc(db, 'organizations/o1/members', NEW), { userId: NEW, orgId: 'o1', role: 'member', inviteId: 'inv1' });
      b.update(doc(db, 'organizations/o1/invites/inv1'), { status: 'accepted' });
      await assertSucceeds(b.commit());
    });

    it('an unverified address cannot join with the invitation', async () => {
      await assertFails(setDoc(doc(as(NEW, NEW_EMAIL, false), 'organizations/o1/members', NEW), { userId: NEW, orgId: 'o1', role: 'member', inviteId: 'inv1' }));
    });

    it('a different signed-in address cannot use the invitation', async () => {
      await assertFails(setDoc(doc(as(OUT, OUT_EMAIL), 'organizations/o1/members', OUT), { userId: OUT, orgId: 'o1', role: 'member', inviteId: 'inv1' }));
    });

    it('a declined invitation cannot be used to join', async () => {
      await raw((db) => updateDoc(doc(db, 'organizations/o1/invites/inv1'), { status: 'declined' }));
      await assertFails(setDoc(doc(as(NEW, NEW_EMAIL), 'organizations/o1/members', NEW), { userId: NEW, orgId: 'o1', role: 'member', inviteId: 'inv1' }));
    });

    it('the invitee cannot change the role on the invitation', async () => {
      await assertFails(updateDoc(doc(as(NEW, NEW_EMAIL), 'organizations/o1/invites/inv1'), { status: 'accepted', role: 'admin' }));
    });

    it('the invitee cannot set the invitation back to pending', async () => {
      await assertFails(updateDoc(doc(as(NEW, NEW_EMAIL), 'organizations/o1/invites/inv1'), { status: 'pending' }));
    });
  });

  describe('sending email invitations', () => {
    it('clients cannot create invitations, even as the owner or an admin: the server creates them with a link token', async () => {
      await assertFails(setDoc(doc(as(ADMIN), 'organizations/o1/invites/i2'), { email: 'x@example.test', role: 'member', status: 'pending', orgId: 'o1' }));
      await assertFails(setDoc(doc(as(OWNER), 'organizations/o1/invites/i3'), { email: 'y@example.test', role: 'admin', status: 'pending', orgId: 'o1' }));
    });

    it('an admin cannot invite an admin', async () => {
      await assertFails(setDoc(doc(as(ADMIN), 'organizations/o1/invites/i2'), { email: 'x@example.test', role: 'admin', status: 'pending', orgId: 'o1' }));
    });

    it('an invitation cannot be created already accepted', async () => {
      await assertFails(setDoc(doc(as(OWNER), 'organizations/o1/invites/i2'), { email: 'x@example.test', role: 'member', status: 'accepted', orgId: 'o1' }));
    });

    it('a manager cannot invite anyone', async () => {
      await assertFails(setDoc(doc(as(MGR), 'organizations/o1/invites/i2'), { email: 'x@example.test', role: 'member', status: 'pending', orgId: 'o1' }));
    });

    it('staff can read the invitations; a guest cannot', async () => {
      await assertSucceeds(getDocs(collection(as(MGR), 'organizations/o1/invites')));
      await assertFails(getDocs(collection(as(GUEST), 'organizations/o1/invites')));
    });
  });

  describe('invite codes (org_invites)', () => {
    it('anyone signed in can read one code they were given', async () => {
      await assertSucceeds(getDoc(doc(as(OUT), 'org_invites/CODE1234')));
    });

    it('an admin creates a member code; a non-owner admin cannot create an admin code', async () => {
      await assertSucceeds(setDoc(doc(as(ADMIN), 'org_invites/NEWMEM01'), { orgId: 'o1', role: 'member', expiresAt: new Date('2099-01-01') }));
      await assertFails(setDoc(doc(as(ADMIN), 'org_invites/NEWADM01'), { orgId: 'o1', role: 'admin', expiresAt: new Date('2099-01-01') }));
    });

    it('a member cannot create or delete codes', async () => {
      await assertFails(setDoc(doc(as(MEM), 'org_invites/NEWMEM02'), { orgId: 'o1', role: 'member', expiresAt: new Date('2099-01-01') }));
      await assertFails(deleteDoc(doc(as(MEM), 'org_invites/CODE1234')));
    });

    it('an admin can list the codes of their organization', async () => {
      await assertSucceeds(getDocs(query(collection(as(ADMIN), 'org_invites'), where('orgId', '==', 'o1'))));
    });

    it('a member cannot list every code', async () => {
      await assertFails(getDocs(collection(as(MEM), 'org_invites')));
    });
  });

  describe('changing roles', () => {
    it('the owner promotes a member to manager and to admin', async () => {
      await assertSucceeds(updateDoc(doc(as(OWNER), `organizations/o1/members/${MEM}`), { role: 'manager' }));
      await assertSucceeds(updateDoc(doc(as(OWNER), `organizations/o1/members/${MEM}`), { role: 'admin' }));
    });

    it('an admin promotes a member to manager but not to admin', async () => {
      await assertSucceeds(updateDoc(doc(as(ADMIN), `organizations/o1/members/${MEM}`), { role: 'manager' }));
      await assertFails(updateDoc(doc(as(ADMIN), `organizations/o1/members/${MEM}`), { role: 'admin' }));
    });

    it('an admin cannot change the owner', async () => {
      await assertFails(updateDoc(doc(as(ADMIN), `organizations/o1/members/${OWNER}`), { role: 'member' }));
    });

    it('the owner cannot demote themselves', async () => {
      await assertFails(updateDoc(doc(as(OWNER), `organizations/o1/members/${OWNER}`), { role: 'admin' }));
    });

    it('a manager or member cannot change anyone role, their own included', async () => {
      await assertFails(updateDoc(doc(as(MGR), `organizations/o1/members/${GUEST}`), { role: 'member' }));
      await assertFails(updateDoc(doc(as(MEM), `organizations/o1/members/${MEM}`), { role: 'admin' }));
    });

    it('anyone sets their own display name, within 80 characters', async () => {
      await assertSucceeds(updateDoc(doc(as(MEM), `organizations/o1/members/${MEM}`), { displayName: 'Mei Lin' }));
      await assertFails(updateDoc(doc(as(MEM), `organizations/o1/members/${MEM}`), { displayName: 'x'.repeat(81) }));
    });
  });

  describe('the HR role', () => {
    const HR = 'u-hr';
    beforeEach(async () => {
      await raw(async (db) => setDoc(doc(db, `organizations/o1/members/${HR}`), { userId: HR, orgId: 'o1', role: 'hr', displayName: 'Hana', joinedAt: new Date('2026-11-02') }));
    });

    it('is staff: sees every project, the organization and its people', async () => {
      await assertSucceeds(getDoc(doc(as(HR), 'organizations/o1/projects/p2')));
      await assertSucceeds(getDoc(doc(as(HR), 'organizations/o1')));
      await assertSucceeds(getDocs(collection(as(HR), `organizations/o1/members`)));
    });

    it('the owner and an admin hand out the HR role', async () => {
      await assertSucceeds(updateDoc(doc(as(OWNER), `organizations/o1/members/${MEM}`), { role: 'hr' }));
      await assertSucceeds(updateDoc(doc(as(ADMIN), `organizations/o1/members/${GUEST}`), { role: 'hr' }));
    });

    it('HR cannot change roles, remove people, or change the organization', async () => {
      await assertFails(updateDoc(doc(as(HR), `organizations/o1/members/${MEM}`), { role: 'guest' }));
      await assertFails(deleteDoc(doc(as(HR), `organizations/o1/members/${GUEST}`)));
      await assertFails(updateDoc(doc(as(HR), 'organizations/o1'), { name: 'Renamed' }));
    });

    it('HR does not manage leave types, which stay with owners and admins', async () => {
      await assertFails(setDoc(doc(as(HR), 'organizations/o1/leaveTypes/lt-hr'), { name: 'Sick', active: true }));
    });
  });

  describe('removing members', () => {
    it('a member leaves on their own', async () => {
      await assertSucceeds(deleteDoc(doc(as(MEM), `organizations/o1/members/${MEM}`)));
    });

    it('the owner cannot leave the organization', async () => {
      await assertFails(deleteDoc(doc(as(OWNER), `organizations/o1/members/${OWNER}`)));
    });

    it('the owner removes a member; an admin removes a manager', async () => {
      await assertSucceeds(deleteDoc(doc(as(OWNER), `organizations/o1/members/${MEM}`)));
      await assertSucceeds(deleteDoc(doc(as(ADMIN), `organizations/o1/members/${MGR}`)));
    });

    it('an admin cannot remove the owner; a manager cannot remove a member', async () => {
      await assertFails(deleteDoc(doc(as(ADMIN), `organizations/o1/members/${OWNER}`)));
      await assertFails(deleteDoc(doc(as(MGR), `organizations/o1/members/${MEM}`)));
    });

    it('a removed member loses access to the organization data at once', async () => {
      await raw((db) => deleteDoc(doc(db, `organizations/o1/members/${MEM}`)));
      await assertFails(getDoc(doc(as(MEM), 'organizations/o1/projects/p1')));
      await assertFails(getDoc(doc(as(MEM), 'organizations/o1/projects/p1/tasks/t-b')));
      await assertFails(getDocs(collection(as(MEM), 'organizations/o1/projects/p1/tasks')));
    });
  });

  describe('organization settings', () => {
    it('members read the organization; outsiders and signed-out visitors do not', async () => {
      await assertSucceeds(getDoc(doc(as(MEM), 'organizations/o1')));
      await assertFails(getDoc(doc(as(OUT), 'organizations/o1')));
      await assertFails(getDoc(doc(env.unauthenticatedContext().firestore() as never, 'organizations/o1')));
    });

    it('an owner or admin renames; a member cannot', async () => {
      await assertSucceeds(updateDoc(doc(as(OWNER), 'organizations/o1'), { name: 'Acme Ltd' }));
      await assertSucceeds(updateDoc(doc(as(ADMIN), 'organizations/o1'), { name: 'Acme Ltd' }));
      await assertFails(updateDoc(doc(as(MEM), 'organizations/o1'), { name: 'Acme Ltd' }));
    });

    it('the owner cannot be changed', async () => {
      await assertFails(updateDoc(doc(as(OWNER), 'organizations/o1'), { ownerId: ADMIN }));
    });

    it('a logo is a small data URL (up to 120 KB)', async () => {
      await assertSucceeds(updateDoc(doc(as(OWNER), 'organizations/o1'), { logoDataUrl: `data:image/png;base64,${'A'.repeat(1000)}` }));
      await assertFails(updateDoc(doc(as(OWNER), 'organizations/o1'), { logoDataUrl: `data:image/png;base64,${'A'.repeat(130000)}` }));
    });

    it('only the owner deletes the organization', async () => {
      await assertFails(deleteDoc(doc(as(ADMIN), 'organizations/o1')));
      await assertSucceeds(deleteDoc(doc(as(OWNER), 'organizations/o1')));
    });
  });

  describe('departments and teams', () => {
    it('staff read departments; outsiders do not; only admins write them', async () => {
      await assertSucceeds(getDoc(doc(as(MEM), 'organizations/o1/departments/d1')));
      await assertFails(getDoc(doc(as(OUT), 'organizations/o1/departments/d1')));
      await assertFails(setDoc(doc(as(MGR), 'organizations/o1/departments/d2'), { name: 'Sales' }));
      await assertSucceeds(setDoc(doc(as(ADMIN), 'organizations/o1/departments/d2'), { name: 'Sales' }));
    });

    it('a manager creates a team; a member cannot; a team needs a name', async () => {
      await assertSucceeds(setDoc(doc(as(MGR), 'organizations/o1/teams/t2'), { name: 'QA', managerIds: [MGR], memberIds: [] }));
      await assertFails(setDoc(doc(as(MEM), 'organizations/o1/teams/t3'), { name: 'Nope', managerIds: [MEM], memberIds: [] }));
      await assertFails(setDoc(doc(as(MGR), 'organizations/o1/teams/t4'), { name: '', managerIds: [MGR], memberIds: [] }));
    });

    it('a team manager changes the team members; a plain team member cannot', async () => {
      await assertSucceeds(updateDoc(doc(as(MGR), 'organizations/o1/teams/t1'), { memberIds: [MEM, GUEST] }));
      await assertFails(updateDoc(doc(as(MEM), 'organizations/o1/teams/t1'), { name: 'Renamed' }));
    });

    it('only admins delete teams', async () => {
      await assertFails(deleteDoc(doc(as(MGR), 'organizations/o1/teams/t1')));
      await assertSucceeds(deleteDoc(doc(as(ADMIN), 'organizations/o1/teams/t1')));
    });
  });

  describe('projects', () => {
    it('the team members and project members see a guest project; others do not', async () => {
      await assertSucceeds(getDoc(doc(as(GUEST), 'organizations/o1/projects/p1')));
      await assertFails(getDoc(doc(as(GUEST), 'organizations/o1/projects/p2')));
      await assertFails(getDoc(doc(as(OUT), 'organizations/o1/projects/p1')));
    });

    it('a guest lists only the projects they are given', async () => {
      await assertSucceeds(getDocs(query(collection(as(GUEST), 'organizations/o1/projects'), where('memberIds', 'array-contains', GUEST))));
      await assertFails(getDocs(collection(as(GUEST), 'organizations/o1/projects')));
    });

    it('staff list every project', async () => {
      await assertSucceeds(getDocs(collection(as(MEM), 'organizations/o1/projects')));
    });

    it('a member cannot create a project; a manager can create one they own', async () => {
      const newProject = (ownerId: string, status = 'active') => ({ name: 'New', orgId: 'o1', ownerId, managerId: null, teamId: null, memberIds: [], status, priority: 'low', progress: 0 });
      await assertFails(setDoc(doc(as(MEM), 'organizations/o1/projects/p9'), newProject(MEM)));
      await assertSucceeds(setDoc(doc(as(MGR), 'organizations/o1/projects/p9'), newProject(MGR)));
      await assertFails(setDoc(doc(as(MGR), 'organizations/o1/projects/p8'), newProject(OWNER)));
      await assertFails(setDoc(doc(as(MGR), 'organizations/o1/projects/p7'), newProject(MGR, 'done')));
    });

    it('the project manager edits it; a member cannot, and the owner field never changes', async () => {
      await assertSucceeds(updateDoc(doc(as(MGR), 'organizations/o1/projects/p1'), { name: 'Launch v2' }));
      await assertFails(updateDoc(doc(as(MEM), 'organizations/o1/projects/p1'), { name: 'Hijack' }));
      await assertFails(updateDoc(doc(as(MGR), 'organizations/o1/projects/p1'), { ownerId: MEM }));
    });

    it('only admins or the project owner delete a project', async () => {
      await assertFails(deleteDoc(doc(as(MEM), 'organizations/o1/projects/p2')));
      await assertSucceeds(deleteDoc(doc(as(ADMIN), 'organizations/o1/projects/p2')));
    });

    it('milestones: managers write them, anyone who sees the project reads them', async () => {
      await assertSucceeds(getDoc(doc(as(GUEST), 'organizations/o1/projects/p1/milestones/m1')));
      await assertFails(getDoc(doc(as(GUEST), 'organizations/o1/projects/p2/milestones/m1')));
      await assertSucceeds(setDoc(doc(as(MGR), 'organizations/o1/projects/p1/milestones/m2'), { name: 'GA', dueDate: new Date('2027-02-01') }));
      await assertFails(setDoc(doc(as(MEM), 'organizations/o1/projects/p1/milestones/m2'), { name: 'GA', dueDate: new Date('2027-02-01') }));
    });

    it('sections: staff who see the project set them up; a guest cannot', async () => {
      await assertSucceeds(setDoc(doc(as(MEM), 'organizations/o1/projects/p1/sections/s1'), { name: 'Backlog', order: 1 }));
      await assertFails(setDoc(doc(as(GUEST), 'organizations/o1/projects/p1/sections/s2'), { name: 'Mine', order: 2 }));
    });
  });

  describe('tasks', () => {
    it('a member creates a task in a project they see, as themselves', async () => {
      await assertSucceeds(addDoc(collection(as(MEM), 'organizations/o1/projects/p1/tasks'), { title: 'Write notes', orgId: 'o1', projectId: 'p1', assigneeIds: [], createdById: MEM, status: 'todo', priority: 'none', estimateMinutes: 15, actualMinutes: 0 }));
    });

    it('a task cannot be created in someone else name, by a guest, or without a title', async () => {
      const task = (createdById: string, title = 'Ok') => ({ title, orgId: 'o1', projectId: 'p1', assigneeIds: [], createdById, status: 'todo', priority: 'none', estimateMinutes: 0, actualMinutes: 0 });
      await assertFails(addDoc(collection(as(MEM), 'organizations/o1/projects/p1/tasks'), task(MGR)));
      await assertFails(addDoc(collection(as(GUEST), 'organizations/o1/projects/p1/tasks'), task(GUEST)));
      await assertFails(addDoc(collection(as(MEM), 'organizations/o1/projects/p1/tasks'), task(MEM, '')));
    });

    it('an assignee (even a guest) updates the status, progress and time of their task', async () => {
      await assertSucceeds(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a'), { status: 'done', actualMinutes: 45, completedAt: new Date(), completedById: GUEST }));
    });

    it('an assignee (even a guest) can set the estimate of their task', async () => {
      await assertSucceeds(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a'), { estimateMinutes: 90 }));
    });

    it('an assignee cannot change the title or reassign the task', async () => {
      await assertFails(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a'), { title: 'Changed' }));
      await assertFails(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a'), { assigneeIds: [GUEST, MEM] }));
    });

    it('a guest sees a task assigned to them, even in a project they cannot see; not other tasks', async () => {
      await assertSucceeds(getDoc(doc(as(GUEST), 'organizations/o1/projects/p2/tasks/t-c')));
      await assertFails(getDoc(doc(as(GUEST), 'organizations/o1/projects/p2/tasks/t-d')));
    });

    it('a guest cannot delete a task', async () => {
      await assertFails(deleteDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a')));
    });

    it('the creator (a staff member) or a manager deletes a task', async () => {
      await assertFails(deleteDoc(doc(as(MEM), 'organizations/o1/projects/p1/tasks/t-b')));
      await assertSucceeds(deleteDoc(doc(as(MGR), 'organizations/o1/projects/p1/tasks/t-b')));
    });

    it('a guest lists only the tasks assigned to them in a project', async () => {
      await assertSucceeds(getDocs(query(collection(as(GUEST), 'organizations/o1/projects/p1/tasks'), where('assigneeIds', 'array-contains', GUEST))));
      await assertFails(getDocs(collection(as(GUEST), 'organizations/o1/projects/p1/tasks')));
    });

    it('staff list every task of a project they see', async () => {
      await assertSucceeds(getDocs(collection(as(MEM), 'organizations/o1/projects/p1/tasks')));
    });
  });

  describe('subtasks, comments and attachments', () => {
    it('a guest comments on their own task, as themselves only', async () => {
      await assertSucceeds(addDoc(collection(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/comments'), { authorId: GUEST, body: 'On it', createdAt: new Date() }));
      await assertFails(addDoc(collection(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/comments'), { authorId: MEM, body: 'Not me', createdAt: new Date() }));
      await assertFails(addDoc(collection(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/comments'), { authorId: GUEST, body: '', createdAt: new Date() }));
    });

    it('an outsider cannot comment on or read a task', async () => {
      await assertFails(addDoc(collection(as(OUT), 'organizations/o1/projects/p1/tasks/t-a/comments'), { authorId: OUT, body: 'Hi', createdAt: new Date() }));
      await assertFails(getDocs(collection(as(OUT), 'organizations/o1/projects/p1/tasks/t-a/comments')));
    });

    it('an author edits their comment body only; the author never changes', async () => {
      await assertSucceeds(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/comments/c1'), { body: 'hello (edited)', editedAt: new Date() }));
      await assertFails(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/comments/c1'), { authorId: MEM }));
    });

    it('a member cannot delete someone else comment; a manager can', async () => {
      await assertFails(deleteDoc(doc(as(MEM), 'organizations/o1/projects/p1/tasks/t-a/comments/c1')));
      await assertSucceeds(deleteDoc(doc(as(MGR), 'organizations/o1/projects/p1/tasks/t-a/comments/c1')));
    });

    it('a subtask is added by whoever can edit the task', async () => {
      await assertSucceeds(addDoc(collection(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/subtasks'), { title: 'Step 1', done: false, createdById: GUEST }));
      await assertFails(addDoc(collection(as(OUT), 'organizations/o1/projects/p1/tasks/t-a/subtasks'), { title: 'Nope', done: false, createdById: OUT }));
    });

    it('attachments are https links, added by someone who can edit the task', async () => {
      const link = (url: string, createdById: string) => ({ name: 'Spec', url, createdById });
      await assertSucceeds(addDoc(collection(as(MEM), 'organizations/o1/projects/p1/tasks/t-b/attachments'), link('https://example.test/spec', MEM)));
      await assertFails(addDoc(collection(as(MEM), 'organizations/o1/projects/p1/tasks/t-b/attachments'), link('http://example.test/spec', MEM)));
      await assertFails(addDoc(collection(as(MEM), 'organizations/o1/projects/p1/tasks/t-b/attachments'), link('https://example.test/spec', MGR)));
    });
  });

  describe('time policy, overtime and budgets', () => {
    const policy = (over: object) => ({
      standardDayMinutes: 480, overtimeAllowed: false, overtimeMaxMinutesPerDay: 120,
      overtimeRoles: ['admin', 'manager', 'member'], managerBudgetIncreaseMinutes: 60, ...over,
    });
    const setPolicy = (p: object) => raw((db) => updateDoc(doc(db, 'organizations/o1'), { timePolicy: p }));
    const newEntry = (userId: string, extra: object = {}) => ({
      userId, orgId: 'o1', date: '2026-12-04', overtime: false, startedAt: new Date(), endedAt: null, minutes: 0, ...extra,
    });
    const teCol = (uid: string) => collection(as(uid), 'organizations/o1/projects/p1/tasks/t-b/timeEntries');

    it('an entry must say which organization and which day it counts toward', async () => {
      await assertFails(addDoc(teCol(MEM), { userId: MEM, startedAt: new Date(), endedAt: null, minutes: 0, overtime: false }));
      await assertFails(addDoc(teCol(MEM), newEntry(MEM, { date: '4 Dec 2026' })));
      await assertFails(addDoc(teCol(MEM), newEntry(MEM, { orgId: 'other-org' })));
    });

    it('an entry is at most a day and never negative', async () => {
      await assertFails(addDoc(teCol(MEM), newEntry(MEM, { minutes: 1441 })));
      await assertFails(addDoc(teCol(MEM), newEntry(MEM, { minutes: -5 })));
      await assertSucceeds(addDoc(teCol(MEM), newEntry(MEM, { minutes: 1440 })));
    });

    it('overtime is refused while the organization has not allowed it', async () => {
      await assertFails(addDoc(teCol(MEM), newEntry(MEM, { overtime: true })));
    });

    it('overtime is recorded for a role the policy lists, and refused for a role it does not', async () => {
      await setPolicy(policy({ overtimeAllowed: true, overtimeRoles: ['member'] }));
      await assertSucceeds(addDoc(teCol(MEM), newEntry(MEM, { overtime: true })));
      await assertFails(addDoc(teCol(ADMIN), newEntry(ADMIN, { overtime: true })));
    });

    it('only owners and admins save the time policy, and it must hold sensible values', async () => {
      await assertFails(updateDoc(doc(as(MEM), 'organizations/o1'), { timePolicy: policy({}) }));
      await assertFails(updateDoc(doc(as(OWNER), 'organizations/o1'), { timePolicy: policy({ standardDayMinutes: 5 }) }));
      await assertFails(updateDoc(doc(as(OWNER), 'organizations/o1'), { timePolicy: policy({ overtimeMaxMinutesPerDay: 9999 }) }));
      await assertSucceeds(updateDoc(doc(as(ADMIN), 'organizations/o1'), { timePolicy: policy({}) }));
    });

    it('a manager raises a project budget only by the policy cap, in one change', async () => {
      await raw((db) => updateDoc(doc(db, 'organizations/o1/projects/p1'), { budgetMinutes: 600 }));
      await setPolicy(policy({ managerBudgetIncreaseMinutes: 60 }));
      await assertSucceeds(updateDoc(doc(as(MGR), 'organizations/o1/projects/p1'), { budgetMinutes: 660 }));
      await assertFails(updateDoc(doc(as(MGR), 'organizations/o1/projects/p1'), { budgetMinutes: 800 }));
      await assertFails(updateDoc(doc(as(MGR), 'organizations/o1/projects/p1'), { budgetMinutes: 600 }));
    });

    it('owners and admins set any budget; members never change it', async () => {
      await assertSucceeds(updateDoc(doc(as(OWNER), 'organizations/o1/projects/p1'), { budgetMinutes: 5000 }));
      await assertSucceeds(updateDoc(doc(as(ADMIN), 'organizations/o1/projects/p1'), { budgetMinutes: 100 }));
      await assertFails(updateDoc(doc(as(MEM), 'organizations/o1/projects/p1'), { budgetMinutes: 100 }));
    });

    it('a person reads their own entries across the organization with one query, and nobody else\'s', async () => {
      await raw((db) => setDoc(doc(db, 'organizations/o1/projects/p1/tasks/t-b/timeEntries/mine'), newEntry(MEM, { minutes: 30 })));
      const mine = query(collectionGroup(as(MEM), 'timeEntries'), where('userId', '==', MEM), where('orgId', '==', 'o1'), where('date', '==', '2026-12-04'));
      await assertSucceeds(getDocs(mine));
      const theirs = query(collectionGroup(as(MEM), 'timeEntries'), where('userId', '==', GUEST));
      await assertFails(getDocs(theirs));
    });
  });

  describe('time tracking', () => {
    const entry = (userId: string) => ({ userId, orgId: 'o1', date: '2026-12-04', overtime: false, startedAt: new Date(), endedAt: null, minutes: 0 });

    it('a member records their own time on a task they see', async () => {
      await assertSucceeds(addDoc(collection(as(MEM), 'organizations/o1/projects/p1/tasks/t-b/timeEntries'), entry(MEM)));
    });

    it('nobody records time for someone else', async () => {
      await assertFails(addDoc(collection(as(MEM), 'organizations/o1/projects/p1/tasks/t-b/timeEntries'), entry(GUEST)));
    });

    it('no time is recorded while time tracking is off', async () => {
      await raw((db) => updateDoc(doc(db, 'organizations/o1'), { timeTrackingEnabled: false }));
      await assertFails(addDoc(collection(as(MEM), 'organizations/o1/projects/p1/tasks/t-b/timeEntries'), entry(MEM)));
    });

    it('a guest stops their own running timer, with the server time as the end', async () => {
      await assertSucceeds(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1'), { endedAt: serverTimestamp(), minutes: 15 }));
    });

    it('a stop cannot claim more minutes than the server measured since the timer started', async () => {
      await assertFails(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1'), { endedAt: serverTimestamp(), minutes: 600 }));
    });

    it('a stop cannot use the device clock as the end time', async () => {
      await assertFails(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1'), { endedAt: new Date(), minutes: 15 }));
    });

    it('a finished entry keeps its minutes: only its note changes', async () => {
      await raw((db) => updateDoc(doc(db, 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1'), { endedAt: new Date(), minutes: 15 }));
      await assertFails(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1'), { minutes: 1440 }));
      await assertSucceeds(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1'), { note: 'Reviewed' }));
    });

    it('a running timer cannot be re-pointed at other fields', async () => {
      await assertFails(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1'), { minutes: 5, startedAt: new Date() }));
    });

    it('a running timer stops even after time tracking is turned off', async () => {
      await raw((db) => updateDoc(doc(db, 'organizations/o1'), { timeTrackingEnabled: false }));
      await assertSucceeds(updateDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1'), { endedAt: serverTimestamp(), minutes: 15 }));
    });

    it('each person reads their own entries; a manager reads everyone', async () => {
      await assertFails(getDoc(doc(as(MEM), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1')));
      await assertSucceeds(getDoc(doc(as(GUEST), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1')));
      await assertSucceeds(getDoc(doc(as(MGR), 'organizations/o1/projects/p1/tasks/t-a/timeEntries/te1')));
    });
  });

  describe('activity feed', () => {
    it('members write their own activity entries only; entries are never edited or deleted', async () => {
      await assertSucceeds(addDoc(collection(as(MEM), 'organizations/o1/activity'), { actorId: MEM, orgId: 'o1', type: 'task.completed', createdAt: new Date() }));
      await assertFails(addDoc(collection(as(MEM), 'organizations/o1/activity'), { actorId: MGR, orgId: 'o1', type: 'task.completed', createdAt: new Date() }));
      await raw((db) => setDoc(doc(db, 'organizations/o1/activity/a1'), { actorId: MEM, orgId: 'o1', type: 'x', createdAt: new Date() }));
      await assertFails(updateDoc(doc(as(MEM), 'organizations/o1/activity/a1'), { type: 'y' }));
      await assertFails(deleteDoc(doc(as(MEM), 'organizations/o1/activity/a1')));
    });

    it('staff read the activity feed; a guest does not', async () => {
      await assertSucceeds(getDocs(collection(as(MEM), 'organizations/o1/activity')));
      await assertFails(getDocs(collection(as(GUEST), 'organizations/o1/activity')));
    });

    it('an outsider cannot write to it', async () => {
      await assertFails(addDoc(collection(as(OUT), 'organizations/o1/activity'), { actorId: OUT, orgId: 'o1', type: 'x', createdAt: new Date() }));
    });
  });

  describe('collection-group reads', () => {
    it('a guest finds the tasks assigned to them across projects', async () => {
      await assertSucceeds(getDocs(query(collectionGroup(as(GUEST), 'tasks'), where('assigneeIds', 'array-contains', GUEST))));
    });

    it('an unfiltered task query is refused', async () => {
      await assertFails(getDocs(collectionGroup(as(GUEST), 'tasks')));
    });

    it('a creator finds the tasks they made in one organization', async () => {
      await assertSucceeds(getDocs(query(collectionGroup(as(OWNER), 'tasks'), where('createdById', '==', OWNER), where('orgId', '==', 'o1'))));
    });

    it('an invitee finds their own invitations by a verified address; not someone else', async () => {
      await assertSucceeds(getDocs(query(collectionGroup(as(NEW, NEW_EMAIL, true), 'invites'), where('email', '==', NEW_EMAIL))));
      await assertFails(getDocs(query(collectionGroup(as(NEW, NEW_EMAIL, false), 'invites'), where('email', '==', NEW_EMAIL))));
      await assertFails(getDocs(query(collectionGroup(as(OUT, OUT_EMAIL, true), 'invites'), where('email', '==', NEW_EMAIL))));
    });

    it('known gap: a removed member still sees tasks assigned to them until the assignment is removed', async () => {
      // The rules cannot enforce referential cleanup, so an assignee who left keeps this collection-group read.
      // The app clears assignments when a member is removed; this test documents the gap rather than hiding it.
      await raw((db) => deleteDoc(doc(db, `organizations/o1/members/${MEM}`)));
      await assertSucceeds(getDocs(query(collectionGroup(as(MEM), 'tasks'), where('assigneeIds', 'array-contains', MEM))));
    });
  });
});
