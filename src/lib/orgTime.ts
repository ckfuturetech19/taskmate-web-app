/**
 * Time policy for organizations: the standard working day, overtime, and how much a manager may raise a project
 * budget. The same rules are enforced by ../../taskmate/firestore.rules (overtime entries, budget changes, the
 * policy's shape). This file decides what the app shows and allows before a write is attempted. No Firebase imports.
 */
import type { OrgRole } from '@/data/orgsRepo';

/* ------------------------------------------------------------- labels */

/** A day as "Thu, 3 Dec". `day` is a local calendar day, YYYY-MM-DD. */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** A clock time as "09:05", or "" for none. `iso` is an ISO instant. */
export function clockTime(iso: string | null): string {
  return iso ? new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';
}

/* ------------------------------------------------------------- policy */

export const DEFAULT_OVERTIME_ROLES: OrgRole[] = ['admin', 'manager', 'member'];

export interface TimePolicy {
  /** Length of a standard working day, in minutes (1 to 24 hours). */
  standardDayMinutes: number;
  /** Whether overtime may be logged at all. Off until an owner or admin turns it on. */
  overtimeAllowed: boolean;
  /** How much overtime a person may log in one day, in minutes, on top of the standard day. */
  overtimeMaxMinutesPerDay: number;
  /** Roles that may log overtime when it is allowed. */
  overtimeRoles: OrgRole[];
  /** How many minutes a manager may add to a project budget in one change. Owners and admins are not limited. */
  managerBudgetIncreaseMinutes: number;
}

export const DEFAULT_TIME_POLICY: TimePolicy = {
  standardDayMinutes: 480,
  overtimeAllowed: false,
  overtimeMaxMinutesPerDay: 120,
  overtimeRoles: DEFAULT_OVERTIME_ROLES,
  managerBudgetIncreaseMinutes: 0,
};

const ROLES: OrgRole[] = ['owner', 'admin', 'hr', 'manager', 'member', 'guest'];
const int = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fallback;

/** Reads a stored policy, keeping only sensible values. Anything missing or out of range falls back to the default. */
export function resolveTimePolicy(raw: unknown): TimePolicy {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const roles = Array.isArray(p.overtimeRoles)
    ? p.overtimeRoles.filter((r): r is OrgRole => typeof r === 'string' && (ROLES as string[]).includes(r))
    : DEFAULT_OVERTIME_ROLES;
  return {
    standardDayMinutes: int(p.standardDayMinutes, 60, 1440, DEFAULT_TIME_POLICY.standardDayMinutes),
    overtimeAllowed: p.overtimeAllowed === true,
    overtimeMaxMinutesPerDay: int(p.overtimeMaxMinutesPerDay, 0, 720, DEFAULT_TIME_POLICY.overtimeMaxMinutesPerDay),
    overtimeRoles: roles,
    managerBudgetIncreaseMinutes: int(p.managerBudgetIncreaseMinutes, 0, 10_000_000, DEFAULT_TIME_POLICY.managerBudgetIncreaseMinutes),
  };
}

export interface DayTotals {
  /** Minutes tracked on the day, from every task timer and manual entry. */
  tracked: number;
  /** The standard working day. */
  standard: number;
  /** Minutes beyond the standard day. */
  overtime: number;
  /** Minutes left in the standard day (never negative). */
  remaining: number;
}

export function dayTotals(trackedMinutes: number, policy: TimePolicy): DayTotals {
  const tracked = Math.max(0, Math.round(trackedMinutes));
  return {
    tracked,
    standard: policy.standardDayMinutes,
    overtime: Math.max(0, tracked - policy.standardDayMinutes),
    remaining: Math.max(0, policy.standardDayMinutes - tracked),
  };
}

export type OvertimeDecision =
  | { ok: true; overtime: boolean; /** For overtime: how many more minutes may be logged today. Null when not overtime. */ limitMinutes: number | null }
  | { ok: false; reason: string };

/**
 * May a timer start now? Before the standard day is full, time is regular. Once it is full, the time is overtime, and
 * the organization's policy, the person's role and the daily overtime cap decide whether it may be logged.
 */
