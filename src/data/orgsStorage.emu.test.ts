/**
 * Task files against the Storage EMULATOR and the Firestore EMULATOR, with the production rules files
 * (../taskmate/storage.rules and ../taskmate/firestore.rules). Checks who may upload, read and delete a
 * task file, the type and size limits, and that a file record only points inside its own task.
 *
 * Needs both emulators: Firestore on FIRESTORE_EMULATOR_HOST (127.0.0.1:8085) and Storage on
 * FIREBASE_STORAGE_EMULATOR_HOST (127.0.0.1:9199). Run: npm run test:emu
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, doc, setDoc } from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';
import { ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES } from '../lib/orgFiles';

const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST;
const ST_HOST = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
const d = FS_HOST && ST_HOST ? describe : describe.skip;
const [fsHost, fsPort] = (FS_HOST ?? '127.0.0.1:8085').split(':');
const [stHost, stPort] = (ST_HOST ?? '127.0.0.1:9199').split(':');
const FS_RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
const ST_RULES = readFileSync('../taskmate/storage.rules', 'utf8');

const OWNER = 'u-owner';
const MGR = 'u-mgr';
const MEM = 'u-mem';
const GUEST = 'u-guest';
const OUT = 'u-out';
const O2_MEM = 'u-o2-mem';

const PATH_A = 'organizations/o1/projects/p1/tasks/t-a/files/f1-spec.pdf';
const PATH_D = 'organizations/o1/projects/p2/tasks/t-d/files/f2-internal.pdf';
const PDF = 'application/pdf';
const SMALL = new Uint8Array([37, 80, 68, 70]); // "%PDF"

let env: RulesTestEnvironment;

const fs = (uid: string | null) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore()) as never;
const st = (uid: string | null) => (uid ? env.authenticatedContext(uid).storage() : env.unauthenticatedContext().storage());
const raw = (fn: (c: { firestore: () => never; storage: () => never }) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (c) => fn(c as never));

// The clear helper does not reach the bucket these tests write to, so the files they create are removed directly.
// A file left from one test would make the next test's upload look like an overwrite, which the rules refuse.
async function clearTaskFiles() {
  await raw(async (c) => {
    for (const path of [PATH_A, PATH_D]) await deleteObject(ref(c.storage() as never, path)).catch(() => undefined);
  });
}

async function seed() {
  await env.clearFirestore();
  await env.clearStorage();
  await clearTaskFiles();
  await raw(async (c) => {
    const db = c.firestore();
    const put = (path: string, data: object) => setDoc(doc(db as never, path), data);
    await put('organizations/o1', { id: 'o1', name: 'Acme', ownerId: OWNER, timeTrackingEnabled: true });
    await put('organizations/o2', { id: 'o2', name: 'Other', ownerId: O2_MEM, timeTrackingEnabled: true });
    const people: Array<[string, string, string]> = [[OWNER, 'owner', 'o1'], [MGR, 'manager', 'o1'], [MEM, 'member', 'o1'], [GUEST, 'guest', 'o1']];
    for (const [uid, role, org] of people) await put(`organizations/${org}/members/${uid}`, { userId: uid, orgId: org, role, displayName: uid });
    await put('organizations/o2/members/' + O2_MEM, { userId: O2_MEM, orgId: 'o2', role: 'owner', displayName: 'Other owner' });
    await put('organizations/o1/teams/t1', { name: 'Design', managerIds: [MGR], memberIds: [MEM] });
    await put('organizations/o1/projects/p1', { name: 'Launch', orgId: 'o1', ownerId: MGR, managerId: null, teamId: 't1', memberIds: [GUEST], status: 'active', priority: 'high' });
    await put('organizations/o1/projects/p2', { name: 'Ops', orgId: 'o1', ownerId: OWNER, managerId: null, teamId: null, memberIds: [], status: 'active', priority: 'none' });
    await put('organizations/o1/projects/p1/tasks/t-a', { title: 'Guest task', orgId: 'o1', projectId: 'p1', assigneeIds: [GUEST], createdById: MGR, status: 'todo', priority: 'none' });
    await put('organizations/o1/projects/p2/tasks/t-d', { title: 'Ops internal', orgId: 'o1', projectId: 'p2', assigneeIds: [], createdById: OWNER, status: 'todo', priority: 'none' });
  });
}

const meta = (uid: string) => ({ contentType: PDF, customMetadata: { uploadedBy: uid } });

beforeAll(async () => {
  if (!(FS_HOST && ST_HOST)) return;
  // The Storage emulator resolves its rules' firestore.get() calls in the project it was started with (the CLI
  // project, demo-taskmate-web), so the test data must live in that same project.
  env = await initializeTestEnvironment({
    projectId: 'demo-taskmate-web',
    firestore: { host: fsHost, port: Number(fsPort), rules: FS_RULES },
    storage: { host: stHost, port: Number(stPort), rules: ST_RULES },
  });
});

afterAll(async () => {
  if (env) await env.cleanup();
});

d('task files in Storage', () => {
  beforeEach(async () => {
    await seed();
  });

  it('a member who sees the project uploads a file to a task and reads it back', async () => {
    await assertSucceeds(uploadBytes(ref(st(MEM) as never, 'organizations/o1/projects/p1/tasks/t-a/files/f1-spec.pdf'), SMALL, meta(MEM)));
    await assertSucceeds(getBytes(ref(st(OWNER) as never, PATH_A)));
  });

  it('the upload must record the uploader in its metadata', async () => {
    await assertFails(uploadBytes(ref(st(MEM) as never, PATH_A), SMALL, { contentType: PDF }));
    await assertFails(uploadBytes(ref(st(MEM) as never, PATH_A), SMALL, { contentType: PDF, customMetadata: { uploadedBy: OWNER } }));
  });

  it('refuses types that are not on the list, and an empty or oversize upload', async () => {
    await assertFails(uploadBytes(ref(st(MEM) as never, PATH_A), SMALL, { contentType: 'text/html', customMetadata: { uploadedBy: MEM } }));
    await assertFails(uploadBytes(ref(st(MEM) as never, PATH_A), new Uint8Array(0), meta(MEM)));
    await assertFails(uploadBytes(ref(st(MEM) as never, PATH_A), new Uint8Array(MAX_ATTACHMENT_BYTES + 1), meta(MEM)));
  });

  it('every type the web app accepts is also accepted by the rules', () => {
    for (const type of Object.keys(ATTACHMENT_TYPES)) expect(ST_RULES, type).toContain(`'${type}'`);
  });

  it('an assignee who is a guest can add a file to their own task', async () => {
    await assertSucceeds(uploadBytes(ref(st(GUEST) as never, PATH_A), SMALL, meta(GUEST)));
  });

  it('a guest cannot read or add files to a task in a project they cannot see, even when a file exists', async () => {
    await raw(async (c) => {
      await uploadBytes(ref(c.storage() as never, PATH_D), SMALL, meta(OWNER));
    });
    await assertFails(getBytes(ref(st(GUEST) as never, PATH_D)));
    await assertFails(uploadBytes(ref(st(GUEST) as never, PATH_D), SMALL, meta(GUEST)));
    await assertSucceeds(getBytes(ref(st(MEM) as never, PATH_D)));
  });

  it('outsiders and members of another organization get nothing', async () => {
    await raw(async (c) => {
      await uploadBytes(ref(c.storage() as never, PATH_A), SMALL, meta(MEM));
    });
    await assertFails(getBytes(ref(st(OUT) as never, PATH_A)));
    await assertFails(uploadBytes(ref(st(OUT) as never, PATH_A), SMALL, meta(OUT)));
    await assertFails(getBytes(ref(st(O2_MEM) as never, PATH_A)));
    await assertFails(uploadBytes(ref(st(O2_MEM) as never, PATH_A), SMALL, meta(O2_MEM)));
    await assertFails(getBytes(ref(st(null) as never, PATH_A)));
  });

  it('a file cannot be uploaded to a task that does not exist', async () => {
    await assertFails(uploadBytes(ref(st(OWNER) as never, 'organizations/o1/projects/p1/tasks/no-such/files/f3-x.pdf'), SMALL, meta(OWNER)));
  });

  // Not covered here: overwriting an existing file. The Storage emulator evaluates a write over an existing
  // object under the create rule, so this case cannot be checked in the emulator. The attachment record is
  // immutable (update is false), and the file path carries the record's random id.
  it('only the uploader or a manager deletes a file', async () => {
    await raw(async (c) => {
      await uploadBytes(ref(c.storage() as never, PATH_A), SMALL, meta(MEM));
    });
    await assertFails(deleteObject(ref(st(GUEST) as never, PATH_A)));
    await assertSucceeds(deleteObject(ref(st(MEM) as never, PATH_A)));
    await assertSucceeds(uploadBytes(ref(st(MEM) as never, PATH_A), SMALL, meta(MEM)));
    await assertSucceeds(deleteObject(ref(st(MGR) as never, PATH_A)));
  });

  it('the Windows download area and every other path stay closed to clients', async () => {
    await assertFails(getBytes(ref(st(OWNER) as never, 'downloads/app.exe')));
    await assertFails(uploadBytes(ref(st(OWNER) as never, 'downloads/app.exe'), SMALL, meta(OWNER)));
    await assertFails(uploadBytes(ref(st(OWNER) as never, 'organizations/o1/anything.pdf'), SMALL, meta(OWNER)));
  });
});

d('task file records in Firestore', () => {
  beforeEach(async () => {
    await seed();
  });

  const file = (storagePath: string, extra: object = {}) => ({
    kind: 'file',
    name: 'spec.pdf',
    storagePath,
    contentType: PDF,
    size: 1024,
    createdById: MEM,
    createdAt: new Date(),
    ...extra,
  });

  it('a file record must point inside its own task', async () => {
    const col = collection(fs(MEM) as never, 'organizations/o1/projects/p1/tasks/t-a/attachments');
    await assertSucceeds(addDoc(col, file(PATH_A)));
    await assertFails(addDoc(col, file(PATH_D)));
    await assertFails(addDoc(col, file('organizations/o2/projects/p1/tasks/t-a/files/x.pdf')));
    await assertFails(addDoc(col, file('organizations/o1/projects/p1/tasks/t-a/files/a/b.pdf')));
  });

  it('a file record needs a size and a content type within the limits', async () => {
    const col = collection(fs(MEM) as never, 'organizations/o1/projects/p1/tasks/t-a/attachments');
    await assertFails(addDoc(col, file(PATH_A, { size: MAX_ATTACHMENT_BYTES + 1 })));
    await assertFails(addDoc(col, file(PATH_A, { size: 0 })));
    await assertFails(addDoc(col, file(PATH_A, { size: 'big' })));
    await assertFails(addDoc(col, file(PATH_A, { contentType: 5 })));
  });

  it('links still need an https address, and a link record needs no storage path', async () => {
    const col = collection(fs(MEM) as never, 'organizations/o1/projects/p1/tasks/t-a/attachments');
    await assertSucceeds(addDoc(col, { name: 'Spec', url: 'https://example.test/spec', createdById: MEM, createdAt: new Date() }));
    await assertFails(addDoc(col, { name: 'Spec', url: 'http://example.test/spec', createdById: MEM, createdAt: new Date() }));
    await assertFails(addDoc(col, { kind: 'link', name: 'Spec', createdById: MEM, createdAt: new Date() }));
  });

  it('a guest who cannot see the task cannot record a file on it', async () => {
    const col = collection(fs(GUEST) as never, 'organizations/o1/projects/p2/tasks/t-d/attachments');
    await assertFails(addDoc(col, file(PATH_D, { createdById: GUEST })));
  });
});
