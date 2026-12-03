import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { itemsOnDay, layoutLanes, chipStyle, timeLabel, type CalendarItem } from '@/lib/calendarItems';
import { useCalendarDisplay } from '@/lib/calendarPrefs';
import { addDays, isSameDay, minutesOfDay, startOfDay, toDateInput, zoneLabel } from '@/lib/calendarUtils';
import type { PopupAnchor } from './DayPopup';

const SNAP_MINUTES = 15;
const SNAP_MS = SNAP_MINUTES * 60_000;
/** The shortest drawn length when "short events drawn as 30 minutes" is on. */
const MIN_CHIP_MS = 30 * 60_000;
const FIRST_VISIBLE_HOUR = 7;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DRAG_THRESHOLD_PX = 4;

interface TimeGridProps {
  days: Date[];
  /** Everything to draw, including the draft being edited. */
  items: CalendarItem[];
  now: Date;
  selectedKey?: string | null;
  onOpenItem: (it: CalendarItem, rect: PopupAnchor) => void;
  /** A plain click or a drag on an empty slot. `end` is null for a click (default length). */
  onCreateAt: (start: Date, end: Date | null, rect: PopupAnchor) => void;
  onMoveItem: (it: CalendarItem, start: Date, end: Date) => void;
  onResizeItem: (it: CalendarItem, end: Date) => void;
  onContextItem: (it: CalendarItem, x: number, y: number) => void;
  onOpenDay?: (day: Date) => void;
  /** Marks a task done or not from its round tick, without opening it. */
  onToggleTask?: (it: CalendarItem) => void;
}

type Gesture =
  | { kind: 'create'; startKey: string; startMin: number; curMin: number; top: number; originX: number; originY: number; moved: boolean }
  | { kind: 'move'; item: CalendarItem; grabMs: number; durMs: number; top: number; originX: number; originY: number; moved: boolean; start: Date; end: Date }
  | { kind: 'resize'; item: CalendarItem; top: number; originX: number; originY: number; moved: boolean; end: Date };

function hourLabel(h: number, hour12: boolean | undefined): string {
  if (h === 0) return '';
  if (hour12 === false) return `${String(h).padStart(2, '0')}:00`;
  return new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric', hourCycle: hour12 === undefined ? undefined : 'h12' });
}

/** Wall-clock time on a day key. Date handles minutes past midnight and daylight-saving changes. */
function wallMs(dayKey: string, minutes: number): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(y, m - 1, d, 0, minutes).getTime();
}

const clampMinutes = (m: number) => Math.min(24 * 60 - SNAP_MINUTES, Math.max(0, m));
const snapMinutes = (m: number) => Math.round(m / SNAP_MINUTES) * SNAP_MINUTES;

function columnAt(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-testid="time-column"]');
  return el?.dataset.date ?? null;
}

function anchorAt(x: number, y: number): PopupAnchor {
  return { top: y, bottom: y, left: x, right: x };
}

/**
 * Day, Week and Custom views. Click or drag an empty slot to create; drag an event to move it;
 * drag its bottom edge to resize. Right-click opens the context menu. Escape cancels a drag.
 */
/** The round tick on a task chip. It is its own control, so a press here never opens or drags the chip. */
function TaskTick({ it, onToggle }: { it: CalendarItem; onToggle: (it: CalendarItem) => void }) {
  const done = it.completed;
  return (
    <span
      role="checkbox"
      aria-checked={done}
      aria-label={`${done ? 'Mark not done' : 'Mark done'}: ${it.title}`}
      tabIndex={0}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(it);
      }}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          onToggle(it);
        }
      }}
      className={`float-left mr-1 mt-0.5 h-3 w-3 cursor-pointer rounded-full border-2 border-current ${done ? 'bg-current' : 'bg-transparent'}`}
    />
  );
}

