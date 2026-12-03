import { useEffect, useMemo, useRef } from 'react';
import { itemColor, itemsOnDay, timeLabel, type CalendarItem } from '@/lib/calendarItems';
import { useCalendarDisplay } from '@/lib/calendarPrefs';
import { isSameDay } from '@/lib/calendarUtils';

interface ScheduleViewProps {
  days: Date[];
  items: CalendarItem[];
  now: Date;
  canLoadMore: boolean;
  onLoadMore: () => void;
  onOpenItem: (it: CalendarItem) => void;
}

/** Agenda list grouped by date. Loads more days as the list scrolls to its end. */
export default function ScheduleView({ days, items, now, canLoadMore, onLoadMore, onOpenItem }: ScheduleViewProps) {
  const { hour12 } = useCalendarDisplay();
  const sentinel = useRef<HTMLDivElement>(null);

  const groups = useMemo(
    () =>
      days
        .map((day) => ({ day, items: itemsOnDay(items, day) }))
        .filter((g) => g.items.length > 0 || isSameDay(g.day, now)),
    [days, items, now],
  );

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !canLoadMore) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) onLoadMore();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [canLoadMore, onLoadMore, groups.length]);

  return (
    <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)]">
      {groups.length === 0 && (
        <p className="p-6 text-sm text-[var(--text-secondary)]">No events scheduled in this period.</p>
      )}
      <ol className="divide-y divide-[var(--border-default)]">
        {groups.map(({ day, items: dayItems }) => {
          const isToday = isSameDay(day, now);
          const ordered = [...dayItems].sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
          return (
            <li key={day.toISOString()} className="relative flex gap-4 px-4 py-3 sm:gap-6 sm:px-6" data-testid="schedule-day">
              <div className="w-16 shrink-0 text-center sm:w-20">
                <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full text-2xl font-medium ${isToday ? 'bg-[var(--brand-purple)] text-white' : 'text-[var(--text-primary)]'}`}>
                  {day.getDate()}
                </div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">
                  {day.toLocaleDateString(undefined, { month: 'short' })}
                </div>
                <div className="text-xs text-[var(--text-muted)]">{day.toLocaleDateString(undefined, { weekday: 'short' })}</div>
              </div>
              <div className="min-w-0 flex-1">
                {isToday && (
                  <div data-testid="now-line" aria-label={`Now, ${timeLabel(now, hour12)}`} className="relative -mx-2 mb-2 border-t-2 border-red-500">
                    <span className="absolute -left-1 -top-[6px] h-2.5 w-2.5 rounded-full bg-red-500" />
                  </div>
                )}
                {ordered.length === 0 ? (
                  <p className="py-1 text-sm text-[var(--text-secondary)]">No events today.</p>
                ) : (
                  <ul className="space-y-1">
                    {ordered.map((it) => (
                      <li key={it.key}>
                        <button
                          type="button"
                          onClick={() => onOpenItem(it)}
                          className="flex w-full min-w-0 items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)]"
                        >
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: itemColor(it) }} />
                          <span className="w-20 shrink-0 text-xs text-[var(--text-secondary)] sm:w-24">{it.allDay ? 'All day' : timeLabel(it.start, hour12)}</span>
                          <span className={`min-w-0 truncate text-sm text-[var(--text-primary)] ${(it.completed || it.declined) ? 'line-through opacity-60' : ''}`}>{it.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {canLoadMore && (
        <div className="flex flex-col items-center gap-2 p-4">
          <div ref={sentinel} aria-hidden="true" className="h-px w-full" />
          <button type="button" onClick={onLoadMore} className="text-sm font-medium text-[var(--brand-purple)] hover:underline">
            Load more days
          </button>
        </div>
      )}
    </div>
  );
}
