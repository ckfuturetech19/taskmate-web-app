/**
 * Personal productivity for the progress popup: the daily goal, the streak, the last seven days and points.
 * Works from the tasks already loaded (completing a task sets lastCompletedDate), so no extra reads are needed.
 * Team tasks are left out: the popup is about the user's own work.
 */

export const DEFAULT_DAILY_GOAL = 5;
export const MIN_DAILY_GOAL = 1;
export const MAX_DAILY_GOAL = 50;
export const POINTS_PER_TASK = 10;
export const POINTS_GOAL_BONUS = 25;
/** How far back the streak and the all-time points look. */
export const HISTORY_DAYS = 90;

/** Keeps a stored goal inside 1–50. Anything that is not a number falls back to the default. */
export const clampGoal = (value: unknown): number => {
  const n = typeof value === 'number' ? Math.round(value) : Number.NaN;
  if (!Number.isFinite(n)) return DEFAULT_DAILY_GOAL;
  return Math.min(MAX_DAILY_GOAL, Math.max(MIN_DAILY_GOAL, n));
};

/** Local calendar day as YYYY-MM-DD, so a task finished late in the evening counts for that day. */
export const dayKey = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** The local day `back` days before `now`, at midnight. */
const dayBefore = (now: Date, back: number): Date => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);

export interface CompletableTask {
  isCompleted?: boolean;
  lastCompletedDate?: string;
  groupId?: string;
}

/** Personal tasks finished per local day, for the last `days` days (today included), keyed by YYYY-MM-DD. */
export const completionsByDay = (tasks: CompletableTask[], now: Date, days = HISTORY_DAYS): Map<string, number> => {
  const window = new Set<string>();
  for (let back = 0; back < days; back++) window.add(dayKey(dayBefore(now, back)));

  const counts = new Map<string, number>();
  for (const t of tasks) {
    if (t.groupId || !t.isCompleted || !t.lastCompletedDate) continue;
    const when = new Date(t.lastCompletedDate);
    if (Number.isNaN(when.getTime())) continue;
    const key = dayKey(when);
    if (!window.has(key)) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
};

/** Points for one day: a fixed amount per task, plus a bonus once the goal is reached. */
export const dayPoints = (count: number, goal: number): number =>
  count * POINTS_PER_TASK + (count > 0 && count >= goal ? POINTS_GOAL_BONUS : 0);

/**
 * Consecutive days that met the goal, counting back from today. Today only counts once the goal is met;
 * until then the streak is the run that ends yesterday, so the streak does not drop mid-day.
 */
export const streakDays = (counts: Map<string, number>, goal: number, now: Date, maxDays = HISTORY_DAYS): number => {
  let back = (counts.get(dayKey(now)) ?? 0) >= goal ? 0 : 1;
  let streak = 0;
  for (; back < maxDays; back++) {
    if ((counts.get(dayKey(dayBefore(now, back))) ?? 0) >= goal) streak++;
    else break;
  }
  return streak;
};

export interface DayBar {
  key: string;
  /** Short weekday name for the axis, e.g. "Mon". */
  label: string;
  count: number;
  points: number;
  isToday: boolean;
  metGoal: boolean;
}

/** The last `days` days, oldest first, so the chart reads left to right and ends on today. */
export const lastDays = (counts: Map<string, number>, goal: number, now: Date, days = 7): DayBar[] => {
  const bars: DayBar[] = [];
  for (let back = days - 1; back >= 0; back--) {
    const d = dayBefore(now, back);
    const key = dayKey(d);
    const count = counts.get(key) ?? 0;
    bars.push({
      key,
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      count,
      points: dayPoints(count, goal),
      isToday: back === 0,
      metGoal: count >= goal,
    });
  }
  return bars;
};

export interface ProductivitySummary {
  goal: number;
  today: number;
  metToday: boolean;
  /** Share of today's goal done, capped at 100. */
  percent: number;
  streak: number;
  week: DayBar[];
  weekCompleted: number;
  weekPoints: number;
  daysMetThisWeek: number;
  todayPoints: number;
  totalPoints: number;
}

export const summarizeProductivity = (counts: Map<string, number>, goal: number, now: Date): ProductivitySummary => {
  const safeGoal = clampGoal(goal);
  const today = counts.get(dayKey(now)) ?? 0;
  const week = lastDays(counts, safeGoal, now);
  let totalPoints = 0;
  for (const count of counts.values()) totalPoints += dayPoints(count, safeGoal);
  return {
    goal: safeGoal,
    today,
    metToday: today >= safeGoal,
    percent: Math.min(100, Math.round((today / safeGoal) * 100)),
    streak: streakDays(counts, safeGoal, now),
    week,
    weekCompleted: week.reduce((sum, b) => sum + b.count, 0),
    weekPoints: week.reduce((sum, b) => sum + b.points, 0),
    daysMetThisWeek: week.filter((b) => b.metGoal).length,
    todayPoints: dayPoints(today, safeGoal),
    totalPoints,
  };
};
