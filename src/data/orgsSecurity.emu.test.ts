/**
 * Tenant security against the Firestore and Storage EMULATORS, with the production rules files
 * (../taskmate/firestore.rules and storage.rules). Each test signs in as one role of organization o1 (owner, admin,
 * HR, manager, member, guest), as a former member of o1 who still has leftover records, or as an outsider of o2.
 * Covers: former members, guests named on projects, time on tasks (assignment, 1,440-minute caps, server-timed
 * stops), project-room seats, message attachments, attendance and leave, and chat and task files in Storage.
 *
 * Needs both emulators: Firestore on FIRESTORE_EMULATOR_HOST (127.0.0.1:8085), Storage on
 * FIREBASE_STORAGE_EMULATOR_HOST (127.0.0.1:9199). Run: npm run test:emu
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';

const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST;
const ST_HOST = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
const d = FS_HOST && ST_HOST ? describe : describe.skip;
const [fsHost, fsPort] = (FS_HOST ?? '127.0.0.1:8085').split(':');
const [stHost, stPort] = (ST_HOST ?? '127.0.0.1:9199').split(':');
const FS_RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
const ST_RULES = readFileSync('../taskmate/storage.rules', 'utf8');

const OWNER = 'u-owner';
const ADMIN = 'u-admin';
const HR = 'u-hr';
const MGR = 'u-mgr';
const MEM = 'u-mem';
const GUEST = 'u-guest';
const FORMER = 'u-former';
const OUT = 'u-out';
const O2_OWNER = 'u-o2-owner';

const DAY = '2026-12-04';
const PDF = 'application/pdf';
const SMALL = new Uint8Array([37, 80, 68, 70]);
const T1_FILE = 'organizations/o1/projects/p1/tasks/t1/files/f1-spec.pdf';
const CHAT_FILE = 'organizations/o1/rooms/rorg/m-own/f1-spec.pdf';

let env: RulesTestEnvironment;

const fs = (uid: string) => env.authenticatedContext(uid).firestore() as never;
const st = (uid: string) => env.authenticatedContext(uid).storage();
const raw = (fn: (c: { firestore: () => never; storage: () => never }) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (c) => fn(c as never));

const entry = (userId: string) => ({ userId, orgId: 'o1', date: DAY, overtime: false, startedAt: serverTimestamp(), endedAt: null, minutes: 0 });

async function seed() {
  await env.clearFirestore();
  await env.clearStorage();
  await raw(async (c) => {
    const db = c.firestore();
    const put = (path: string, data: object) => setDoc(doc(db as never, path), data);
    await put('organizations/o1', { id: 'o1', name: 'Acme', ownerId: OWNER, timeTrackingEnabled: true, timePolicy: { overtimeAllowed: false, overtimeRoles: [] } });
    await put('organizations/o2', { id: 'o2', name: 'Other', ownerId: O2_OWNER, timeTrackingEnabled: true });
    // Current members of o1, and FORMER, who was removed (no member document) but keeps records behind.
    const people: Array<[string, string]> = [[OWNER, 'owner'], [ADMIN, 'admin'], [HR, 'hr'], [MGR, 'manager'], [MEM, 'member'], [GUEST, 'guest']];
    for (const [uid, role] of people) await put(`organizations/o1/members/${uid}`, { userId: uid, orgId: 'o1', role, displayName: uid, joinedAt: new Date() });
    await put(`organizations/o2/members/${O2_OWNER}`, { userId: O2_OWNER, orgId: 'o2', role: 'owner', displayName: 'O2', joinedAt: new Date() });
    await put('organizations/o1/teams/t1', { name: 'Design', managerIds: [MGR], memberIds: [MEM] });
    // p1: a guest is named as its owner; the team and the guest give visibility. p2: the removed member owns it.
    // p3: staff only, not visible to the guest. p4: a member is its designated manager.
    await put('organizations/o1/projects/p1', { name: 'Launch', orgId: 'o1', ownerId: GUEST, managerId: null, teamId: 't1', memberIds: [GUEST], status: 'active', priority: 'none' });
    await put('organizations/o1/projects/p2', { name: 'Old', orgId: 'o1', ownerId: FORMER, managerId: null, teamId: null, memberIds: [], status: 'active', priority: 'none' });
    await put('organizations/o1/projects/p3', { name: 'Internal', orgId: 'o1', ownerId: OWNER, managerId: null, teamId: null, memberIds: [], status: 'active', priority: 'none' });
    await put('organizations/o1/projects/p4', { name: 'Ops', orgId: 'o1', ownerId: OWNER, managerId: MEM, teamId: null, memberIds: [], status: 'active', priority: 'none' });
    // Tasks: t1 is assigned to the member, t2 to nobody, t3 to the guest.
    await put('organizations/o1/projects/p1/tasks/t1', { title: 'Spec', orgId: 'o1', projectId: 'p1', assigneeIds: [MEM], createdById: MGR, status: 'todo', actualMinutes: 0 });
    await put('organizations/o1/projects/p1/tasks/t2', { title: 'Open', orgId: 'o1', projectId: 'p1', assigneeIds: [], createdById: MGR, status: 'todo', actualMinutes: 0 });
    await put('organizations/o1/projects/p1/tasks/t3', { title: 'Guest', orgId: 'o1', projectId: 'p1', assigneeIds: [GUEST], createdById: MGR, status: 'todo', actualMinutes: 0 });
    await put('organizations/o1/projects/p1/tasks/t1/comments/c-former', { authorId: FORMER, body: 'old note', createdAt: new Date() });
    // Chat: the organization room (FORMER still holds a seat), and a project room for p1 and one for p3 (no guest access).
    await put('organizations/o1/rooms/rorg', { orgId: 'o1', kind: 'org', name: 'All', ownerId: MGR, createdAt: new Date(), lastMessageAt: null });
    await put('organizations/o1/rooms/rorg/people/' + MEM, { uid: MEM, orgId: 'o1', role: 'member', displayName: 'M', addedBy: MGR, addedAt: new Date() });
    await put('organizations/o1/rooms/rorg/people/' + FORMER, { uid: FORMER, orgId: 'o1', role: 'member', displayName: 'F', addedBy: MGR, addedAt: new Date() });
    await put('organizations/o1/rooms/rp1', { orgId: 'o1', kind: 'project', name: 'Launch chat', ownerId: MGR, projectId: 'p1', createdAt: new Date(), lastMessageAt: null });
    await put('organizations/o1/rooms/rp1/people/' + MGR, { uid: MGR, orgId: 'o1', role: 'manager', displayName: 'M', addedBy: MGR, addedAt: new Date() });
    await put('organizations/o1/rooms/rp3', { orgId: 'o1', kind: 'project', name: 'Internal chat', ownerId: OWNER, projectId: 'p3', createdAt: new Date(), lastMessageAt: null });
    await put('organizations/o1/rooms/rp3/people/' + OWNER, { uid: OWNER, orgId: 'o1', role: 'owner', displayName: 'O', addedBy: OWNER, addedAt: new Date() });
    await put('organizations/o1/rooms/rorg/messages/m-own', { authorId: MEM, body: 'Hi', attachments: [{ name: 'spec.pdf', path: CHAT_FILE, contentType: PDF, size: 4 }], reactions: {}, deleted: false, createdAt: new Date() });
    // People: employee records. MEM reports to FORMER, who is no longer a member.
    await put('organizations/o1/employees/' + MEM, { uid: MEM, code: 'EMP-0001', reportingManagerId: FORMER, status: 'active' });
    await put('organizations/o1/employees/' + FORMER, { uid: FORMER, code: 'EMP-0002', reportingManagerId: null, status: 'active' });
    await put('organizations/o1/leaveRequests/r1', { uid: MEM, status: 'pending', days: 1, typeId: 'annual', startDate: DAY, endDate: DAY, decidedBy: null, decisionNote: '', year: 2026 });
    await put('organizations/o1/allocations/p1_' + MEM + '_2026-12-07', { projectId: 'p1', uid: MEM, weekStart: '2026-12-07', minutes: 600, updatedBy: MGR, updatedAt: new Date() });
    await put('organizations/o1/domains/acme.com', { domain: 'acme.com', status: 'verified', autoJoin: true, verifiedAt: new Date() });
    await put('organizations/o1/auditLogs/a1', { type: 'domain.verified', actorUid: OWNER, domain: 'acme.com', at: new Date() });
  });
  await raw(async (c) => {
    const st2 = c.storage() as never;
    await uploadBytes(ref(st2, T1_FILE), SMALL, { contentType: PDF, customMetadata: { uploadedBy: MEM } });
    await uploadBytes(ref(st2, CHAT_FILE), SMALL, { contentType: PDF, customMetadata: { uploadedBy: MEM } });
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-taskmate-web',
    firestore: { host: fsHost, port: Number(fsPort), rules: FS_RULES },
    storage: { host: stHost, port: Number(stPort), rules: ST_RULES },
  });
});
afterAll(async () => { await env?.cleanup(); });
beforeEach(seed);

d('Tenant security: former members', () => {
  it('a former member cannot read the chat room or its messages, though a seat was left behind', async () => {
    await assertFails(getDoc(doc(fs(FORMER), 'organizations/o1/rooms/rorg')));
    await assertFails(getDoc(doc(fs(FORMER), 'organizations/o1/rooms/rorg/messages/m-own')));
  });

  it('a former member cannot post to the chat room', async () => {
    await assertFails(setDoc(doc(fs(FORMER), 'organizations/o1/rooms/rorg/messages/m-new'), { authorId: FORMER, body: 'Hi', attachments: [], reactions: {}, deleted: false, createdAt: serverTimestamp() }));
  });

  it('a former member cannot read a project, or edit or delete one they owned', async () => {
    await assertFails(getDoc(doc(fs(FORMER), 'organizations/o1/projects/p2')));
    await assertFails(updateDoc(doc(fs(FORMER), 'organizations/o1/projects/p2'), { name: 'Taken' }));
    await assertFails(deleteDoc(doc(fs(FORMER), 'organizations/o1/projects/p2')));
  });

  it('a former member cannot edit their old comment or read their time entries in o1', async () => {
    await assertFails(updateDoc(doc(fs(FORMER), 'organizations/o1/projects/p1/tasks/t1/comments/c-former'), { body: 'changed' }));
    await assertFails(addDoc(collection(fs(FORMER), 'organizations/o1/projects/p1/tasks/t1/timeEntries'), entry(FORMER)));
  });

  it('a former member who was a leave approver (manager of MEM) cannot read the request', async () => {
    await assertFails(getDoc(doc(fs(FORMER), 'organizations/o1/leaveRequests/r1')));
  });

  it('a former member cannot read allocations or record attendance', async () => {
    await assertFails(getDoc(doc(fs(FORMER), 'organizations/o1/allocations/p1_' + MEM + '_2026-12-07')));
    await assertFails(setDoc(doc(fs(FORMER), 'organizations/o1/attendance/' + FORMER + '_' + DAY), { uid: FORMER, date: DAY, inAt: serverTimestamp(), outAt: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  });

  it('a former member cannot read a chat file or delete a task file they uploaded', async () => {
    await assertFails(getBytes(ref(st(FORMER) as never, CHAT_FILE)));
    await assertFails(deleteObject(ref(st(FORMER) as never, T1_FILE)));
  });

  it('members can still read the chat file and delete their own task file', async () => {
    await assertSucceeds(getBytes(ref(st(MEM) as never, CHAT_FILE)));
    await assertSucceeds(deleteObject(ref(st(MEM) as never, T1_FILE)));
  });
});

d('Tenant security: projects and guests', () => {
  it('a guest named as a project owner cannot change that project', async () => {
    await assertFails(updateDoc(doc(fs(GUEST), 'organizations/o1/projects/p1'), { name: 'Hijack' }));
    await assertFails(deleteDoc(doc(fs(GUEST), 'organizations/o1/projects/p1')));
  });

  it('a member designated as a project manager can still change their project', async () => {
    await assertSucceeds(updateDoc(doc(fs(MEM), 'organizations/o1/projects/p4'), { name: 'Ops (renamed)' }));
  });

  it('staff manage every project; a guest only sees the projects they are given', async () => {
    await assertSucceeds(getDoc(doc(fs(OWNER), 'organizations/o1/projects/p3')));
    await assertSucceeds(getDoc(doc(fs(GUEST), 'organizations/o1/projects/p1')));
    await assertFails(getDoc(doc(fs(GUEST), 'organizations/o1/projects/p3')));
  });

  it('a guest cannot be seated in a project room for a project they cannot see', async () => {
    await assertFails(setDoc(doc(fs(OWNER), 'organizations/o1/rooms/rp3/people/' + GUEST), { uid: GUEST, orgId: 'o1', role: 'guest', displayName: 'G', addedBy: OWNER, addedAt: serverTimestamp() }));
  });

  it('a guest can be seated in a project room for a project they are a member of', async () => {
    await assertSucceeds(setDoc(doc(fs(MGR), 'organizations/o1/rooms/rp1/people/' + GUEST), { uid: GUEST, orgId: 'o1', role: 'guest', displayName: 'G', addedBy: MGR, addedAt: serverTimestamp() }));
  });

  it('a guest cannot be seated in a leadership or organization room (the room kind decides)', async () => {
    await assertFails(setDoc(doc(fs(MGR), 'organizations/o1/rooms/rorg/people/' + GUEST), { uid: GUEST, orgId: 'o1', role: 'guest', displayName: 'G', addedBy: MGR, addedAt: serverTimestamp() }));
  });
});

d('Tenant security: time on tasks', () => {
  const at = (uid: string, path: string) => addDoc(collection(fs(uid), path), entry(uid));
  const onT1 = 'organizations/o1/projects/p1/tasks/t1/timeEntries';
  const onT2 = 'organizations/o1/projects/p1/tasks/t2/timeEntries';
  const onT3 = 'organizations/o1/projects/p1/tasks/t3/timeEntries';

  it('an assignee records time on their own task', async () => {
    await assertSucceeds(at(MEM, onT1));
    await assertSucceeds(at(GUEST, onT3));
  });

  it('nobody records time on a task they are not assigned to, unless they manage the project', async () => {
    await assertFails(at(MEM, onT2));
    await assertFails(at(GUEST, onT1));
    await assertFails(at(HR, onT1));
    await assertFails(at(OUT, onT1));
    await assertFails(at(FORMER, onT1));
  });

  it('owners, admins and managers of the project record time on any task', async () => {
    await assertSucceeds(at(OWNER, onT2));
    await assertSucceeds(at(ADMIN, onT2));
    await assertSucceeds(at(MGR, onT2));
  });

  it('nobody records time for someone else', async () => {
    await assertFails(addDoc(collection(fs(MEM), onT1), entry(GUEST)));
  });

  it('a single entry cannot exceed 1,440 minutes, and must be a whole number', async () => {
    await assertFails(addDoc(collection(fs(MEM), onT1), { ...entry(MEM), minutes: 1441 }));
    await assertFails(addDoc(collection(fs(MEM), onT1), { ...entry(MEM), minutes: -5 }));
    await assertSucceeds(addDoc(collection(fs(MEM), onT1), { ...entry(MEM), minutes: 1440, endedAt: new Date(), startedAt: new Date() }));
  });

  it('a stop is refused when the minutes are more than the server measured since the timer started', async () => {
    const ref1 = await addDoc(collection(fs(MEM), onT1), entry(MEM));
    await assertFails(updateDoc(ref1, { endedAt: serverTimestamp(), minutes: 600 }));
    await assertSucceeds(updateDoc(ref1, { endedAt: serverTimestamp(), minutes: 0 }));
  });
});

d('Tenant security: company email domains and the audit log', () => {
  const domainPath = 'organizations/o1/domains/acme.com';
  const logPath = 'organizations/o1/auditLogs/a1';

  it('owners and admins read the domain settings and the audit log', async () => {
    await assertSucceeds(getDoc(doc(fs(OWNER), domainPath)));
    await assertSucceeds(getDoc(doc(fs(ADMIN), domainPath)));
    await assertSucceeds(getDoc(doc(fs(OWNER), logPath)));
    await assertSucceeds(getDoc(doc(fs(ADMIN), logPath)));
  });

  it('managers, members, guests, former members and outsiders read neither', async () => {
    for (const uid of [MGR, HR, MEM, GUEST, FORMER, OUT]) {
      await assertFails(getDoc(doc(fs(uid), domainPath)));
      await assertFails(getDoc(doc(fs(uid), logPath)));
    }
  });

  it('nobody writes a domain or the audit log from a client, not even an owner', async () => {
    await assertFails(setDoc(doc(fs(OWNER), domainPath), { domain: 'acme.com', status: 'verified', autoJoin: true }));
    await assertFails(updateDoc(doc(fs(OWNER), domainPath), { autoJoin: true }));
    await assertFails(setDoc(doc(fs(OWNER), 'organizations/o1/auditLogs/a2'), { type: 'domain.verified' }));
  });
});

d('Tenant security: attendance and attachments', () => {
  it('a message may carry only files from its own folder', async () => {
    await assertSucceeds(setDoc(doc(fs(MEM), 'organizations/o1/rooms/rorg/messages/m-ok'), {
      authorId: MEM, body: 'Hi', attachments: [{ name: 'a.pdf', path: 'organizations/o1/rooms/rorg/m-ok/f1-a.pdf', contentType: PDF, size: 4 }],
      reactions: {}, deleted: false, createdAt: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(fs(MEM), 'organizations/o1/rooms/rorg/messages/m-bad'), {
      authorId: MEM, body: 'Hi', attachments: [{ name: 'a.pdf', path: CHAT_FILE, contentType: PDF, size: 4 }],
      reactions: {}, deleted: false, createdAt: serverTimestamp(),
    }));
  });

  it('a member clocks in once and clocks out once, with the server time', async () => {
    const id = MEM + '_' + DAY;
    await assertSucceeds(setDoc(doc(fs(MEM), 'organizations/o1/attendance/' + id), { uid: MEM, date: DAY, inAt: serverTimestamp(), outAt: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(fs(MEM), 'organizations/o1/attendance/' + id), { outAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(fs(MEM), 'organizations/o1/attendance/' + id), { outAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  });

  it('a guest cannot clock in', async () => {
    await assertFails(setDoc(doc(fs(GUEST), 'organizations/o1/attendance/' + GUEST + '_' + DAY), { uid: GUEST, date: DAY, inAt: serverTimestamp(), outAt: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  });

  it('an outsider (another organization) cannot read a member’s attendance', async () => {
    await assertFails(getDoc(doc(fs(OUT), 'organizations/o1/attendance/' + MEM + '_' + DAY)));
  });
});
