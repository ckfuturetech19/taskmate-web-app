/**
 * People records of an organization: employee records, designations, branches and employee documents.
 * Firestore layout, enforced by ../../taskmate/firestore.rules:
 *
 *   organizations/{orgId}/employees/{uid}                 code, designationId, branchId, departmentId,
 *                                                         reportingManagerId, employmentType, joinedOn, exitedOn, status, phone
 *   organizations/{orgId}/employees/{uid}/documents/{id}  name, category, contentType, size, storagePath, uploadedById, uploadedAt
 *   organizations/{orgId}/designations/{id}               name, description
 *   organizations/{orgId}/branches/{id}                   name, address
 *   organizations/{orgId}/counters/employeeCode           next: the number the next employee code will use
 *   organizations/{orgId}/employeeCodes/{code}            uid: reserves a code for one employee record
 *
 * Employee document files: Firebase Storage at organizations/{orgId}/employees/{uid}/documents/{docId}/{file}
 * (../../taskmate/storage.rules). Codes are handed out in one transaction, so two people created at the same time
 * never share a code.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { deleteObject, getBytes, ref as storageRef, uploadBytes, type FirebaseStorage } from 'firebase/storage';
import { attachmentProblem } from '../lib/orgFiles';
import {
  EMPLOYMENT_TYPES,
  EMPLOYEE_STATUSES,
  DOCUMENT_CATEGORIES,
  employeeDocumentPath,
  employmentDatesProblem,
  formatEmployeeCode,
  namedProblem,
  phoneProblem,
  reportingLineProblem,
  type DocumentCategory,
  type EmployeeStatus,
  type EmploymentType,
} from '../lib/orgEmployees';
import type { DataContext } from './guard';
import { toIso } from './model';

/* ----------------------------------------------------------------- types */

export interface Designation { id: string; name: string; description: string }
export interface Branch { id: string; name: string; address: string }

export interface Employee {
  /** The member's uid. One employee record per member. */
  uid: string;
  /** EMP-0001 style code, handed out once and never changed. */
  code: string;
  designationId: string | null;
  branchId: string | null;
  departmentId: string | null;
  reportingManagerId: string | null;
  employmentType: EmploymentType;
  /** Joining and exit days, as 'YYYY-MM-DD'. */
  joinedOn: string | null;
  exitedOn: string | null;
  status: EmployeeStatus;
  phone: string;
}

/** What an admin enters for an employee (everything but the code and the uid). */
export interface EmployeeInput {
  designationId: string | null;
  branchId: string | null;
  departmentId: string | null;
  reportingManagerId: string | null;
  employmentType: EmploymentType;
  joinedOn: string | null;
  exitedOn: string | null;
  status: EmployeeStatus;
  phone: string;
}

export interface EmployeeDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  contentType: string;
  size: number;
  storagePath: string;
  uploadedById: string;
  uploadedAt: string;
}

/* ---------------------------------------------------------------- mappers */

type Raw = Record<string, unknown>;
const EST = { serverTimestamps: 'estimate' } as const;
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const strOrNull = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed as readonly string[]).includes(v as string) ? (v as T) : fallback;

export const designationFromDoc = (id: string, d: Raw): Designation => ({ id, name: str(d.name, 'Untitled designation'), description: str(d.description) });
export const branchFromDoc = (id: string, d: Raw): Branch => ({ id, name: str(d.name, 'Untitled branch'), address: str(d.address) });

export const employeeFromDoc = (uid: string, d: Raw): Employee => ({
  uid,
  code: str(d.code),
  designationId: strOrNull(d.designationId),
  branchId: strOrNull(d.branchId),
  departmentId: strOrNull(d.departmentId),
  reportingManagerId: strOrNull(d.reportingManagerId),
  employmentType: oneOf(d.employmentType, EMPLOYMENT_TYPES, 'full_time'),
  joinedOn: strOrNull(d.joinedOn),
  exitedOn: strOrNull(d.exitedOn),
  status: oneOf(d.status, EMPLOYEE_STATUSES, 'active'),
  phone: str(d.phone),
});

export const documentFromDoc = (id: string, d: Raw): EmployeeDocument => ({
  id,
  name: str(d.name, 'Untitled document'),
  category: oneOf(d.category, DOCUMENT_CATEGORIES, 'other'),
  contentType: str(d.contentType),
  size: typeof d.size === 'number' ? d.size : 0,
  storagePath: str(d.storagePath),
  uploadedById: str(d.uploadedById),
  uploadedAt: toIso(d.uploadedAt) ?? '',
});

