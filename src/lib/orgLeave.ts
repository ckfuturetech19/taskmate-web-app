/**
 * Leave: types, balances, requests and absences. Pure functions, unit tested; the data layer
 * (../data/orgsLeave.ts) and the pages use them. Days are 'YYYY-MM-DD'. A request covers whole days, both ends
 * included, and stays inside one calendar year, so every request is charged to one year's balance.
 */
import { isRealDay } from './orgEmployees';

export const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];
export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const MAX_LEAVE_DAYS = 92;
export const LEAVE_REASON_MAX = 500;
export const LEAVE_NOTE_MAX = 300;
export const LEAVE_TYPE_NAME_MAX = 60;
export const MAX_ANNUAL_DAYS = 365;

const DAY_MS = 86_400_000;

const dayNumber = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Whole days from start to end, both included. Null when a day is not real or the end is before the start. */
export function leaveDays(startDate: string, endDate: string): number | null {
  if (!isRealDay(startDate) || !isRealDay(endDate)) return null;
  const span = dayNumber(endDate) - dayNumber(startDate);
  if (span < 0) return null;
  return Math.round(span / DAY_MS) + 1;
}

/** What is wrong with a leave request's dates and reason, or null when it may be sent. */
export function leaveRequestProblem(input: { startDate: string; endDate: string; reason: string }): string | null {
  if (!isRealDay(input.startDate) || !isRealDay(input.endDate)) return 'Choose the first and last day of the leave.';
  if (input.endDate < input.startDate) return 'The last day cannot be before the first day.';
  if (input.startDate.slice(0, 4) !== input.endDate.slice(0, 4)) return 'A request cannot run into the next year. Send one request for each year.';
  if ((leaveDays(input.startDate, input.endDate) ?? 0) > MAX_LEAVE_DAYS) return `A request can be at most ${MAX_LEAVE_DAYS} days. Split it into shorter requests.`;
  if (input.reason.trim().length > LEAVE_REASON_MAX) return `The reason can be at most ${LEAVE_REASON_MAX} characters.`;
  return null;
}

/** What is wrong with a leave type, or null. */
export function leaveTypeProblem(input: { name: string; annualDays: number }): string | null {
  const name = input.name.trim();
  if (!name) return 'Give the leave type a name.';
  if (name.length > LEAVE_TYPE_NAME_MAX) return `The name can be at most ${LEAVE_TYPE_NAME_MAX} characters.`;
  if (!Number.isInteger(input.annualDays) || input.annualDays < 0 || input.annualDays > MAX_ANNUAL_DAYS) {
    return `Annual days must be a whole number from 0 to ${MAX_ANNUAL_DAYS}.`;
  }
  return null;
}

/** The balance document's id: one per year, leave type and person. */
export function balanceIdOf(year: string, typeId: string, uid: string): string {
  return `${year}_${typeId}_${uid}`;
}

/** Days still free: the year's allowance less what is used and what is waiting for a decision. */
export function daysLeft(allowance: number, used: number, pending: number): number {
  return allowance - used - pending;
}

/** Whether a new request for `days` fits in what is left. */
export function fitsBalance(allowance: number, used: number, pending: number, days: number): boolean {
  return days <= daysLeft(allowance, used, pending);
}

/** The absences that cover a day. Both ends are included. */
export function absencesOn<T extends { startDate: string; endDate: string }>(absences: readonly T[], day: string): T[] {
  return absences.filter((a) => a.startDate <= day && day <= a.endDate);
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The cells of a month's calendar, Monday first. Blank cells are null; the rest are 'YYYY-MM-DD' days. The grid is
 * padded to whole weeks.
 */
export function monthGrid(year: number, month: number): Array<string | null> {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const cells: Array<string | null> = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${year}-${pad(month)}-${pad(d)}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** The month before or after (month is 1 to 12). */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}
