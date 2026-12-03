import { describe, expect, it } from 'vitest';
import {
  absencesOn,
  balanceIdOf,
  daysLeft,
  fitsBalance,
  leaveDays,
  leaveRequestProblem,
  leaveTypeProblem,
  monthGrid,
  shiftMonth,
} from './orgLeave';

describe('leave days', () => {
  it('counts both ends, and a single day as one', () => {
    expect(leaveDays('2026-03-02', '2026-03-02')).toBe(1);
    expect(leaveDays('2026-03-01', '2026-03-03')).toBe(3);
  });

  it('counts across a month end, and across a leap day', () => {
    expect(leaveDays('2026-02-28', '2026-03-01')).toBe(2);
    expect(leaveDays('2028-02-28', '2028-03-01')).toBe(3);
  });

  it('is null for a backwards range or a day that does not exist', () => {
    expect(leaveDays('2026-03-05', '2026-03-01')).toBeNull();
    expect(leaveDays('2026-02-30', '2026-03-01')).toBeNull();
  });
});

describe('leave request checks', () => {
  const ok = { startDate: '2026-03-01', endDate: '2026-03-03', reason: 'Family trip' };

  it('accepts a sensible request', () => {
    expect(leaveRequestProblem(ok)).toBeNull();
  });

  it('refuses a last day before the first, a request across two years, and one longer than the limit', () => {
    expect(leaveRequestProblem({ ...ok, endDate: '2026-02-27' })).toMatch(/before the first/);
    expect(leaveRequestProblem({ startDate: '2026-12-30', endDate: '2027-01-02', reason: '' })).toMatch(/next year/);
    expect(leaveRequestProblem({ startDate: '2026-01-01', endDate: '2026-12-31', reason: '' })).toMatch(/at most 92 days/);
  });

  it('refuses a reason over the limit, and a day that is not real', () => {
    expect(leaveRequestProblem({ ...ok, reason: 'x'.repeat(501) })).toMatch(/500 characters/);
    expect(leaveRequestProblem({ ...ok, startDate: '2026-04-31' })).toMatch(/first and last day/);
  });
});

describe('leave type checks', () => {
  it('needs a name and a whole number of annual days from 0 to 365', () => {
    expect(leaveTypeProblem({ name: '  ', annualDays: 10 })).toMatch(/name/);
    expect(leaveTypeProblem({ name: 'Annual', annualDays: -1 })).toMatch(/whole number/);
    expect(leaveTypeProblem({ name: 'Annual', annualDays: 366 })).toMatch(/whole number/);
    expect(leaveTypeProblem({ name: 'Annual', annualDays: 10.5 })).toMatch(/whole number/);
    expect(leaveTypeProblem({ name: 'Annual', annualDays: 0 })).toBeNull();
  });
});

describe('balances', () => {
  it('names a balance by year, type and person', () => {
    expect(balanceIdOf('2026', 'annual', 'uid-1')).toBe('2026_annual_uid-1');
  });

  it('knows what is left, and whether a request fits', () => {
    expect(daysLeft(10, 3, 4)).toBe(3);
    expect(fitsBalance(10, 3, 4, 3)).toBe(true);
    expect(fitsBalance(10, 3, 4, 4)).toBe(false);
  });
});

describe('absences and the calendar', () => {
  const absences = [
    { id: 'a', startDate: '2026-12-01', endDate: '2026-12-03' },
    { id: 'b', startDate: '2026-12-03', endDate: '2026-12-03' },
  ];

  it('lists who is away on a day, both ends included', () => {
    expect(absencesOn(absences, '2026-12-03').map((a) => a.id)).toEqual(['a', 'b']);
    expect(absencesOn(absences, '2026-12-04')).toEqual([]);
  });

  it('lays a month out Monday first, padded to whole weeks', () => {
    // 1 December 2026 is a Tuesday, so the first cell is blank and the second is the 1st.
    const cells = monthGrid(2026, 12);
    expect(cells[0]).toBeNull();
    expect(cells[1]).toBe('2026-12-01');
    expect(cells.filter((c) => c !== null)).toHaveLength(31);
    expect(cells.length % 7).toBe(0);
  });

  it('moves between months across a year boundary', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
  });
});