/* ------------------------------------------------------------ subscriptions */

export function subscribeEmployees(c: DataContext, orgId: string, onData: (rows: Employee[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(collection(c.db, 'organizations', orgId, 'employees'), (snap) => onData(snap.docs.map((d) => employeeFromDoc(d.id, d.data(EST)))), onError);
}

export function subscribeDesignations(c: DataContext, orgId: string, onData: (rows: Designation[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(collection(c.db, 'organizations', orgId, 'designations'), (snap) => onData(snap.docs.map((d) => designationFromDoc(d.id, d.data(EST)))), onError);
}

export function subscribeBranches(c: DataContext, orgId: string, onData: (rows: Branch[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(collection(c.db, 'organizations', orgId, 'branches'), (snap) => onData(snap.docs.map((d) => branchFromDoc(d.id, d.data(EST)))), onError);
}

export function subscribeEmployeeDocuments(c: DataContext, orgId: string, uid: string, onData: (rows: EmployeeDocument[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    collection(c.db, 'organizations', orgId, 'employees', uid, 'documents'),
    (snap) => onData(snap.docs.map((d) => documentFromDoc(d.id, d.data(EST)))),
    onError,
  );
}

/* ------------------------------------------------------------- employees */

/** Everything the employee record is checked for before it is written. */
export function employeeInputProblem(input: EmployeeInput): string | null {
  return employmentDatesProblem(input.joinedOn, input.exitedOn, input.status) ?? phoneProblem(input.phone);
}

/** Who reports to whom, read once for the reporting-line check. */
async function reportingMap(c: DataContext, orgId: string): Promise<Map<string, string | null>> {
  const snap = await getDocs(collection(c.db, 'organizations', orgId, 'employees'));
  return new Map(snap.docs.map((d) => [d.id, strOrNull(d.data().reportingManagerId)]));
}

function employeeFields(input: EmployeeInput) {
  return {
    designationId: input.designationId,
    branchId: input.branchId,
    departmentId: input.departmentId,
    reportingManagerId: input.reportingManagerId,
    employmentType: input.employmentType,
    joinedOn: input.joinedOn,
    exitedOn: input.exitedOn,
    status: input.status,
    phone: input.phone.trim(),
  };
}

/**
 * Creates the employee record for a member and hands them the next code. The code counter, the code reservation
 * and the record are written in one transaction, so codes stay unique and in order even when two admins create
 * records at the same moment. Returns the new code.
 */
export async function createEmployeeProfile(c: DataContext, orgId: string, uid: string, input: EmployeeInput): Promise<string> {
  const problem = employeeInputProblem(input) ?? reportingLineProblem(uid, input.reportingManagerId, await reportingMap(c, orgId));
  if (problem) throw new Error(problem);

  const memberRef = doc(c.db, 'organizations', orgId, 'members', uid);
  const employeeRef = doc(c.db, 'organizations', orgId, 'employees', uid);
  const counterRef = doc(c.db, 'organizations', orgId, 'counters', 'employeeCode');
  let code = '';
  await runTransaction(c.db, async (tx) => {
    if (!(await tx.get(memberRef)).exists()) throw new Error('That person is not a member of this organization.');
    if ((await tx.get(employeeRef)).exists()) throw new Error('This person already has an employee record.');
    const counter = await tx.get(counterRef);
    const next = counter.exists() ? Number(counter.data().next) : 1;
    code = formatEmployeeCode(next);
    const reservation = doc(c.db, 'organizations', orgId, 'employeeCodes', code);
    if ((await tx.get(reservation)).exists()) throw new Error(`The code ${code} is already in use. Try again.`);
    tx.set(employeeRef, { uid, code, ...employeeFields(input), createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    tx.set(reservation, { uid });
    tx.set(counterRef, { next: next + 1 });
  });
  return code;
}

/** Changes an employee record. The code and the person never change. */
export async function updateEmployeeProfile(c: DataContext, orgId: string, uid: string, input: EmployeeInput) {
  const problem = employeeInputProblem(input) ?? reportingLineProblem(uid, input.reportingManagerId, await reportingMap(c, orgId));
  if (problem) throw new Error(problem);
  await updateDoc(doc(c.db, 'organizations', orgId, 'employees', uid), { ...employeeFields(input), updatedAt: serverTimestamp() });
}

/** Sets a person's own phone number. This is the only change a person makes to their own record. */
export async function setMyPhone(c: DataContext, orgId: string, phone: string) {
  const problem = phoneProblem(phone);
  if (problem) throw new Error(problem);
  await updateDoc(doc(c.db, 'organizations', orgId, 'employees', c.uid), { phone: phone.trim() });
}

/* --------------------------------------------------- designations, branches */

/** Saves a designation or branch: a new one when there is no id, otherwise the one with that id. */
async function saveNamed(c: DataContext, orgId: string, collectionName: 'designations' | 'branches', id: string | undefined, data: Record<string, string>) {
  const problem = namedProblem(data.name);
  if (problem) throw new Error(problem);
  const ref = id
    ? doc(c.db, 'organizations', orgId, collectionName, id)
    : doc(collection(c.db, 'organizations', orgId, collectionName));
  await setDoc(ref, data);
  return ref.id;
}

export function saveDesignation(c: DataContext, orgId: string, input: { id?: string; name: string; description?: string }) {
  return saveNamed(c, orgId, 'designations', input.id, { name: input.name.trim(), description: (input.description ?? '').trim().slice(0, 300) });
}

export function saveBranch(c: DataContext, orgId: string, input: { id?: string; name: string; address?: string }) {
  return saveNamed(c, orgId, 'branches', input.id, { name: input.name.trim(), address: (input.address ?? '').trim().slice(0, 300) });
}

/** Employees are written in batches of this size, so a batch stays well inside Firestore's limit. */
const BATCH = 400;

/**
 * Deletes a designation or branch. Employees who had it are moved to none first, so no record points at nothing.
 */
async function deleteNamed(c: DataContext, orgId: string, collectionName: 'designations' | 'branches', field: 'designationId' | 'branchId', id: string) {
  const affected = await getDocs(query(collection(c.db, 'organizations', orgId, 'employees'), where(field, '==', id)));
  for (let i = 0; i < affected.docs.length; i += BATCH) {
    const batch = writeBatch(c.db);
    for (const d of affected.docs.slice(i, i + BATCH)) batch.update(d.ref, { [field]: null, updatedAt: serverTimestamp() });
    await batch.commit();
  }
  await deleteDoc(doc(c.db, 'organizations', orgId, collectionName, id));
}

export const deleteDesignation = (c: DataContext, orgId: string, id: string) => deleteNamed(c, orgId, 'designations', 'designationId', id);
export const deleteBranch = (c: DataContext, orgId: string, id: string) => deleteNamed(c, orgId, 'branches', 'branchId', id);

/* ----------------------------------------------------- employee documents */

/**
 * Keeps a file for an employee. The file goes to Storage first, in the employee's own folder, and its record is
 * written after, so a record never points at a file that is not there. A file the rules would refuse is turned
 * away before the upload starts.
 */
export async function addEmployeeDocument(c: DataContext, storage: FirebaseStorage, orgId: string, uid: string, file: File, category: DocumentCategory): Promise<void> {
  const problem = attachmentProblem(file);
  if (problem) throw new Error(problem);
  const record = doc(collection(c.db, 'organizations', orgId, 'employees', uid, 'documents'));
  const path = employeeDocumentPath(orgId, uid, record.id, file.name);
  await uploadBytes(storageRef(storage, path), file, { contentType: file.type, customMetadata: { uploadedBy: c.uid } });
  await setDoc(record, {
    name: file.name.trim().slice(0, 80),
    category,
    contentType: file.type,
    size: file.size,
    storagePath: path,
    uploadedById: c.uid,
    uploadedAt: serverTimestamp(),
  });
}

/** Reads a document's bytes through Storage, so each read is checked by the rules. */
export async function readEmployeeDocument(storage: FirebaseStorage, d: EmployeeDocument): Promise<Blob> {
  if (!d.storagePath.startsWith('organizations/')) throw new Error('This document has no file.');
  const bytes = await getBytes(storageRef(storage, d.storagePath));
  return new Blob([bytes], { type: d.contentType || 'application/octet-stream' });
}

/** Removes a document: its file first, then the record, so the record is never left pointing at nothing. */
export async function removeEmployeeDocument(c: DataContext, storage: FirebaseStorage, orgId: string, uid: string, d: EmployeeDocument) {
  try {
    await deleteObject(storageRef(storage, d.storagePath));
  } catch (e) {
    if ((e as { code?: string }).code !== 'storage/object-not-found') throw e;
  }
  await deleteDoc(doc(c.db, 'organizations', orgId, 'employees', uid, 'documents', d.id));
}