export function overtimeDecision(input: { dayMinutes: number; role: OrgRole | null; policy: TimePolicy }): OvertimeDecision {
  const { dayMinutes, role, policy } = input;
  if (dayMinutes < policy.standardDayMinutes) return { ok: true, overtime: false, limitMinutes: null };
  if (!policy.overtimeAllowed) return { ok: false, reason: 'Overtime is off for this organization. An owner or admin can turn it on in Settings.' };
  if (!role || !policy.overtimeRoles.includes(role)) return { ok: false, reason: 'Your role cannot log overtime in this organization.' };
  const left = policy.standardDayMinutes + policy.overtimeMaxMinutesPerDay - dayMinutes;
  if (left <= 0) return { ok: false, reason: 'You have used today’s overtime allowance.' };
  return { ok: true, overtime: true, limitMinutes: left };
}

/** Splits the minutes of one entry into regular and overtime minutes, given what was already tracked before it started. */
export function splitEntry(priorMinutes: number, entryMinutes: number, policy: TimePolicy): { regular: number; overtime: number } {
  const regularLeft = Math.max(0, policy.standardDayMinutes - Math.max(0, priorMinutes));
  const regular = Math.min(entryMinutes, regularLeft);
  return { regular, overtime: Math.max(0, entryMinutes - regular) };
}

export type EntryDecision = { ok: true; overtime: boolean } | { ok: false; reason: string };

/**
 * May a finished entry of `entryMinutes` be logged on a day that already holds `priorMinutes`? Minutes inside the
 * standard day are regular. Minutes beyond it are overtime: the policy must allow it, the role must be listed, and the
 * day's overtime cap must not be passed. An entry with no overtime part is always allowed.
 */
export function entryOvertime(input: { priorMinutes: number; entryMinutes: number; role: OrgRole | null; policy: TimePolicy }): EntryDecision {
  const { priorMinutes, entryMinutes, role, policy } = input;
  const { overtime } = splitEntry(priorMinutes, entryMinutes, policy);
  if (overtime === 0) return { ok: true, overtime: false };
  if (!policy.overtimeAllowed) return { ok: false, reason: 'Overtime is off for this organization. An owner or admin can turn it on in Settings.' };
  if (!role || !policy.overtimeRoles.includes(role)) return { ok: false, reason: 'Your role cannot log overtime in this organization.' };
  const usedToday = Math.max(0, priorMinutes - policy.standardDayMinutes);
  const left = Math.max(0, policy.overtimeMaxMinutesPerDay - usedToday);
  if (left === 0) return { ok: false, reason: 'You have used today’s overtime allowance.' };
  if (overtime > left) return { ok: false, reason: `You can log ${left} more minutes of overtime today.` };
  return { ok: true, overtime: true };
}

/**
 * Mirrors the rules. Owners and admins set any budget. Anyone who manages the project (its owner or manager, or an
 * organization manager) may raise a budget, a missing one counting as zero, by at most the policy's manager increase
 * in one change. Only owners and admins remove a budget. `managesProject` is whether the person manages this project.
 */
export function budgetChangeAllowed(
  role: OrgRole | null,
  oldMinutes: number | null,
  newMinutes: number | null,
  policy: TimePolicy,
  managesProject: boolean,
): { ok: true } | { ok: false; reason: string } {
  if (oldMinutes === newMinutes) return { ok: true };
  if (role === 'owner' || role === 'admin') return { ok: true };
  if (!managesProject) return { ok: false, reason: 'Only project managers, admins and owners can change a project budget.' };
  if (newMinutes === null) return { ok: false, reason: 'Only an owner or admin can remove a budget.' };
  const base = oldMinutes ?? 0;
  if (newMinutes < base) return { ok: false, reason: 'A manager can raise a budget, not lower it. Ask an admin.' };
  if (newMinutes - base > policy.managerBudgetIncreaseMinutes) {
    return { ok: false, reason: `A manager can add up to ${policy.managerBudgetIncreaseMinutes} minutes to a budget in one change. Ask an admin for more.` };
  }
  return { ok: true };
}
