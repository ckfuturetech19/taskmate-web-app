/**
 * In-app reminders: while the calendar is open, a reminder on one of the user's own events shows as a
 * toast when it comes due. Reminders that come due while the app is closed need the server (not built),
 * and email reminders need the mail service (not connected), so only "notification" reminders show here.
 */
import { useEffect, useRef } from 'react';
import { toast } from '@/components/ui/sonner';
import type { Occurrence } from './calendarEvents';
import { timeLabel } from './calendarItems';

const STORAGE_KEY = 'taskmate.calendar.reminded.v1';
/** A reminder is shown only if it came due this recently; older ones are recorded silently. */
export const REMINDER_LOOKBACK_MS = 10 * 60_000;
const MAX_REMEMBERED = 500;
const TICK_MS = 30_000;

export interface ReminderAlert {
  id: string;
  title: string;
  start: Date;
}

/**
 * Which reminders are due at `now`. `fired` holds the reminder ids already handled, so each one shows
 * once. Returns the new set of handled ids.
 */
export function dueReminderAlerts(occurrences: Occurrence[], now: number, fired: ReadonlySet<string>): { alerts: ReminderAlert[]; fired: Set<string> } {
  const alerts: ReminderAlert[] = [];
  const next = new Set(fired);
  for (const occ of occurrences) {
    if (occ.event.access && occ.event.access !== 'owner') continue;
    const start = occ.start.getTime();
    if (start <= now) continue;
    for (const r of occ.event.reminders) {
      if (r.method !== 'notification') continue;
      const id = `${occ.event.id}|${occ.originalDate}|${r.minutes}`;
      if (next.has(id)) continue;
      const due = start - r.minutes * 60_000;
      if (due > now) continue;
      next.add(id);
      if (now - due <= REMINDER_LOOKBACK_MS) alerts.push({ id, title: occ.title, start: occ.start });
    }
  }
  return { alerts, fired: next };
}

function loadFired(): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function saveFired(fired: Set<string>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...fired].slice(-MAX_REMEMBERED)));
  } catch {
    // Storage can be full or blocked. The worst case is a repeated reminder.
  }
}

/** Shows due reminders for the signed-in user's events every 30 seconds while the calendar is open. */
export function useReminderAlerts(occurrences: Occurrence[], enabled: boolean): void {
  const latest = useRef(occurrences);
  latest.current = occurrences;

  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      const before = loadFired();
      const { alerts, fired } = dueReminderAlerts(latest.current, Date.now(), before);
      if (fired.size !== before.size) saveFired(fired);
      for (const a of alerts) toast(a.title || '(No title)', { description: `Starts at ${timeLabel(a.start)}` });
    };
    tick();
    const id = window.setInterval(tick, TICK_MS);
    return () => window.clearInterval(id);
  }, [enabled]);
}
