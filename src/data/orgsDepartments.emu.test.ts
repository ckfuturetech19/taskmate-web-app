/**
 * Departments and subdepartments against the Firestore EMULATOR, with the production rules (../taskmate/firestore.rules).
 * The two-level tree, the checks on a move, and what happens to teams when a department is deleted.
 * Run with FIRESTORE_EMULATOR_HOST set (see npm run test:emu).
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

const OWNER = 'dp-owner';
const ADMIN = 'dp-admin';
const MGR = 'dp-mgr';
const MEM = 'dp-mem';
const GUEST = 'dp-guest';

let env: RulesTestEnvironment;
let ORG = '';

const ctx = (uid: string): DataContext => ({ db: env.authenticatedContext(uid).firestore() as never, uid });
const rejectsWith = (p: Promise<unknown>, text: RegExp | string) => expect(p).rejects.toThrow(text);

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

const departments = (ok: (rows: o.Department[]) => boolean = () => true) =>
  next<o.Department[]>((a, b) => o.subscribeDepartments(ctx(ADMIN), ORG, a, b), ok);

const teams = (ok: (rows: o.Team[]) => boolean = () => true) =>
  next<o.Team[]>((a, b) => o.subscribeTeams(ctx(ADMIN), ORG, a, b), ok);

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-org-depts', firestore: { host, port: Number(port), rules: RULES } });
});
afterAll(async () => { await env.cleanup(); });

/** An organization with an owner, an admin, a manager, a member and a guest. */
async function seed() {
  await env.clearFirestore();
  ORG = await o.createOrganization(ctx(OWNER), { name: 'Acme', description: '', ownerName: 'Olivia' });
  await o.joinWithCode(ctx(ADMIN), await o.createJoinCode(ctx(OWNER), ORG, 'admin'), 'Ada');
  await o.joinWithCode(ctx(MEM), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Mei');
  await o.joinWithCode(ctx(MGR), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Max');
  await o.setMemberRole(ctx(OWNER), ORG, MGR, 'manager');
  await o.joinWithCode(ctx(GUEST), await o.createJoinCode(ctx(OWNER), ORG, 'guest'), 'Gus');
}

d('departments and subdepartments', () => {
  beforeEach(seed);

  it('an admin creates a top-level department and a subdepartment under it', async () => {
    const eng = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Engineering', managerIds: [MGR] });
    const web = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Web', parentId: eng });
    const rows = await departments((r) => r.length === 2);
    expect(rows.find((r) => r.id === web)).toMatchObject({ name: 'Web', parentId: eng, managerIds: [] });
    expect(rows.find((r) => r.id === eng)).toMatchObject({ parentId: null, managerIds: [MGR] });
  });

  it('a subdepartment cannot sit under a subdepartment, nor under itself', async () => {
    const eng = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Engineering' });
    const web = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Web', parentId: eng });
    await rejectsWith(o.createDepartment(ctx(ADMIN), ORG, { name: 'UI', parentId: web }), 'one level under a department');
    await rejectsWith(o.updateDepartment(ctx(ADMIN), ORG, eng, { parentId: eng }), 'own parent');

    // Written directly, the rules refuse the same shapes.
    await rejectsWith(
      setDoc(doc(ctx(ADMIN).db as never, `organizations/${ORG}/departments/deep`), { name: 'Deep', parentId: web, managerIds: [] }),
      /permission/i,
    );
    await rejectsWith(
      updateDoc(doc(ctx(ADMIN).db as never, `organizations/${ORG}/departments/${eng}`), { parentId: eng }),
      /permission/i,
    );
    await rejectsWith(
      setDoc(doc(ctx(ADMIN).db as never, `organizations/${ORG}/departments/ghost`), { name: 'Ghost', parentId: 'no-such-dept', managerIds: [] }),
      /permission/i,
    );
  });

  it('a department with subdepartments stays at the top level', async () => {
    const eng = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Engineering' });
    await o.createDepartment(ctx(ADMIN), ORG, { name: 'Web', parentId: eng });
    const ops = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Operations' });
    await rejectsWith(o.updateDepartment(ctx(ADMIN), ORG, eng, { parentId: ops }), 'stays at the top level');
  });

  it('a department can move under a top-level one, and back to the top', async () => {
    const eng = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Engineering' });
    const data = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Data' });
    await o.updateDepartment(ctx(ADMIN), ORG, data, { parentId: eng });
    expect((await departments((r) => r.some((x) => x.id === data && x.parentId === eng))).find((x) => x.id === data)?.parentId).toBe(eng);
    await o.updateDepartment(ctx(ADMIN), ORG, data, { parentId: null });
    expect((await departments((r) => r.some((x) => x.id === data && x.parentId === null))).find((x) => x.id === data)?.parentId).toBeNull();
  });

  it('a name is required, and managers are kept as a list', async () => {
    await rejectsWith(o.createDepartment(ctx(ADMIN), ORG, { name: '   ' }), 'Give it a name.');
    await rejectsWith(setDoc(doc(ctx(ADMIN).db as never, `organizations/${ORG}/departments/nameless`), { name: '', parentId: null, managerIds: [] }), /permission/i);
    const eng = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Engineering' });
    await o.updateDepartment(ctx(ADMIN), ORG, eng, { managerIds: [MGR, MEM, MGR] });
    expect((await departments((r) => r.some((x) => x.id === eng && x.managerIds.length === 2))).find((x) => x.id === eng)?.managerIds).toEqual([MGR, MEM]);
  });

  it('a manager cannot create or change a department', async () => {
    await rejectsWith(o.createDepartment(ctx(MGR), ORG, { name: 'Nope' }), /permission/i);
    const eng = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Engineering' });
    await rejectsWith(o.updateDepartment(ctx(MGR), ORG, eng, { name: 'Renamed' }), /permission/i);
  });

  it('a department with subdepartments cannot be deleted; a leaf can, and its teams stay without one', async () => {
    const eng = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Engineering' });
    const web = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Web', parentId: eng });
    await o.createTeam(ctx(ADMIN), ORG, { name: 'Platform', departmentId: web });
    await rejectsWith(o.deleteDepartment(ctx(ADMIN), ORG, eng), 'Move or delete its subdepartments first.');

    await o.deleteDepartment(ctx(ADMIN), ORG, web);
    expect((await departments((r) => !r.some((x) => x.id === web))).map((x) => x.id)).toEqual([eng]);
    const platform = (await teams((r) => r.some((t) => t.name === 'Platform'))).find((t) => t.name === 'Platform');
    expect(platform?.departmentId).toBeNull();

    await o.deleteDepartment(ctx(ADMIN), ORG, eng);
    expect(await departments((r) => r.length === 0)).toEqual([]);
  });
});