export default function TimeGrid({ days, items, now, selectedKey, onOpenItem, onCreateAt, onMoveItem, onResizeItem, onContextItem, onOpenDay, onToggleTask }: TimeGridProps) {
  const { hourPx, hour12, dimPast, shortEventsAs30, colourSet } = useCalendarDisplay();
  const scroller = useRef<HTMLDivElement>(null);
  const columns = `64px repeat(${days.length}, minmax(0, 1fr))`;
  const gesture = useRef<Gesture | null>(null);
  const suppressClickUntil = useRef(0);
  const [preview, setPreview] = useState<{ key: string; start: Date; end: Date } | null>(null);
  const [createPreview, setCreatePreview] = useState<{ dayKey: string; startMin: number; endMin: number } | null>(null);

  // Pixels to minutes at the current density. The gesture handlers read this through `latest`, so a density change mid-drag stays consistent.
  const minutesFromY = (clientY: number, top: number) => ((clientY - top) / hourPx) * 60;
  // The length drawn for an event: its stored end, or 30 minutes when short events are drawn at 30. Stored times never change.
  const shownEnd = (it: CalendarItem) => (shortEventsAs30 ? Math.max(it.end.getTime(), it.start.getTime() + MIN_CHIP_MS) : it.end.getTime());

  // Window listeners are registered once with stable references; the latest handlers are read through refs.
  const handlers = useRef({ move: (_e: PointerEvent) => {}, up: (_e: PointerEvent) => {}, key: (_e: KeyboardEvent) => {} });
  const latest = useRef({ onCreateAt, onMoveItem, onResizeItem });
  latest.current = { onCreateAt, onMoveItem, onResizeItem };

  const stable = useRef({
    move: (e: PointerEvent) => handlers.current.move(e),
    up: (e: PointerEvent) => handlers.current.up(e),
    key: (e: KeyboardEvent) => handlers.current.key(e),
  }).current;

  const endGesture = () => {
    gesture.current = null;
    window.removeEventListener('pointermove', stable.move);
    window.removeEventListener('pointerup', stable.up);
    window.removeEventListener('keydown', stable.key);
    setPreview(null);
    setCreatePreview(null);
  };

  const onMove = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.originX, e.clientY - g.originY) < DRAG_THRESHOLD_PX) return;
    g.moved = true;
    if (g.kind === 'create') {
      g.curMin = clampMinutes(snapMinutes(minutesFromY(e.clientY, g.top)));
      const from = Math.min(g.startMin, g.curMin);
      const to = Math.max(g.startMin, g.curMin, from + SNAP_MINUTES);
      setCreatePreview({ dayKey: g.startKey, startMin: from, endMin: to });
      return;
    }
    const key = columnAt(e.clientX, e.clientY);
    if (!key) return;
    const pointerMs = wallMs(key, clampMinutes(snapMinutes(minutesFromY(e.clientY, g.top))));
    if (g.kind === 'move') {
      const start = new Date(pointerMs - g.grabMs);
      g.start = start;
      g.end = new Date(start.getTime() + g.durMs);
      setPreview({ key: g.item.key, start: g.start, end: g.end });
      return;
    }
    // Resize: the end follows the pointer and never sits closer than one slice to the start.
    let end = new Date(pointerMs);
    if (end.getTime() <= g.item.start.getTime()) end = new Date(g.item.start.getTime() + SNAP_MS);
    g.end = end;
    setPreview({ key: g.item.key, start: g.item.start, end });
  };

  const onUp = (e: PointerEvent) => {
    const g = gesture.current;
    endGesture();
    if (!g) return;
    if (g.kind === 'create') {
      const from = Math.min(g.startMin, g.curMin);
      const to = Math.max(g.startMin, g.curMin, from + SNAP_MINUTES);
      const start = new Date(wallMs(g.startKey, from));
      // A plain click keeps the default length; a drag uses the dragged span.
      const end = g.moved ? new Date(wallMs(g.startKey, to)) : null;
      suppressClickUntil.current = Date.now() + 350;
      latest.current.onCreateAt(start, end, anchorAt(e.clientX, e.clientY));
      return;
    }
    if (!g.moved) return; // a plain click: the chip's own click opens it
    suppressClickUntil.current = Date.now() + 350;
    if (g.kind === 'move') latest.current.onMoveItem(g.item, g.start, g.end);
    else latest.current.onResizeItem(g.item, g.end);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') endGesture();
  };

  handlers.current = { move: onMove, up: onUp, key: onKey };

  const listen = (g: Gesture) => {
    gesture.current = g;
    window.addEventListener('pointermove', stable.move);
    window.addEventListener('pointerup', stable.up);
    window.addEventListener('keydown', stable.key);
  };

  const beginCreate = (e: ReactPointerEvent<HTMLDivElement>, dayKey: string) => {
    if (e.button !== 0) return;
    const top = e.currentTarget.getBoundingClientRect().top;
    const m = clampMinutes(snapMinutes(minutesFromY(e.clientY, top)));
    listen({ kind: 'create', startKey: dayKey, startMin: m, curMin: m, top, originX: e.clientX, originY: e.clientY, moved: false });
  };

  const beginMove = (e: ReactPointerEvent<HTMLDivElement>, it: CalendarItem) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const column = (e.target as HTMLElement).closest<HTMLElement>('[data-testid="time-column"]');
    const key = columnAt(e.clientX, e.clientY);
    if (!column || !key) return;
    const top = column.getBoundingClientRect().top;
    const pointerMs = wallMs(key, clampMinutes(snapMinutes(minutesFromY(e.clientY, top))));
    listen({
      kind: 'move',
      item: it,
      grabMs: pointerMs - it.start.getTime(),
      durMs: it.end.getTime() - it.start.getTime(),
      top,
      originX: e.clientX,
      originY: e.clientY,
      moved: false,
      start: it.start,
      end: it.end,
    });
  };

  const beginResize = (e: ReactPointerEvent<HTMLDivElement>, it: CalendarItem) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const column = (e.target as HTMLElement).closest<HTMLElement>('[data-testid="time-column"]');
    const top = column?.getBoundingClientRect().top ?? 0;
    listen({ kind: 'resize', item: it, top, originX: e.clientX, originY: e.clientY, moved: false, end: it.end });
  };

  const openChip = (e: ReactMouseEvent<HTMLElement>, it: CalendarItem) => {
    e.stopPropagation();
    if (Date.now() < suppressClickUntil.current) return;
    onOpenItem(it, e.currentTarget.getBoundingClientRect());
  };

  const chipKeys = (e: ReactKeyboardEvent<HTMLDivElement>, it: CalendarItem) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpenItem(it, e.currentTarget.getBoundingClientRect());
    }
  };

  // Stop any gesture when the grid unmounts (for example when the view changes mid-drag).
  useEffect(
    () => () => {
      gesture.current = null;
      window.removeEventListener('pointermove', stable.move);
      window.removeEventListener('pointerup', stable.up);
      window.removeEventListener('keydown', stable.key);
    },
    [stable],
  );

  const displayItems = useMemo(
    () => (preview ? items.map((it) => (it.key === preview.key ? { ...it, start: preview.start, end: preview.end } : it)) : items),
    [items, preview],
  );

  const perDay = useMemo(
    () =>
      days.map((day) => {
        const dayItems = itemsOnDay(displayItems, day);
        const timed = dayItems.filter((it) => !it.allDay);
        // Lanes are laid out on the drawn length, so overlapping short events still sit side by side.
        const layout = layoutLanes(shortEventsAs30 ? timed.map((it) => ({ ...it, end: new Date(shownEnd(it)) })) : timed);
        return {
          day,
          key: toDateInput(day),
          allDay: dayItems.filter((it) => it.allDay),
          timed,
          layout,
        };
      }),
    // shownEnd depends only on shortEventsAs30, which is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, displayItems, shortEventsAs30],
  );

  return (
    <div className="flex min-h-[480px] flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)]">
      <div ref={scroller} className="min-w-0 flex-1 overflow-auto" style={{ maxHeight: 'calc(100vh - 230px)' }}>
        <div className="min-w-[560px]">
          {/* Header row: time zone label and one column per day. */}
          <div className="sticky top-0 z-20 grid border-b border-[var(--border-default)] bg-[var(--bg-card)]" style={{ gridTemplateColumns: columns }}>
            <div className="px-1 pt-2 text-right text-[10px] leading-tight text-[var(--text-muted)]">{zoneLabel(now)}</div>
            {days.map((day) => {
              const isToday = isSameDay(day, now);
              return (
                <div key={day.toISOString()} className="py-2 text-center">
                  <button
                    type="button"
                    onClick={() => onOpenDay?.(day)}
                    aria-label={day.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
                    className="group inline-flex flex-col items-center rounded-lg px-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)]"
                  >
                    <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                    <span
                      className={`mt-0.5 flex h-9 w-9 items-center justify-center rounded-full text-[22px] leading-none ${
                        isToday ? 'bg-[var(--brand-purple)] font-medium text-white' : 'text-[var(--text-primary)] group-hover:bg-[var(--bg-card-hover)]'
                      }`}
                    >
                      {day.getDate()}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* All-day row. */}
          <div className="grid border-b border-[var(--border-default)]" style={{ gridTemplateColumns: columns }}>
            <div className="px-1 py-1.5 text-right text-[10px] text-[var(--text-muted)]">All day</div>
            {perDay.map(({ day, allDay }) => (
              <div key={day.toISOString()} className="min-h-[34px] space-y-1 border-l border-[var(--border-default)] p-1">
                {allDay.map((it) => (
                  <div
                    key={it.key}
                    role="button"
                    tabIndex={0}
                    aria-label={it.title}
                    onClick={(e) => openChip(e, it)}
                    onKeyDown={(e) => chipKeys(e, it)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onContextItem(it, e.clientX, e.clientY);
                    }}
                    style={chipStyle(it, colourSet)}
                    className={`block w-full cursor-pointer truncate rounded px-1.5 py-0.5 text-left text-xs ${
                      it.completed || it.declined ? 'line-through opacity-60' : dimPast && it.end.getTime() < now.getTime() ? 'opacity-50' : ''
                    } ${it.kind === 'draft' ? 'border border-dashed' : ''} ${selectedKey === it.key ? 'ring-2 ring-[var(--brand-purple)]' : ''}`}
                  >
                    {it.kind === 'task' && onToggleTask && <TaskTick it={it} onToggle={onToggleTask} />}
                    {it.title}
                  </div>
                ))}
                <span className="sr-only">{day.toDateString()}</span>
              </div>
            ))}
          </div>

          {/* Hour grid. */}
          <div className="relative grid select-none" style={{ gridTemplateColumns: columns }}>
            <div>
              {HOURS.map((h) => (
                <div key={h} style={{ height: hourPx }} className="relative pr-2 text-right text-[10px] text-[var(--text-muted)]">
                  <span className="absolute -top-2 right-2">{hourLabel(h, hour12)}</span>
                </div>
              ))}
            </div>
            {perDay.map(({ day, key, timed, layout }) => {
              const today = isSameDay(day, now);
              const dayStart = startOfDay(day).getTime();
              const nextDayStart = addDays(startOfDay(day), 1).getTime();
              return (
                <div
                  key={key}
                  role="presentation"
                  data-testid="time-column"
                  data-date={key}
                  onPointerDown={(e) => beginCreate(e, key)}
                  className="relative cursor-crosshair border-l border-[var(--border-default)]"
                  style={{ height: 24 * hourPx }}
                >
                  {HOURS.map((h) => (
                    <div key={h} style={{ top: h * hourPx }} className="pointer-events-none absolute left-0 right-0 border-t border-[var(--border-default)] opacity-60" />
                  ))}
                  {today && (
                    <div
                      data-testid="now-line"
                      aria-label="Current time"
                      style={{ top: minutesOfDay(now) * (hourPx / 60) }}
                      className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-red-500"
                    >
                      <span className="absolute -left-1 -top-[5px] h-2.5 w-2.5 rounded-full bg-red-500" />
                    </div>
                  )}
                  {createPreview && createPreview.dayKey === key && (
                    <div
                      data-testid="create-preview"
                      style={{ top: createPreview.startMin * (hourPx / 60), height: Math.max(22, (createPreview.endMin - createPreview.startMin) * (hourPx / 60) - 2) }}
                      className="pointer-events-none absolute left-1 right-1 z-20 rounded-md border border-dashed border-[var(--brand-purple)] bg-[var(--brand-purple)]/15 px-1.5 py-0.5 text-xs text-[var(--text-primary)]"
                    >
                      (No title)
                    </div>
                  )}
                  {timed.map((it) => {
                    const lane = layout.get(it.key) ?? { lane: 0, lanes: 1 };
                    const s = Math.max(it.start.getTime(), dayStart);
                    const e = Math.min(shownEnd(it), nextDayStart);
                    const top = ((s - dayStart) / 60_000) * (hourPx / 60);
                    const height = Math.max(22, ((e - s) / 60_000) * (hourPx / 60) - 2);
                    const width = 100 / lane.lanes;
                    const short = height <= 34;
                    const movable = it.kind !== 'google';
                    const resizable = it.kind === 'event' || it.kind === 'draft';
                    return (
                      <div
                        key={it.key}
                        role="button"
                        tabIndex={0}
                        aria-label={`${it.title}, ${timeLabel(it.start, hour12)}`}
                        onClick={(ev) => openChip(ev, it)}
                        onKeyDown={(ev) => chipKeys(ev, it)}
                        onPointerDown={(ev) => {
                          if (movable) beginMove(ev, it);
                          else ev.stopPropagation();
                        }}
                        onContextMenu={(ev) => {
                          ev.preventDefault();
                          ev.stopPropagation();
                          onContextItem(it, ev.clientX, ev.clientY);
                        }}
                        style={{ ...chipStyle(it, colourSet), top, height, left: `${lane.lane * width}%`, width: `calc(${width}% - 4px)` }}
                        className={`absolute cursor-pointer overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-left text-xs ${
                          it.completed || it.declined ? 'line-through opacity-60' : dimPast && it.end.getTime() < now.getTime() ? 'opacity-50' : ''
                        } ${it.kind === 'draft' ? 'border border-dashed' : ''} ${selectedKey === it.key ? 'z-10 ring-2 ring-[var(--brand-purple)]' : ''} ${
                          preview?.key === it.key ? 'z-30 shadow-lg' : ''
                        }`}
                      >
                        {it.kind === 'task' && onToggleTask && <TaskTick it={it} onToggle={onToggleTask} />}
                        {short ? (
                          <span className="block truncate font-medium">
                            {timeLabel(it.start, hour12)} {it.title}
                          </span>
                        ) : (
                          <>
                            <span className="block truncate font-medium">{it.title}</span>
                            <span className="block truncate text-[10px] opacity-80">{timeLabel(it.start, hour12)}</span>
                          </>
                        )}
                        {resizable && (
                          <div
                            role="separator"
                            aria-label="Resize event"
                            aria-orientation="horizontal"
                            onPointerDown={(ev) => beginResize(ev, it)}
                            className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
