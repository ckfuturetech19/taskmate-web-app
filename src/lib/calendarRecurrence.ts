/**
 * Repeat presets and summaries for the editor (master prompt, section 4 "Repeat options").
 * The labels follow the chosen start date, e.g. "Weekly on Friday" for a Friday.
 */
import type { StoredRecurrence } from './calendarEvents';
import type { Weekday } from './calendarEngine';

export interface RepeatChoice {
  value: string;
  label: string;
  recurrence: StoredRecurrence | null;
}

function localDate(startDate: string): Date {
  return new Date(`${startDate}T12:00:00`);
}

const weekdayName = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long' });
const monthDay = (d: Date) => d.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });

/** Presets for the start date, plus "Custom" when the current rule is none of them. */
export function repeatOptions(startDate: string, current: StoredRecurrence | null): { value: string; options: RepeatChoice[] } {
  const d = localDate(startDate);
  const wd = d.getDay() as Weekday;
  const presets: RepeatChoice[] = [
    { value: 'none', label: 'Does not repeat', recurrence: null },
    { value: 'daily', label: 'Daily', recurrence: { freq: 'DAILY', interval: 1 } },
    { value: 'weekly', label: `Weekly on ${weekdayName(d)}`, recurrence: { freq: 'WEEKLY', interval: 1, byDay: [wd] } },
    { value: 'monthly', label: `Monthly on day ${d.getDate()}`, recurrence: { freq: 'MONTHLY', interval: 1 } },
    { value: 'yearly', label: `Annually on ${monthDay(d)}`, recurrence: { freq: 'YEARLY', interval: 1 } },
    { value: 'weekdays', label: 'Every weekday (Monday to Friday)', recurrence: { freq: 'WEEKLY', interval: 1, byDay: [1, 2, 3, 4, 5] } },
  ];
  const value = presetValue(current, presets);
  const options = [...presets];
  if (value === 'custom') options.push({ value: 'custom', label: 'Custom…', recurrence: current });
  else options.push({ value: 'custom', label: 'Custom…', recurrence: current ?? { freq: 'WEEKLY', interval: 1, byDay: [wd] } });
  return { value, options };
}

/** The rule a "Custom…" choice starts from: every week on the start day, with no end. */
export function defaultCustomRule(startDate: string): StoredRecurrence {
  const wd = new Date(`${startDate}T12:00:00`).getDay() as Weekday;
  return { freq: 'WEEKLY', interval: 1, byDay: [wd] };
}

function sameRule(a: StoredRecurrence | null, b: StoredRecurrence | null): boolean {
  if (!a || !b) return a === b;
  if (a.freq !== b.freq || (a.interval || 1) !== (b.interval || 1)) return false;
  if (a.count !== b.count || (a.until ?? null) !== (b.until ?? null)) return false;
  const da = [...(a.byDay ?? [])].sort().join(',');
  const db = [...(b.byDay ?? [])].sort().join(',');
  return da === db;
}

function presetValue(current: StoredRecurrence | null, presets: RepeatChoice[]): string {
  if (!current) return 'none';
  const hit = presets.find((p) => p.recurrence && sameRule(p.recurrence, current));
  return hit ? hit.value : 'custom';
}

/** A plain-language summary: "Weekly on Friday", "Every 2 days until 31 Dec 2026". */
export function repeatSummary(startDate: string, rec: StoredRecurrence | null): string {
  if (!rec) return 'Does not repeat';
  const d = localDate(startDate);
  const every = rec.interval > 1 ? `Every ${rec.interval} ` : '';
  let text: string;
  switch (rec.freq) {
    case 'DAILY':
      text = rec.interval > 1 ? `Every ${rec.interval} days` : 'Daily';
      break;
    case 'WEEKLY': {
      const days = (rec.byDay ?? [d.getDay()]).map((n) => new Date(2026, 0, 4 + n).toLocaleDateString(undefined, { weekday: 'long' }));
      if (rec.byDay?.length === 5 && [1, 2, 3, 4, 5].every((n) => rec.byDay?.includes(n as Weekday))) text = 'Every weekday';
      else text = `${every ? `${every}weeks` : 'Weekly'} on ${days.join(', ')}`;
      break;
    }
    case 'MONTHLY':
      text = `${every ? `${every}months` : 'Monthly'} on day ${d.getDate()}`;
      break;
    case 'YEARLY':
      text = `${every ? `${every}years` : 'Annually'} on ${monthDay(d)}`;
      break;
  }
  if (rec.count) return `${text}, ${rec.count} times`;
  if (rec.until) {
    const u = new Date(`${rec.until}T12:00:00`);
    return `${text} until ${u.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }
  return text;
}
