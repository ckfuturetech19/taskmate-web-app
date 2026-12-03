import type { StoredRecurrence } from '@/lib/calendarEvents';
import type { Weekday } from '@/lib/calendarEngine';
import { defaultCustomRule } from '@/lib/calendarRecurrence';
import { cn } from '@/lib/utils';

type Freq = StoredRecurrence['freq'];
type EndMode = 'never' | 'on' | 'after';

const UNITS: Array<{ freq: Freq; singular: string; plural: string }> = [
  { freq: 'DAILY', singular: 'day', plural: 'days' },
  { freq: 'WEEKLY', singular: 'week', plural: 'weeks' },
  { freq: 'MONTHLY', singular: 'month', plural: 'months' },
  { freq: 'YEARLY', singular: 'year', plural: 'years' },
];

const DAY_BUTTONS: Array<{ day: Weekday; letter: string; name: string }> = [
  { day: 0, letter: 'S', name: 'Sunday' },
  { day: 1, letter: 'M', name: 'Monday' },
  { day: 2, letter: 'T', name: 'Tuesday' },
  { day: 3, letter: 'W', name: 'Wednesday' },
  { day: 4, letter: 'T', name: 'Thursday' },
  { day: 5, letter: 'F', name: 'Friday' },
  { day: 6, letter: 'S', name: 'Saturday' },
];

const inputCls = 'rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1 text-sm';

const plainDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const clampInt = (raw: string, lo: number, hi: number, fallback: number) => {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && raw !== '' ? Math.min(hi, Math.max(lo, n)) : fallback;
};

/**
 * The editor for a custom event repeat: every N days, weeks, months or years, the weekdays for a weekly
 * rule, and when it ends (never, on a date, or after a number of times). Writes a clean rule each time.
 */
export default function RepeatCustom({ startDate, rule, onChange }: { startDate: string; rule: StoredRecurrence; onChange: (rule: StoredRecurrence) => void }) {
  const interval = rule.interval || 1;
  const endMode: EndMode = rule.count ? 'after' : rule.until ? 'on' : 'never';
  const days: Weekday[] = rule.byDay?.length ? rule.byDay : defaultCustomRule(startDate).byDay ?? [];
  const defaultUntil = (() => {
    const d = new Date(`${startDate}T12:00:00`);
    d.setMonth(d.getMonth() + 1);
    return plainDate(d);
  })();

  const emit = (next: { freq?: Freq; interval?: number; byDay?: Weekday[]; endMode?: EndMode; until?: string; count?: number }) => {
    const freq = next.freq ?? rule.freq;
    const out: StoredRecurrence = { freq, interval: next.interval ?? interval };
    if (freq === 'WEEKLY') out.byDay = next.byDay ?? days;
    const mode = next.endMode ?? endMode;
    if (mode === 'on') {
      const until = next.until ?? rule.until ?? defaultUntil;
      out.until = until;
    }
    if (mode === 'after') out.count = next.count ?? rule.count ?? 10;
    onChange(out);
  };

  const toggleDay = (day: Weekday) => {
    const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
    if (next.length === 0) return; // a weekly rule needs at least one day
    emit({ byDay: [...next].sort((a, b) => a - b) as Weekday[] });
  };

  return (
    <div role="group" aria-label="Custom repeat" className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span>Repeat every</span>
        <input
          type="number"
          min={1}
          max={99}
          aria-label="Repeat every"
          value={interval}
          onChange={(e) => emit({ interval: clampInt(e.target.value, 1, 99, interval) })}
          className={cn(inputCls, 'w-16')}
        />
        <select aria-label="Repeat unit" value={rule.freq} onChange={(e) => emit({ freq: e.target.value as Freq })} className={inputCls}>
          {UNITS.map((u) => (
            <option key={u.freq} value={u.freq}>
              {interval > 1 ? u.plural : u.singular}
            </option>
          ))}
        </select>
      </div>

      {rule.freq === 'WEEKLY' && (
        <div role="group" aria-label="Repeat on" className="flex gap-1">
          {DAY_BUTTONS.map(({ day, letter, name }) => {
            const on = days.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                aria-label={name}
                onClick={() => toggleDay(day)}
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full border text-xs font-medium transition-colors',
                  on ? 'border-transparent bg-[#7B2FBE] text-white' : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]',
                )}
              >
                {letter}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span>Ends</span>
        <select aria-label="Ends" value={endMode} onChange={(e) => emit({ endMode: e.target.value as EndMode })} className={inputCls}>
          <option value="never">Never</option>
          <option value="on">On date</option>
          <option value="after">After</option>
        </select>
        {endMode === 'on' && (
          <input
            type="date"
            aria-label="End date"
            value={rule.until ?? defaultUntil}
            onChange={(e) => {
              if (e.target.value) emit({ until: e.target.value });
            }}
            className={inputCls}
          />
        )}
        {endMode === 'after' && (
          <>
            <input
              type="number"
              min={1}
              max={999}
              aria-label="Number of times"
              value={rule.count ?? 10}
              onChange={(e) => emit({ count: clampInt(e.target.value, 1, 999, rule.count ?? 10) })}
              className={cn(inputCls, 'w-20')}
            />
            <span>times</span>
          </>
        )}
      </div>
    </div>
  );
}
