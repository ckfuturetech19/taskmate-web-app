/**
 * Employee records in an organization: codes, employment type and dates, the reporting line and the documents
 * folder. Pure functions, so they are unit tested. The rules (../../../taskmate/firestore.rules) check the same
 * shapes, and the repository (data/orgsHr.ts) runs these checks before it writes.
 */
import { safeFileName } from './orgFiles';

export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'contract', 'intern'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  intern: 'Intern',
};

export const EMPLOYEE_STATUSES = ['active', 'exited'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];
export const EMPLOYEE_STATUS_LABEL: Record<EmployeeStatus, string> = { active: 'Active', exited: 'Exited' };

export const DOCUMENT_CATEGORIES = ['contract', 'identity', 'certificate', 'policy', 'other'] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
export const DOCUMENT_CATEGORY_LABEL: Record<DocumentCategory, string> = {
  contract: 'Contract',
  identity: 'Identity',
  certificate: 'Certificate',
  policy: 'Policy acknowledgement',
  other: 'Other',
};

/** Employee codes look like EMP-0001: a fixed prefix and at least four digits. */
export const EMPLOYEE_CODE_RE = /^EMP-\d{4,}$/;
export const PHONE_MAX = 40;
export const NAME_MAX = 80;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The code for the nth employee: EMP-0001, EMP-0002, … (grows past four digits when needed). */
export function formatEmployeeCode(n: number): string {
  if (!Number.isInteger(n) || n < 1) throw new Error('An employee number starts at 1.');
  return `EMP-${String(n).padStart(4, '0')}`;
}

export function isEmployeeCode(code: string): boolean {
  return EMPLOYEE_CODE_RE.test(code);
}

/** A day that exists, as 'YYYY-MM-DD'. 2026-02-30 is refused, not rolled over into March. */
export function isRealDay(day: string): boolean {
  if (!DAY_RE.test(day)) return false;
  const d = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
}

/**
 * Why the employment dates do not fit together, or null when they do. A person who has left needs an exit day,
 * an active person has none, and nobody leaves before they joined.
 */
export function employmentDatesProblem(joinedOn: string | null, exitedOn: string | null, status: EmployeeStatus): string | null {
  if (joinedOn !== null && !isRealDay(joinedOn)) return 'The joining date must be a real day, such as 2026-03-01.';
  if (exitedOn !== null && !isRealDay(exitedOn)) return 'The exit date must be a real day, such as 2026-03-01.';
  if (status === 'exited' && exitedOn === null) return 'Give the exit date for someone who has left.';
  if (status === 'active' && exitedOn !== null) return 'Clear the exit date, or mark the person as exited.';
  if (joinedOn !== null && exitedOn !== null && exitedOn < joinedOn) return 'The exit date cannot be before the joining date.';
  return null;
}

/**
 * Why `managerId` cannot be the reporting manager of `uid`: they report to themselves, or the line would loop
 * back to them. `managerOf` maps each employee to their own manager. A loop that does not pass through `uid` is
 * not this person's to fix, so it is not reported here.
 */
export function reportingLineProblem(uid: string, managerId: string | null, managerOf: ReadonlyMap<string, string | null>): string | null {
  if (managerId === null) return null;
  if (managerId === uid) return 'Someone cannot report to themselves.';
  const seen = new Set<string>();
  let cursor: string | null = managerId;
  while (cursor !== null) {
    if (cursor === uid) return 'That would make a reporting loop: the manager already reports, directly or not, to this person.';
    if (seen.has(cursor)) return null;
    seen.add(cursor);
    cursor = managerOf.get(cursor) ?? null;
  }
  return null;
}

/** Where an employee document lives in Storage: under the employee's own folder, one folder per document. */
export function employeeDocumentPath(orgId: string, uid: string, docId: string, name: string): string {
  return `organizations/${orgId}/employees/${uid}/documents/${docId}/${safeFileName(name)}`;
}

/** Why a designation or branch name cannot be saved, or null. */
export function namedProblem(name: string): string | null {
  const t = name.trim();
  if (!t) return 'Give it a name.';
  if (t.length > NAME_MAX) return `Names can be up to ${NAME_MAX} characters.`;
  return null;
}

/** Why a phone number cannot be saved, or null. Phone numbers are free text, limited in length. */
export function phoneProblem(phone: string): string | null {
  return phone.trim().length > PHONE_MAX ? `Phone numbers can be up to ${PHONE_MAX} characters.` : null;
}
