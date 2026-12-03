import { safeParseDate } from '@/lib/dateUtils';

export interface WeekDay<T> {
  /** The local day at noon, so a date-only value never lands on the day before. */
  date: Date;
  isToday: boolean;
  /** Tasks due that day, earliest first. */
  due: T[];
}

/** Noon on the same local day as `d`. */
export const noonOn = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0);

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * The next `days` days starting today, each with the open tasks due on it. Tasks due before today,
 * after the window, or with no valid due date are left out.
 */
export const weekFrom = <T extends { dueDate?: string; isCompleted?: boolean }>(tasks: T[], now: Date, days = 7): WeekDay<T>[] => {
  const dated = tasks
    .filter((t) => !t.isCompleted && t.dueDate)
    .map((t) => ({ t, d: safeParseDate(t.dueDate!) }))
    .filter((x): x is { t: T; d: Date } => x.d !== null);

  return Array.from({ length: days }, (_, offset) => {
    const date = noonOn(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
    const due = dated
      .filter((x) => sameDay(x.d, date))
      .sort((a, b) => a.d.getTime() - b.d.getTime())
      .map((x) => x.t);
    return { date, isToday: offset === 0, due };
  });
};
