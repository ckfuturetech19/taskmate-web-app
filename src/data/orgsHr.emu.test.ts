/**
 * People records against the Firestore EMULATOR, with the production rules (../../taskmate/firestore.rules):
 * employee codes, the reporting line, exits, self-service phone numbers, designations and branches, and the
 * employee document records. Run with FIRESTORE_EMULATOR_HOST set (see npm run test:emu).
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import * as o from './orgsRepo';
import * as hr from './orgsHr';
import type { DataContext } from './guard';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');

const OWNER = 'hr-owner';
const ADMIN = 'hr-admin';
const MGR = 'hr-mgr';
const MEM = 'hr-mem';
const MEM2 = 'hr-mem2';
const GUEST = 'hr-guest';

let env: RulesTestEnvironment;
let ORG = '';

const ctx = (uid: string): DataContext => ({ db: env.authenticatedContext(uid).firestore() as never, uid });
const rejectsWith = (p: Promise<unknown>, text: RegExp | string) => expect(p).rejects.toThrow(text);
/** A rules refusal: the emulator says 'permission' for writes and 'evaluation error' for reads and lists. */
const DENIED = /permission|evaluation error|insufficient/i;
const path = (...parts: string[]) => `organizations/${ORG}/${parts.join('/')}`;
const ref = (uid: string, ...parts: string[]) => doc(ctx(uid).db as never, path(...parts));

/** Employee records as the signed-in person can read them. */
const readEmployees = async (uid: string) =>
  (await getDocs(collection(ctx(uid).db as never, 'organizations', ORG, 'employees'))).docs.map((x) => hr.employeeFromDoc(x.id, x.data()));
const readEmployee = async (uid: string, employeeUid: string) => (await readEmployees(uid)).find((e) => e.uid === employeeUid);

/** A complete employee input; tests change only what they are about. */
const input = (over: Partial<hr.EmployeeInput> = {}): hr.EmployeeInput => ({
  designationId: null,
  branchId: null,
  departmentId: null,
  reportingManagerId: null,
  employmentType: 'full_time',
  joinedOn: '2026-03-01',
  exitedOn: null,
  status: 'active',
  phone: '',
  ...over,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-org-hr', firestore: { host, port: Number(port), rules: RULES } });
});
afterAll(async () => { await env.cleanup(); });

