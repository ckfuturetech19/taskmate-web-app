import { describe, expect, it } from 'vitest';
import {
  employeeDocumentPath,
  employmentDatesProblem,
  formatEmployeeCode,
  isEmployeeCode,
  isRealDay,
  namedProblem,
  phoneProblem,
  reportingLineProblem,
} from './orgEmployees';

describe('employee codes', () => {
  it('numbers employees from EMP-0001, and grows past four digits when needed', () => {
    expect(formatEmployeeCode(1)).toBe('EMP-0001');
    expect(formatEmployeeCode(42)).toBe('EMP-0042');
    expect(formatEmployeeCode(12345)).toBe('EMP-12345');
  });

  it('refuses a number below one', () => {
    expect(() => formatEmployeeCode(0)).toThrow();
    expect(() => formatEmployeeCode(1.5)).toThrow();
  });

  it('accepts only the EMP prefix with four or more digits', () => {
    expect(isEmployeeCode('EMP-0001')).toBe(true);
    expect(isEmployeeCode('EMP-1')).toBe(false);
    expect(isEmployeeCode('emp-0001')).toBe(false);
    expect(isEmployeeCode('EMP-00A1')).toBe(false);
  });
});

describe('days and employment dates', () => {
  it('knows a real day from a made-up one', () => {
    expect(isRealDay('2026-03-01')).toBe(true);
    expect(isRealDay('2024-02-29')).toBe(true);
    expect(isRealDay('2026-02-30')).toBe(false);
    expect(isRealDay('2026-3-1')).toBe(false);
  });

  it('gives an active person no exit day, and someone who left an exit day', () => {
    expect(employmentDatesProblem('2026-03-01', null, 'active')).toBeNull();
    expect(employmentDatesProblem('2026-03-01', null, 'exited')).toMatch(/exit date/);
    expect(employmentDatesProblem('2026-03-01', '2026-06-30', 'active')).toMatch(/Clear the exit date/);
    expect(employmentDatesProblem('2026-03-01', '2026-06-30', 'exited')).toBeNull();
  });

  it('never lets someone leave before they joined, and allows a same-day exit', () => {
    expect(employmentDatesProblem('2026-03-01', '2026-02-28', 'exited')).toMatch(/cannot be before the joining date/);
    expect(employmentDatesProblem('2026-03-01', '2026-03-01', 'exited')).toBeNull();
  });

  it('refuses dates that are not real days', () => {
    expect(employmentDatesProblem('2026-02-30', null, 'active')).toMatch(/real day/);
    expect(employmentDatesProblem(null, '2026/06/30', 'exited')).toMatch(/real day/);
  });

  it('accepts an unknown joining date', () => {
    expect(employmentDatesProblem(null, null, 'active')).toBeNull();
  });
});

describe('the reporting line', () => {
  // Ana reports to Ben, Ben to Cy, Cy to nobody.
  const managerOf = new Map<string, string | null>([['ana', 'ben'], ['ben', 'cy'], ['cy', null], ['dee', null]]);

  it('allows a manager who is not in the person\'s own line', () => {
    expect(reportingLineProblem('dee', 'cy', managerOf)).toBeNull();
  });

  it('allows no manager at all', () => {
    expect(reportingLineProblem('ana', null, managerOf)).toBeNull();
  });

  it('refuses reporting to yourself', () => {
    expect(reportingLineProblem('ana', 'ana', managerOf)).toMatch(/themselves/);
  });

  it('refuses a line that loops back, directly or through others', () => {
    expect(reportingLineProblem('cy', 'ana', managerOf)).toMatch(/reporting loop/);
    expect(reportingLineProblem('cy', 'ben', managerOf)).toMatch(/reporting loop/);
  });

  it('does not hang on a loop that does not pass through the person, and does not blame them for it', () => {
    const loop = new Map<string, string | null>([['x', 'y'], ['y', 'x']]);
    expect(reportingLineProblem('dee', 'x', loop)).toBeNull();
  });
});

describe('employee documents, names and phone numbers', () => {
  it('stores a document in the employee\'s own folder, with a safe file name', () => {
    expect(employeeDocumentPath('org1', 'uid-ana', 'doc9', 'Offer letter.pdf')).toBe('organizations/org1/employees/uid-ana/documents/doc9/Offer letter.pdf');
    expect(employeeDocumentPath('org1', 'uid-ana', 'doc9', '../../etc/passwd')).toBe('organizations/org1/employees/uid-ana/documents/doc9/passwd');
  });

  it('refuses an empty or over-long name, and accepts a name', () => {
    expect(namedProblem('   ')).toMatch(/Give it a name/);
    expect(namedProblem('x'.repeat(81))).toMatch(/80 characters/);
    expect(namedProblem('Web team')).toBeNull();
  });

  it('limits a phone number to 40 characters', () => {
    expect(phoneProblem('+44 20 7946 0000')).toBeNull();
    expect(phoneProblem('1'.repeat(41))).toMatch(/40 characters/);
  });
});
