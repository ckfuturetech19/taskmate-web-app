import { describe, expect, it } from 'vitest';
import { DEFAULT_TIME_POLICY, budgetChangeAllowed, dayTotals, entryOvertime, overtimeDecision, resolveTimePolicy, splitEntry, type TimePolicy } from './orgTime';

const ON: TimePolicy = { ...DEFAULT_TIME_POLICY, overtimeAllowed: true, overtimeMaxMinutesPerDay: 120, overtimeRoles: ['member', 'manager'], managerBudgetIncreaseMinutes: 60 };

describe('resolveTimePolicy', () => {
  it('uses the defaults for a missing or empty policy', () => {
    expect(resolveTimePolicy(undefined)).toEqual(DEFAULT_TIME_POLICY);
    expect(resolveTimePolicy({})).toEqual(DEFAULT_TIME_POLICY);
  });

  it('keeps sensible values and falls back on out-of-range ones', () => {
    const p = resolveTimePolicy({ standardDayMinutes: 5, overtimeMaxMinutesPerDay: 90, overtimeAllowed: 'yes', managerBudgetIncreaseMinutes: 30.5 });
    expect(p.standardDayMinutes).toBe(DEFAULT_TIME_POLICY.standardDayMinutes);
    expect(p.overtimeMaxMinutesPerDay).toBe(90);
    expect(p.overtimeAllowed).toBe(false);
    expect(p.managerBudgetIncreaseMinutes).toBe(DEFAULT_TIME_POLICY.managerBudgetIncreaseMinutes);
  });

  it('drops role names it does not know', () => {
    expect(resolveTimePolicy({ overtimeRoles: ['member', 'wizard', 'hr'] }).overtimeRoles).toEqual(['member', 'hr']);
  });
});

describe('dayTotals', () => {
  it('counts the standard day and any overtime', () => {
    expect(dayTotals(300, DEFAULT_TIME_POLICY)).toEqual({ tracked: 300, standard: 480, overtime: 0, remaining: 180 });
    expect(dayTotals(500, DEFAULT_TIME_POLICY)).toEqual({ tracked: 500, standard: 480, overtime: 20, remaining: 0 });
  });
});

describe('overtimeDecision', () => {
  it('is regular time until the standard day is full', () => {
    expect(overtimeDecision({ dayMinutes: 479, role: 'guest', policy: DEFAULT_TIME_POLICY })).toEqual({ ok: true, overtime: false, limitMinutes: null });
  });

  it('is refused while the organization has not allowed overtime', () => {
    const r = overtimeDecision({ dayMinutes: 480, role: 'member', policy: DEFAULT_TIME_POLICY });
    expect(r.ok).toBe(false);
  });

  it('is refused for a role the policy does not list', () => {
    const r = overtimeDecision({ dayMinutes: 480, role: 'admin', policy: ON });
    expect(r).toMatchObject({ ok: false });
  });

  it('is allowed for a listed role, with the minutes left under the daily cap', () => {
    expect(overtimeDecision({ dayMinutes: 500, role: 'member', policy: ON })).toEqual({ ok: true, overtime: true, limitMinutes: 100 });
  });

  it('stops once the daily cap is used up', () => {
    expect(overtimeDecision({ dayMinutes: 600, role: 'member', policy: ON })).toMatchObject({ ok: false });
  });
});

describe('splitEntry', () => {
  it('splits an entry that crosses the end of the standard day', () => {
    expect(splitEntry(420, 120, DEFAULT_TIME_POLICY)).toEqual({ regular: 60, overtime: 60 });
  });

  it('is all regular before the day is full, and all overtime after', () => {
    expect(splitEntry(0, 60, DEFAULT_TIME_POLICY)).toEqual({ regular: 60, overtime: 0 });
    expect(splitEntry(480, 30, DEFAULT_TIME_POLICY)).toEqual({ regular: 0, overtime: 30 });
  });
});

describe('entryOvertime', () => {
  it('an entry inside the standard day is regular, whatever the policy says', () => {
    expect(entryOvertime({ priorMinutes: 0, entryMinutes: 60, role: 'guest', policy: DEFAULT_TIME_POLICY })).toEqual({ ok: true, overtime: false });
  });

  it('an entry that crosses the end of the day is refused while overtime is off', () => {
    expect(entryOvertime({ priorMinutes: 420, entryMinutes: 120, role: 'member', policy: DEFAULT_TIME_POLICY }).ok).toBe(false);
  });

  it('an entry that crosses the end of the day is overtime for a listed role, within the cap', () => {
    expect(entryOvertime({ priorMinutes: 420, entryMinutes: 120, role: 'member', policy: ON })).toEqual({ ok: true, overtime: true });
  });

  it('is refused for a role the policy does not list', () => {
    expect(entryOvertime({ priorMinutes: 420, entryMinutes: 120, role: 'admin', policy: ON }).ok).toBe(false);
  });

  it('is refused past the daily overtime cap, and says how much is left', () => {
    // 100 overtime minutes already used; the cap is 120, so 20 are left.
    const r = entryOvertime({ priorMinutes: 580, entryMinutes: 60, role: 'member', policy: ON });
    expect(r).toEqual({ ok: false, reason: 'You can log 20 more minutes of overtime today.' });
    expect(entryOvertime({ priorMinutes: 600, entryMinutes: 10, role: 'member', policy: ON }).ok).toBe(false);
  });
});

describe('budgetChangeAllowed (mirrors the rules)', () => {
  it('owners and admins change a budget to any value, managing the project or not', () => {
    expect(budgetChangeAllowed('owner', 100, 5000, ON, false).ok).toBe(true);
    expect(budgetChangeAllowed('admin', 100, 10, ON, false).ok).toBe(true);
    expect(budgetChangeAllowed('admin', 100, null, ON, false).ok).toBe(true);
  });

  it('a project manager raises a budget by at most the cap in one change', () => {
    expect(budgetChangeAllowed('manager', 600, 660, ON, true).ok).toBe(true);
    expect(budgetChangeAllowed('member', 600, 660, ON, true).ok).toBe(true);
    expect(budgetChangeAllowed('manager', 600, 700, ON, true).ok).toBe(false);
  });

  it('a project manager cannot lower a budget or remove it', () => {
    expect(budgetChangeAllowed('manager', 600, 500, ON, true).ok).toBe(false);
    expect(budgetChangeAllowed('manager', 600, null, ON, true).ok).toBe(false);
  });

  it('a missing budget counts as zero for a project manager', () => {
    expect(budgetChangeAllowed('manager', null, 60, ON, true).ok).toBe(true);
    expect(budgetChangeAllowed('manager', null, 61, ON, true).ok).toBe(false);
  });

  it('people who do not manage the project never change its budget', () => {
    expect(budgetChangeAllowed('member', 100, 100, ON, false).ok).toBe(true);
    expect(budgetChangeAllowed('member', 100, 110, ON, false).ok).toBe(false);
    expect(budgetChangeAllowed('guest', 100, 110, ON, false).ok).toBe(false);
  });
});
