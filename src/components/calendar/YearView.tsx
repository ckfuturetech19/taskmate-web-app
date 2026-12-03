import { useMemo, type MouseEvent as ReactMouseEvent } from 'react';
import { itemColor, type CalendarItem } from '@/lib/calendarItems';
import { addDays, isSameDay, startOfDay, startOfMonth, startOfWeek, weekdayHeaders } from '@/lib/calendarUtils';
import { useCalendarDisplay } from '@/lib/calendarPrefs';
import type { PopupAnchor } from './DayPopup';

interface YearViewProps {
  year: number;
  items: CalendarItem[];
  now: Date;
  selected: Date;
  onDayClick: (day: Date, rect: PopupAnchor) => void;
  onMonthClick: (month: Date) => void;
}

interface DayMark {
  count: number;
  color: string;
}

/** Twelve mini months. Days with events carry a dot; clicking a day opens a small popup. */
export default function YearView({ year, items, now, selected, onDayClick, onMonthClick }: YearViewProps) {
  const { weekStart } = useCalendarDisplay();
  const months = useMemo(() => Array.from({ length: 12 }, (_, m) => new Date(year, m, 1)), [year]);
  const headers = useMemo(() => weekdayHeaders(weekStart), [weekStart]);

  // Count events per local day once, so the twelve months render without re-scanning every item per cell.
  const marks = useMemo(() => {
    const out = new Map<number, DayMark>();
    const yearStart = new Date(year, 0, 1).getTime();
    const yearEnd = new Date(year + 1, 0, 1).getTime();
    for (const it of items) {
      if (it.end.getTime() <= yearStart || it.start.getTime() >= yearEnd) continue;
      const last = Math.min(it.end.getTime(), yearEnd);
      let d = startOfDay(new Date(Math.max(it.start.getTime(), yearStart)));
      while (d.getTime() < last) {
        const prev = out.get(d.getTime());
        out.set(d.getTime(), { count: (prev?.count ?? 0) + 1, color: prev?.color ?? itemColor(it) });
        d = addDays(d, 1);
      }
    }
    return out;
  }, [items, year]);

  const handleDay = (day: Date, e: ReactMouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onDayClick(day, { top: r.top, left: r.left, bottom: r.bottom, right: r.right });
  };

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
      {months.map((month) => {
        const first = startOfWeek(startOfMonth(month), weekStart);
        const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
        const monthName = month.toLocaleString(undefined, { month: 'long', year: 'numeric' });
        return (
          <section key={month.getMonth()} aria-label={monthName} className="rounded-2xl p-2">
            <button
              type="button"
              onClick={() => onMonthClick(month)}
              className="mb-2 px-1 text-left text-base font-semibold text-[var(--text-primary)] hover:text-[var(--brand-purple)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)]"
            >
              {month.toLocaleString(undefined, { month: 'long' })}
            </button>
            <div className="grid grid-cols-7 text-center text-[10px] text-[var(--text-muted)]">
              {headers.map((h, i) => (
                <div key={i} className="py-0.5">
                  {h}
                </div>
              ))}
              {cells.map((d) => {
                if (d.getMonth() !== month.getMonth()) return <div key={d.toISOString()} />;
                const isToday = isSameDay(d, now);
                const isSelected = isSameDay(d, selected);
                const mark = marks.get(d.getTime());
                return (
                  <button
                    key={d.toISOString()}
                    type="button"
                    aria-label={`${d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}${mark ? ', has events' : ''}`}
                    aria-current={isToday ? 'date' : undefined}
                    onClick={(e) => handleDay(d, e)}
                    className={`relative m-px flex h-7 items-center justify-center rounded-full text-[11px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)] ${
                      isToday ? 'bg-[var(--brand-purple)] font-semibold text-white' : 'text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
                    } ${isSelected && !isToday ? 'ring-2 ring-inset ring-[var(--brand-purple)]' : ''}`}
                  >
                    {d.getDate()}
                    {mark && !isToday && <span className="absolute bottom-0.5 h-1 w-1 rounded-full" style={{ background: mark.color }} />}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
