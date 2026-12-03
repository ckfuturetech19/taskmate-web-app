import { useMemo, type MouseEvent as ReactMouseEvent } from 'react';
import { chipStyle, itemColor, itemsOnDay, timeLabel, type CalendarItem } from '@/lib/calendarItems';
import { useCalendarDisplay } from '@/lib/calendarPrefs';
import { isSameDay, isSameMonth, weekNumber, weekdayHeaders } from '@/lib/calendarUtils';
import type { PopupAnchor } from './DayPopup';

const MAX_CHIPS = 3;

interface MonthViewProps {
  days: Date[];
  anchor: Date;
  items: CalendarItem[];
  now: Date;
  showWeekends: boolean;
  selectedKey?: string | null;
  onOpenItem: (it: CalendarItem, rect: PopupAnchor) => void;
  onOpenDay: (day: Date) => void;
  /** A click on an empty part of a day: starts an all-day event on that day. */
  onCellClick: (day: Date, rect: PopupAnchor) => void;
  onMore: (day: Date, rect: PopupAnchor) => void;
  onContextItem?: (it: CalendarItem, x: number, y: number) => void;
}

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

function cellLabel(d: Date): string {
  return d.getDate() === 1 ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : String(d.getDate());
}

/** Month view: week rows of day cells with event chips and a "+N more" overflow. */
export default function MonthView({ days, anchor, items, now, showWeekends, selectedKey, onOpenItem, onOpenDay, onCellClick, onMore, onContextItem }: MonthViewProps) {
  const { weekStart, weekNumbers, dimPast, colourSet, hour12 } = useCalendarDisplay();
  const columns = showWeekends ? 7 : 5;
  const gridColumns = `${weekNumbers ? '2rem ' : ''}repeat(${columns}, minmax(0, 1fr))`;

  // Weekday names from the chosen first day. Weekends are hidden by weekday, not by column.
  const headers = useMemo(() => {
    const names = weekdayHeaders(weekStart);
    return names
      .map((name, i) => ({ name, weekday: (weekStart + i) % 7 }))
      .filter((h) => showWeekends || (h.weekday !== 0 && h.weekday !== 6));
  }, [weekStart, showWeekends]);

  // Six or so week rows; each row lists its days in order.
  const weeks = useMemo(() => {
    const out: Date[][] = [];
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
    return out;
  }, [days]);

  const itemsByDay = useMemo(() => new Map(days.map((d) => [d.toISOString(), itemsOnDay(items, d)])), [days, items]);

  const rectOf = (e: ReactMouseEvent<HTMLElement>): PopupAnchor => {
    const r = e.currentTarget.getBoundingClientRect();
    return { top: r.top, left: r.left, bottom: r.bottom, right: r.right };
  };

  const openMore = (day: Date, e: ReactMouseEvent<HTMLElement>) => {
    e.stopPropagation();
    onMore(day, rectOf(e));
  };

  const faded = (it: CalendarItem) => (it.completed || it.declined ? 'line-through opacity-60' : dimPast && it.end.getTime() < now.getTime() ? 'opacity-50' : '');

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)]">
      <div className="grid border-b border-[var(--border-default)]" style={{ gridTemplateColumns: gridColumns }}>
        {weekNumbers && <div aria-hidden="true" />}
        {headers.map((h) => (
          <div key={h.weekday} className="py-2 text-center text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">
            {h.name}
          </div>
        ))}
      </div>
      <div className="grid" style={{ gridTemplateColumns: gridColumns }}>
        {weeks.map((week) => (
          <div key={week[0].toISOString()} className="contents">
            {weekNumbers && (
              <div aria-label={`Week ${weekNumber(week[0], weekStart)}`} className="border-b border-r border-[var(--border-default)] pt-2 text-center text-[10px] text-[var(--text-muted)]">
                {weekNumber(week[0], weekStart)}
              </div>
            )}
            {week
              .filter((day) => showWeekends || !isWeekend(day))
              .map((day) => {
                const dayItems = itemsByDay.get(day.toISOString()) ?? [];
                const inMonth = isSameMonth(day, anchor);
                const isToday = isSameDay(day, now);
                const allDay = dayItems.filter((it) => it.allDay);
                const timed = dayItems.filter((it) => !it.allDay);
                const ordered = [...allDay, ...timed];
                const hidden = ordered.length - MAX_CHIPS;
                return (
                  <div
                    key={day.toISOString()}
                    data-testid="month-cell"
                    onClick={(e) => {
                      // Clicks on an event or the date button do their own thing; anything else starts an event.
                      if (!(e.target as HTMLElement).closest('button')) onCellClick(day, rectOf(e));
                    }}
                    className={`min-h-[104px] cursor-pointer border-b border-r border-[var(--border-default)] p-1.5 hover:bg-[var(--bg-card-hover)] ${inMonth ? '' : 'bg-[var(--bg-base)]/40'}`}
                  >
                    <button
                      type="button"
                      aria-label={day.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDay(day);
                      }}
                      className={`mb-1 inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs ${
                        isToday ? 'bg-[var(--brand-purple)] font-semibold text-white' : inMonth ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {cellLabel(day)}
                    </button>
                    <div className="space-y-0.5">
                      {ordered.slice(0, MAX_CHIPS).map((it) =>
                        it.allDay ? (
                          <button
                            key={it.key}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenItem(it, rectOf(e));
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              onContextItem?.(it, e.clientX, e.clientY);
                            }}
                            style={chipStyle(it, colourSet)}
                            className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-xs ${faded(it)} ${
                              it.kind === 'draft' ? 'border border-dashed' : ''
                            } ${selectedKey === it.key ? 'ring-2 ring-[var(--brand-purple)]' : ''}`}
                          >
                            {it.title}
                          </button>
                        ) : (
                          <button
                            key={it.key}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenItem(it, rectOf(e));
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              onContextItem?.(it, e.clientX, e.clientY);
                            }}
                            className={`flex w-full min-w-0 items-center gap-1 rounded px-1 py-0.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] ${faded(it)} ${
                              selectedKey === it.key ? 'ring-2 ring-[var(--brand-purple)]' : ''
                            }`}
                          >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: itemColor(it) }} />
                            <span className="shrink-0 text-[var(--text-secondary)]">{timeLabel(it.start, hour12)}</span>
                            <span className="min-w-0 truncate">{it.title}</span>
                          </button>
                        ),
                      )}
                      {hidden > 0 && (
                        <button type="button" onClick={(e) => openMore(day, e)} className="px-1.5 text-xs font-medium text-[var(--brand-purple)] hover:underline">
                          +{hidden} more
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}
