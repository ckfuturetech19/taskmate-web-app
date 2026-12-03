/**
 * Planning: weekly allocations (minutes planned per person per project) and project budgets (minutes). Pure helpers;
 * the Firestore rules (../../taskmate/firestore.rules) decide who may write them.
 */
import { dayKey } from './orgAttendance';

export const WEEK_MINUTES = 7 * 24 * 60;

/** The Monday of the week containing `d`, as YYYY-MM-DD (local time). Weeks run Monday to Sunday. */
export function mondayOf(d: Date): string {
  const offset = (d.getDay() + 6) % 7; // Monday = 0 … Sunday = 6
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset));
}

/** The seven days of a week that starts on `weekStart` (YYYY-MM-DD). */
export function weekDays(weekStart: string): string[] {
  const [y, m, d] = weekStart.split('-').map(Number);
  return Array.from({ length: 7 }, (_, i) => dayKey(new Date(y, m - 1, d + i)));
}

/** The week `delta` weeks away from `weekStart`. */
export function shiftWeek(weekStart: string, delta: number): string {
  const [y, m, d] = weekStart.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + delta * 7));
}

/** The allocation's id: one per project, person and week, so a second one cannot be written. */
export function allocationIdOf(projectId: string, uid: string, weekStart: string): string {
  return `${projectId}_${uid}_${weekStart}`;
}

/** Hours to minutes, rounded to whole minutes; a blank or negative entry is zero. */
export function minutesFromHours(hours: string): number {
  const h = Number.parseFloat(hours);
  return Number.isFinite(h) && h > 0 ? Math.round(h * 60) : 0;
}

export interface BudgetStatus {
  budget: number | null;
  planned: number;
  logged: number;
  /** Budget left after what has been logged; null without a budget. Negative when the project is over budget. */
  remaining: number | null;
  over: boolean;
}

/** Where a project stands against its budget: minutes planned for the period, and minutes logged on its tasks. */
export function budgetStatus(budget: number | null, planned: number, logged: number): BudgetStatus {
  const remaining = budget === null ? null : budget - logged;
  return { budget, planned, logged, remaining, over: remaining !== null && remaining < 0 };
}
