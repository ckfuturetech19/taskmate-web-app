/** Pure helpers for the Focus timers (unit tested). All times are epoch milliseconds. */
import type { Task } from '@/types/task';

export const DEFAULT_WORK_MINUTES = 25;
export const BREAK_MINUTES = 5;

/** Session length for a task: the task's own focus duration (set in the mobile app) or 25 minutes. */
export function workSecondsFor(task: Pick<Task, 'focusDurationMinutes'> | null | undefined): number {
  const m = task?.focusDurationMinutes;
  return Math.round((typeof m === 'number' && m > 0 ? m : DEFAULT_WORK_MINUTES) * 60);
}

/** Whole seconds left, rounded up so the display never shows 00:00 before the end. */
export function remainingSeconds(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function elapsedSeconds(startedAt: number, accumulatedMs: number, now: number): number {
  return Math.floor((accumulatedMs + Math.max(0, now - startedAt)) / 1000);
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60).toString().padStart(2, '0');
  const sec = (s % 60).toString().padStart(2, '0');
  return h > 0 ? `${h}:${m}:${sec}` : `${m}:${sec}`;
}

/**
 * Is a focus timer on this task *currently running somewhere*? The Flutter app stores
 * focusTimerIsRunning + focusTimerStartTime + focusTimerRemainingSeconds on the task.
 * A flag whose start + remaining time is already in the past is stale (the app was closed
 * mid-session) and is ignored so it can never block the web timer.
 */
export function isTaskTimerLive(task: Pick<Task, 'focusTimerIsRunning' | 'focusTimerStartTime' | 'focusTimerRemainingSeconds'>, now: number = Date.now()): boolean {
  if (!task.focusTimerIsRunning) return false;
  const start = task.focusTimerStartTime ? new Date(task.focusTimerStartTime).getTime() : NaN;
  const rem = task.focusTimerRemainingSeconds ?? 0;
  if (Number.isNaN(start) || rem <= 0) return false;
  return start + rem * 1000 > now;
}

/** Fields written to the task when a web Pomodoro starts / stops (same fields the mobile app uses). */
export function runningFields(durationSeconds: number, now: number) {
  return { focusTimerIsRunning: true, focusTimerStartTime: new Date(now).toISOString(), focusTimerRemainingSeconds: durationSeconds };
}
export const stoppedFields = { focusTimerIsRunning: false, focusTimerStartTime: null as unknown as string, focusTimerRemainingSeconds: 0 };

/** Local, per-browser stats for today (the web has no server-side focus statistics). */
export interface DayStats { date: string; sessions: number; minutes: number }
export const dayKey = (d: Date = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function addSession(stats: DayStats | null, minutes: number, today: string = dayKey()): DayStats {
  const base = stats && stats.date === today ? stats : { date: today, sessions: 0, minutes: 0 };
  return { date: today, sessions: base.sessions + 1, minutes: base.minutes + Math.max(0, Math.round(minutes)) };
}