/** An organization with an owner, an admin, a manager, two members and a guest. */
async function seed() {
  await env.clearFirestore();
  ORG = await o.createOrganization(ctx(OWNER), { name: 'Acme', description: '', ownerName: 'Olivia' });
  await o.joinWithCode(ctx(ADMIN), await o.createJoinCode(ctx(OWNER), ORG, 'admin'), 'Ada');
  await o.joinWithCode(ctx(MEM), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Mei');
  await o.joinWithCode(ctx(MEM2), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Milo');
  await o.joinWithCode(ctx(MGR), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Max');
  await o.setMemberRole(ctx(OWNER), ORG, MGR, 'manager');
  await o.joinWithCode(ctx(GUEST), await o.createJoinCode(ctx(OWNER), ORG, 'guest'), 'Gus');
}

d('people records', () => {
  beforeEach(seed);

  describe('employee codes', () => {
    it('codes go out in order from EMP-0001, one per record', async () => {
      expect(await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input())).toBe('EMP-0001');
      expect(await hr.createEmployeeProfile(ctx(ADMIN), ORG, MGR, input())).toBe('EMP-0002');
      expect((await readEmployees(ADMIN)).map((e) => e.code).sort()).toEqual(['EMP-0001', 'EMP-0002']);
    });

    it('two records created at the same moment never share a code', async () => {
      const codes = await Promise.all([
        hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input()),
        hr.createEmployeeProfile(ctx(OWNER), ORG, MGR, input()),
      ]);
      expect([...codes].sort()).toEqual(['EMP-0001', 'EMP-0002']);
    });

    it('a code in use cannot be reserved again, and the counter only moves forward by one', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(setDoc(ref(ADMIN, 'employeeCodes', 'EMP-0001'), { uid: MGR }), DENIED);
      await rejectsWith(updateDoc(ref(ADMIN, 'counters', 'employeeCode'), { next: 9 }), DENIED);
      await rejectsWith(updateDoc(ref(ADMIN, 'counters', 'employeeCode'), { next: 1 }), DENIED);
    });

    it('the counter is for owners and admins only', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(getDoc(ref(MEM, 'counters', 'employeeCode')), DENIED);
      await rejectsWith(deleteDoc(ref(ADMIN, 'counters', 'employeeCode')), DENIED);
    });

    it('a code is never changed once it is given', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(updateDoc(ref(ADMIN, 'employees', MEM), { code: 'EMP-0777' }), DENIED);
    });
  });

  describe('who gets a record, and who reads them', () => {
    it('a person has one record, and only a member can get one', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input()), 'already has an employee record');
      await rejectsWith(hr.createEmployeeProfile(ctx(ADMIN), ORG, 'stranger', input()), 'not a member');
    });

    it('the rules refuse a record for a non-member, even when written directly', async () => {
      await rejectsWith(
        setDoc(ref(ADMIN, 'employees', 'stranger'), {
          uid: 'stranger', code: 'EMP-0009', designationId: null, branchId: null, departmentId: null, reportingManagerId: null,
          employmentType: 'full_time', joinedOn: null, exitedOn: null, status: 'active', phone: '',
        }),
        DENIED,
      );
    });

    it('a manager cannot create records; staff read the directory and a guest cannot', async () => {
      await rejectsWith(hr.createEmployeeProfile(ctx(MGR), ORG, MEM, input()), DENIED);
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      expect((await readEmployees(MGR)).length).toBe(1);
      expect((await readEmployees(MEM)).length).toBe(1);
      await rejectsWith(readEmployees(GUEST), DENIED);
    });
  });

  describe('changing a record', () => {
    it('an admin changes the details; a manager cannot', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await hr.updateEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ employmentType: 'contract', phone: '+44 7700 900000' }));
      expect(await readEmployee(ADMIN, MEM)).toMatchObject({ code: 'EMP-0001', employmentType: 'contract', phone: '+44 7700 900000' });
      await rejectsWith(updateDoc(ref(MGR, 'employees', MEM), { phone: 'x' }), DENIED);
    });

    it('a person changes only their own phone number', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await hr.setMyPhone(ctx(MEM), ORG, '  +44 20 7946 0000 ');
      expect((await readEmployee(MEM, MEM))?.phone).toBe('+44 20 7946 0000');
      await rejectsWith(updateDoc(ref(MEM, 'employees', MEM), { designationId: 'anything' }), DENIED);
      await rejectsWith(updateDoc(ref(MEM, 'employees', MEM), { status: 'exited', exitedOn: '2026-06-30' }), DENIED);
    });

    it('a phone number is limited to 40 characters, in the app and in the rules', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(hr.setMyPhone(ctx(MEM), ORG, '1'.repeat(41)), 'can be up to 40 characters');
      await rejectsWith(updateDoc(ref(MEM, 'employees', MEM), { phone: '1'.repeat(41) }), DENIED);
    });

    it('nobody reports to themselves, or to someone whose line leads back to them', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MGR, input());
      await rejectsWith(hr.updateEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ reportingManagerId: MEM })), 'themselves');
      await hr.updateEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ reportingManagerId: MGR }));
      await rejectsWith(hr.updateEmployeeProfile(ctx(ADMIN), ORG, MGR, input({ reportingManagerId: MEM })), 'reporting loop');
      await rejectsWith(updateDoc(ref(ADMIN, 'employees', MEM), { reportingManagerId: MEM }), DENIED);
    });

    it('an exit needs a day, and nobody leaves before they joined', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(hr.updateEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ status: 'exited' })), 'exit date');
      await rejectsWith(hr.updateEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ status: 'exited', exitedOn: '2026-02-01' })), 'before the joining date');
      await hr.updateEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ status: 'exited', exitedOn: '2026-06-30' }));
      expect((await readEmployee(ADMIN, MEM))?.status).toBe('exited');
    });

    it('a date that is not a real day is refused by the app and by the rules', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(hr.updateEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ joinedOn: '2026-02-30' })), 'real day');
      await rejectsWith(updateDoc(ref(ADMIN, 'employees', MEM), { joinedOn: '2026-2-30' }), DENIED);
    });

    it('a designation or branch that does not exist cannot be linked', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(updateDoc(ref(ADMIN, 'employees', MEM), { designationId: 'ghost' }), DENIED);
      await rejectsWith(updateDoc(ref(ADMIN, 'employees', MEM), { branchId: 'ghost' }), DENIED);
    });
  });

  describe('designations and branches', () => {
    it('staff read them, managers cannot save them, and a name is required', async () => {
      await hr.saveDesignation(ctx(ADMIN), ORG, { name: 'Engineer', description: 'Builds things' });
      await hr.saveBranch(ctx(OWNER), ORG, { name: 'London', address: '1 High Street' });
      await rejectsWith(hr.saveDesignation(ctx(MGR), ORG, { name: 'Nope' }), DENIED);
      await rejectsWith(hr.saveBranch(ctx(ADMIN), ORG, { name: '   ' }), 'Give it a name');
      const rows = await getDocs(collection(ctx(MEM).db as never, 'organizations', ORG, 'designations'));
      expect(rows.docs.map((r) => r.data().name)).toEqual(['Engineer']);
      await rejectsWith(getDocs(collection(ctx(GUEST).db as never, 'organizations', ORG, 'designations')), DENIED);
    });

    it('deleting a designation or a branch clears it from the people who had it', async () => {
      const des = await hr.saveDesignation(ctx(ADMIN), ORG, { name: 'Engineer' });
      const branch = await hr.saveBranch(ctx(ADMIN), ORG, { name: 'London' });
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ designationId: des, branchId: branch }));
      await hr.deleteDesignation(ctx(ADMIN), ORG, des);
      await hr.deleteBranch(ctx(ADMIN), ORG, branch);
      expect(await readEmployee(ADMIN, MEM)).toMatchObject({ designationId: null, branchId: null });
    });
  });

  describe('clean-up when a department or a member goes', () => {
    it('deleting a department clears it from the people in it', async () => {
      const eng = await o.createDepartment(ctx(ADMIN), ORG, { name: 'Engineering' });
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ departmentId: eng }));
      await o.deleteDepartment(ctx(ADMIN), ORG, eng);
      expect((await readEmployee(ADMIN, MEM))?.departmentId).toBeNull();
    });

    it('removing a member clears the reporting line of the people who reported to them', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MGR, input());
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input({ reportingManagerId: MGR }));
      const { failed } = await o.removeMember(ctx(ADMIN), { orgId: ORG, uid: MGR, projects: [], teams: [] });
      expect(failed).toBe(0);
      expect((await readEmployee(ADMIN, MEM))?.reportingManagerId).toBeNull();
    });
  });

  describe('employee document records', () => {
    const folder = (uid: string) => `organizations/${ORG}/employees/${uid}/documents`;
    const record = (over: Record<string, unknown> = {}) => ({
      name: 'Contract.pdf',
      category: 'contract',
      contentType: 'application/pdf',
      size: 1200,
      storagePath: `${folder(MEM)}/d1/Contract.pdf`,
      uploadedById: ADMIN,
      ...over,
    });

    it('an admin records a document in the employee\'s own folder', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await setDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d1`), record());
      expect((await getDoc(doc(ctx(OWNER).db as never, `${folder(MEM)}/d1`))).exists()).toBe(true);
    });

    it('a manager, or a member, cannot record a document', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(setDoc(doc(ctx(MGR).db as never, `${folder(MEM)}/d2`), record({ uploadedById: MGR, storagePath: `${folder(MEM)}/d2/Contract.pdf` })), DENIED);
      await rejectsWith(setDoc(doc(ctx(MEM).db as never, `${folder(MEM)}/d2`), record({ uploadedById: MEM, storagePath: `${folder(MEM)}/d2/Contract.pdf` })), DENIED);
    });

    it('a record must point into the same employee\'s folder, with a real file type and the uploader\'s own uid', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await rejectsWith(
        setDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d3`), record({ storagePath: `${folder(MEM2)}/d3/Contract.pdf` })),
        DENIED,
      );
      await rejectsWith(
        setDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d4`), record({ storagePath: `${folder(MEM)}/d4/run.exe`, contentType: 'application/x-msdownload' })),
        DENIED,
      );
      await rejectsWith(setDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d5`), record({ uploadedById: MEM2, storagePath: `${folder(MEM)}/d5/Contract.pdf` })), DENIED);
      await rejectsWith(setDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d6`), record({ category: 'gossip', storagePath: `${folder(MEM)}/d6/Contract.pdf` })), DENIED);
    });

    it('the employee and owners and admins read documents; other members and managers cannot', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await setDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d1`), record());
      expect((await getDoc(doc(ctx(MEM).db as never, `${folder(MEM)}/d1`))).exists()).toBe(true);
      expect((await getDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d1`))).exists()).toBe(true);
      await rejectsWith(getDoc(doc(ctx(MEM2).db as never, `${folder(MEM)}/d1`)), DENIED);
      await rejectsWith(getDoc(doc(ctx(MGR).db as never, `${folder(MEM)}/d1`)), DENIED);
    });

    it('only owners and admins delete a document record', async () => {
      await hr.createEmployeeProfile(ctx(ADMIN), ORG, MEM, input());
      await setDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d1`), record());
      await rejectsWith(deleteDoc(doc(ctx(MEM).db as never, `${folder(MEM)}/d1`)), DENIED);
      await deleteDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d1`));
      expect((await getDoc(doc(ctx(ADMIN).db as never, `${folder(MEM)}/d1`))).exists()).toBe(false);
    });
  });
});
