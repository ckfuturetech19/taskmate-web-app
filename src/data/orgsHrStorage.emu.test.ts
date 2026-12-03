/**
 * Employee document FILES against the Storage EMULATOR, with the production rules (../../taskmate/storage.rules)
 * and the Firestore rules they read (../../taskmate/firestore.rules). Covers the overwrite gap: a file already in
 * place cannot be replaced.
 *
 * The Storage rules read Firestore through the same emulator hub, so this suite needs its own Firestore and
 * Storage emulators, started from one config: FIRESTORE_EMULATOR_HOST=127.0.0.1:8086 and HR_STORAGE_PORT=9200
 * (see docs/emulators.md). Other suites use the usual 8085 and 9199 pair.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import * as o from './orgsRepo';
import * as hr from './orgsHr';
import type { DataContext } from './guard';
import { employeeDocumentPath } from '../lib/orgEmployees';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8086').split(':');
const STORAGE_PORT = Number(process.env.HR_STORAGE_PORT ?? 9200);
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
const STORAGE_RULES = readFileSync('../taskmate/storage.rules', 'utf8');

const OWNER = 'hrs-owner';
const ADMIN = 'hrs-admin';
const MGR = 'hrs-mgr';
const MEM = 'hrs-mem';
const MEM2 = 'hrs-mem2';

let env: RulesTestEnvironment;
let ORG = '';

const ctx = (uid: string): DataContext => ({ db: env.authenticatedContext(uid).firestore() as never, uid });
const storageOf = (uid: string) => env.authenticatedContext(uid).storage();
const rejectsWith = (p: Promise<unknown>, text: RegExp | string) => expect(p).rejects.toThrow(text);
const PDF = 'application/pdf';
const bytes = () => new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]);

/** Uploads a file the way the app does: the file's path, its type and the uploader in the metadata. */
const upload = (uid: string, employeeUid: string, docId: string, name: string, contentType = PDF, uploadedBy = uid) =>
  storageOf(uid).ref(employeeDocumentPath(ORG, employeeUid, docId, name)).put(bytes(), { contentType, customMetadata: { uploadedBy } });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-org-hr-files',
    firestore: { host, port: Number(port), rules: RULES },
    storage: { host, port: STORAGE_PORT, rules: STORAGE_RULES },
  });
});
afterAll(async () => { await env.cleanup(); });

async function seed() {
  await env.clearFirestore();
  ORG = await o.createOrganization(ctx(OWNER), { name: 'Acme', description: '', ownerName: 'Olivia' });
  await o.joinWithCode(ctx(ADMIN), await o.createJoinCode(ctx(OWNER), ORG, 'admin'), 'Ada');
  await o.joinWithCode(ctx(MEM), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Mei');
  await o.joinWithCode(ctx(MEM2), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Milo');
  await o.joinWithCode(ctx(MGR), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Max');
  await o.setMemberRole(ctx(OWNER), ORG, MGR, 'manager');
  await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, {
    designationId: null, branchId: null, departmentId: null, reportingManagerId: null,
    employmentType: 'full_time', joinedOn: '2026-03-01', exitedOn: null, status: 'active', phone: '',
  });
}

d('employee document files in Storage', () => {
  beforeEach(seed);

  it('an admin uploads a file into the employee\'s own folder', async () => {
    await upload(ADMIN, MEM, 'd1', 'Contract.pdf');
    expect((await storageOf(ADMIN).ref(employeeDocumentPath(ORG, MEM, 'd1', 'Contract.pdf')).getMetadata()).name).toBe('Contract.pdf');
  });

  it('a file already in place cannot be overwritten, even by an admin', async () => {
    await upload(ADMIN, MEM, 'd1', 'Contract.pdf');
    await rejectsWith(upload(ADMIN, MEM, 'd1', 'Contract.pdf'), /unauthorized|permission/i);
    await rejectsWith(storageOf(OWNER).ref(employeeDocumentPath(ORG, MEM, 'd1', 'Contract.pdf')).put(bytes(), { contentType: PDF, customMetadata: { uploadedBy: OWNER } }), /unauthorized|permission/i);
  });

  it('a manager or a member cannot upload', async () => {
    await rejectsWith(upload(MGR, MEM, 'd2', 'Contract.pdf'), /unauthorized|permission/i);
    await rejectsWith(upload(MEM, MEM, 'd3', 'Contract.pdf'), /unauthorized|permission/i);
  });

  it('a file type that is not allowed is refused, and so is a file that claims another uploader', async () => {
    await rejectsWith(upload(ADMIN, MEM, 'd4', 'run.exe', 'application/x-msdownload'), /unauthorized|permission/i);
    await rejectsWith(upload(ADMIN, MEM, 'd5', 'Contract.pdf', PDF, MEM2), /unauthorized|permission/i);
  });

  it('a file cannot be stored for someone who is not a member', async () => {
    await rejectsWith(upload(ADMIN, 'stranger', 'd6', 'Contract.pdf'), /unauthorized|permission/i);
  });

  it('the employee and owners and admins read the file; other members and managers cannot', async () => {
    await upload(ADMIN, MEM, 'd1', 'Contract.pdf');
    const path = employeeDocumentPath(ORG, MEM, 'd1', 'Contract.pdf');
    expect((await storageOf(MEM).ref(path).getMetadata()).name).toBe('Contract.pdf');
    expect((await storageOf(OWNER).ref(path).getMetadata()).name).toBe('Contract.pdf');
    await rejectsWith(storageOf(MEM2).ref(path).getMetadata(), /unauthorized|permission/i);
    await rejectsWith(storageOf(MGR).ref(path).getMetadata(), /unauthorized|permission/i);
  });

  it('only owners and admins delete a file', async () => {
    await upload(ADMIN, MEM, 'd1', 'Contract.pdf');
    const path = employeeDocumentPath(ORG, MEM, 'd1', 'Contract.pdf');
    await rejectsWith(storageOf(MEM).ref(path).delete(), /unauthorized|permission/i);
    await storageOf(ADMIN).ref(path).delete();
    await rejectsWith(storageOf(ADMIN).ref(path).getMetadata(), /not.?found|does not exist|object/i);
  });
});
