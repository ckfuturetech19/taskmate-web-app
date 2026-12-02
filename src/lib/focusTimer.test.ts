import { describe, expect, it } from 'vitest';
import { addSession, elapsedSeconds, formatClock, isTaskTimerLive, remainingSeconds, workSecondsFor } from './focusTimer';

describe('focus timer helpers', () => {
  it('uses the task focus duration, else 25 minutes', () => {
    expect(workSecondsFor({ focusDurationMinutes: 50 })).toBe(3000);
    expect(workSecondsFor({ focusDurationMinutes: 0 })).toBe(1500);
    expect(workSecondsFor({})).toBe(1500);
    expect(workSecondsFor(null)).toBe(1500);
  });
  it('counts down from timestamps, not ticks (no drift when the tab is throttled)', () => {
    const end = 1_000_000 + 25 * 60_000;
    expect(remainingSeconds(end, 1_000_000)).toBe(1500);
    expect(remainingSeconds(end, 1_000_000 + 10 * 60_000 + 400)).toBe(900); // 14:59.6 left, rounded up
    expect(remainingSeconds(end, end + 5000)).toBe(0);
  });
  it('stopwatch elapsed includes time accumulated before a pause', () => {
    expect(elapsedSeconds(10_000, 5_000, 17_500)).toBe(12);
  });
  it('formats mm:ss and h:mm:ss', () => {
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(3725)).toBe('1:02:05');
    expect(formatClock(-3)).toBe('00:00');
  });
  it('detects a timer running on the phone, ignoring stale flags', () => {
    const now = Date.parse('2026-12-02T10:00:00Z');
    const fresh = { focusTimerIsRunning: true, focusTimerStartTime: '2026-12-02T09:50:00Z', focusTimerRemainingSeconds: 1500 };
    const stale = { focusTimerIsRunning: true, focusTimerStartTime: '2026-12-02T08:00:00Z', focusTimerRemainingSeconds: 1500 };
    expect(isTaskTimerLive(fresh, now)).toBe(true);
    expect(isTaskTimerLive(stale, now)).toBe(false);
    expect(isTaskTimerLive({ focusTimerIsRunning: false }, now)).toBe(false);
    expect(isTaskTimerLive({ focusTimerIsRunning: true }, now)).toBe(false);
  });
  it('accumulates today and resets on a new day', () => {
    const a = addSession(null, 25, '2026-12-02');
    const b = addSession(a, 25, '2026-12-02');
    expect(b).toEqual({ date: '2026-12-02', sessions: 2, minutes: 50 });
    expect(addSession(b, 10, '2026-12-03')).toEqual({ date: '2026-12-03', sessions: 1, minutes: 10 });
  });
});
