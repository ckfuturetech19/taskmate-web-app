import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, PanelLeft, Plus, RefreshCw } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useTaskData } from '@/hooks/useTaskData';
import { db } from '@/lib/firebase';
import { createTask, deleteTask, updateTask } from '@/data/repos';
import {
  AUTO_SYNC_AFTER_MS,
  callGoogleFunction,
  fetchGoogleEvents,
  watchGoogleSyncStatus,
  type GoogleMirrorEvent,
  type GoogleSyncStatus,
} from '@/data/googleCalendar';
import EventDialog, { type DialogState, type EventValues } from '@/components/calendar/EventDialog';
import {
  DEFAULT_EVENT_MINUTES,
  addDays,
  formatRangeTitle,
  isSameDay,
  minutesOfDay,
  shiftAnchor,
  startOfDay,
  startOfMonth,
  visibleRange,
  type CalendarView,
} from '@/lib/calendarUtils';
import type { Task } from '@/types/task';

const HOUR_PX = 48;
const SNAP_MINUTES = 15;
const GOOGLE_COLOR = '#1a73e8';
const TASK_COLOR = '#7a54b8';
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 24 }, (_, h) => h);

interface Item {
  key: string;
  kind: 'task' | 'google';
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  completed: boolean;
  task?: Task;
  google?: GoogleMirrorEvent;
}

function buildItems(tasks: Task[], googleEvents: GoogleMirrorEvent[]): Item[] {
  const out: Item[] = [];
  for (const t of tasks) {
    if (!t.dueDate || !t.id) continue;
    const start = new Date(t.dueDate);
    if (Number.isNaN(start.getTime())) continue;
    const minutes = t.durationMinutes ?? DEFAULT_EVENT_MINUTES;
    out.push({
      key: `task:${t.id}`,
      kind: 'task',
      title: t.title || 'Untitled',
      start,
      end: new Date(start.getTime() + minutes * 60_000),
      allDay: false,
      completed: t.isCompleted === true,
      task: t,
    });
  }
  for (const g of googleEvents) {
    out.push({
      key: `google:${g.id}`,
      kind: 'google',
      title: g.title,
      start: new Date(g.startMs),
      end: new Date(g.endMs),
      allDay: g.allDay,
      completed: false,
      google: g,
    });
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Greedy lane assignment so overlapping timed events sit side by side. */
function layoutLanes(items: Item[]): Map<string, { lane: number; lanes: number }> {
  const laneEnds: number[] = [];
  const placed = new Map<string, number>();
  for (const it of items) {
    let lane = laneEnds.findIndex((end) => end <= it.start.getTime());
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = it.end.getTime();
    placed.set(it.key, lane);
  }
  const lanes = Math.max(1, laneEnds.length);
  return new Map([...placed].map(([k, lane]) => [k, { lane, lanes }]));
}

function itemStyle(it: Item, day: Date, layout: { lane: number; lanes: number }) {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();
  const s = Math.max(it.start.getTime(), dayStart);
  const e = Math.min(it.end.getTime(), dayEnd);
  const top = ((s - dayStart) / 60_000) * (HOUR_PX / 60);
  const height = Math.max(22, ((e - s) / 60_000) * (HOUR_PX / 60) - 2);
  const width = 100 / layout.lanes;
  return { top, height, left: `${layout.lane * width}%`, width: `calc(${width}% - 4px)` };
}

function chipClass(it: Item) {
  return `border-l-[3px] text-slate-900 dark:text-white ${it.completed ? 'opacity-60 line-through' : ''}`;
}

function chipStyle(it: Item) {
  const c = it.kind === 'google' ? GOOGLE_COLOR : TASK_COLOR;
  return { background: `${c}2e`, borderLeftColor: c };
}

/** Small month picker in the left panel, like Google's. Clicking a day moves the main view to it. */
const MiniMonth = ({ anchor, onPick }: { anchor: Date; onPick: (d: Date) => void }) => {
  const [shown, setShown] = useState(() => startOfMonth(anchor));
  useEffect(() => setShown(startOfMonth(anchor)), [anchor]);
  const days = visibleRange('month', shown).days;
  const today = new Date();
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-sm font-medium text-slate-800 dark:text-slate-100">
        <span>{shown.toLocaleString(undefined, { month: 'long', year: 'numeric' })}</span>
        <div className="flex">
          <button type="button" aria-label="Previous month" onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() - 1, 1))} className="rounded p-1 hover:bg-slate-200 dark:hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" aria-label="Next month" onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() + 1, 1))} className="rounded p-1 hover:bg-slate-200 dark:hover:bg-white/10"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] text-slate-500">
        {WEEKDAYS.map((w) => <div key={w} className="py-1">{w[0]}</div>)}
        {days.map((d) => {
          const inMonth = d.getMonth() === shown.getMonth();
          const selected = isSameDay(d, anchor);
          const isToday = isSameDay(d, today);
          return (
            <button
              key={d.toISOString()}
              type="button"
              onClick={() => onPick(d)}
              className={`m-px h-7 rounded-full text-xs ${selected ? 'bg-[#7a54b8] font-semibold text-white' : isToday ? 'font-semibold text-[#7a54b8]' : inMonth ? 'text-slate-800 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-white/10' : 'text-slate-400'}`}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const CalendarPage = () => {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { tasks, isLoading } = useTaskData(uid);

  const [view, setView] = useState<CalendarView>('week');
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const range = useMemo(() => visibleRange(view, anchor), [view, anchor]);
  const rangeStartMs = range.start.getTime();
  const rangeEndMs = range.end.getTime();

  const [googleEvents, setGoogleEvents] = useState<GoogleMirrorEvent[]>([]);
  const [status, setStatus] = useState<GoogleSyncStatus | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showTasks, setShowTasks] = useState(true);
  const [showGoogle, setShowGoogle] = useState(true);
  const [showPanel, setShowPanel] = useState(true);
  const autoSynced = useRef(false);

  useEffect(() => {
    if (!uid) return;
    return watchGoogleSyncStatus(uid, setStatus);
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    fetchGoogleEvents(uid, new Date(rangeStartMs), new Date(rangeEndMs))
      .then((ev) => !cancelled && setGoogleEvents(ev))
      .catch(() => !cancelled && setGoogleEvents([]));
    return () => {
      cancelled = true;
    };
  }, [uid, rangeStartMs, rangeEndMs, refreshKey]);

  const runSync = useCallback(async (quiet: boolean) => {
    setSyncing(true);
    try {
      await callGoogleFunction('syncGoogleCalendar');
      setRefreshKey((k) => k + 1);
      if (!quiet) setNotice('Google Calendar synced.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Google Calendar sync failed. Try again.');
    } finally {
      setSyncing(false);
    }
  }, []);

  // Sync once when the calendar opens, if connected and the last sync is stale.
  useEffect(() => {
    if (!status || autoSynced.current) return;
    autoSynced.current = true;
    if (!status.connected) return;
    const last = status.lastSyncedAt ? new Date(status.lastSyncedAt).getTime() : 0;
    if (Date.now() - last > AUTO_SYNC_AFTER_MS) void runSync(true);
  }, [status, runSync]);

  const afterChange = () => {
    if (status?.connected) void runSync(true);
  };

  const items = useMemo(
    () => buildItems(showTasks ? tasks : [], showGoogle ? googleEvents : []),
    [tasks, googleEvents, showTasks, showGoogle],
  );
  const itemsByDay = useMemo(
    () =>
      range.days.map((day) => {
        const dayItems = items.filter((it) => it.start < addDays(day, 1) && it.end > day);
        return { day, allDay: dayItems.filter((it) => it.allDay), timed: dayItems.filter((it) => !it.allDay) };
      }),
    [items, range.days],
  );

  const openCreateAt = (start: Date) => setDialog({ mode: 'create', start });

  const handleSave = async (values: EventValues, existing?: Task) => {
    if (!uid) throw new Error('Sign in again to save events.');
    const ctx = { db, uid };
    const payload = {
      title: values.title,
      description: values.description,
      dueDate: values.start.toISOString(),
      durationMinutes: values.durationMinutes,
    };
    if (existing?.id) {
      await updateTask(ctx, existing.id, payload);
    } else {
      await createTask(ctx, { ...payload, isCompleted: false, isRecurring: false, recurrenceType: 'none', priorityLevel: 'none' });
    }
    afterChange();
  };

  const handleDelete = async (task: Task) => {
    if (!uid || !task.id) return;
    await deleteTask({ db, uid }, task.id);
    afterChange();
  };

  const handleToggle = async (task: Task) => {
    if (!uid || !task.id) return;
    await updateTask({ db, uid }, task.id, { isCompleted: !task.isCompleted });
  };

  const openItem = (it: Item) => {
    if (it.kind === 'task' && it.task) setDialog({ mode: 'task', task: it.task });
    if (it.kind === 'google' && it.google) setDialog({ mode: 'google', event: it.google });
  };

  /** Click on an empty time slot: start time snapped to 15 minutes. */
  const handleColumnClick = (day: Date, e: ReactMouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const minutes = Math.round(((e.clientY - rect.top) * 60) / HOUR_PX / SNAP_MINUTES) * SNAP_MINUTES;
    openCreateAt(new Date(startOfDay(day).getTime() + minutes * 60_000));
  };

  const now = new Date();
  const connected = status?.connected === true;

  return (
    <AppLayout title="Calendar" fullBleed>
    <div className="flex min-h-[calc(100vh-57px)]">
      <aside className={`${showPanel ? 'hidden w-60 md:block' : 'hidden'} shrink-0 space-y-6 border-r border-slate-200 p-4 dark:border-white/10`}>
        <Button className="w-full justify-start gap-2 rounded-full shadow-sm" onClick={() => openCreateAt(defaultStart(anchor))}>
          <Plus className="h-4 w-4" /> New event
        </Button>
        <MiniMonth anchor={anchor} onPick={(d) => setAnchor(startOfDay(d))} />
        <div className="space-y-1">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">My calendars</p>
          <label className="flex cursor-pointer items-center gap-2 py-1 text-sm text-slate-800 dark:text-slate-100">
            <input type="checkbox" checked={showTasks} onChange={(e) => setShowTasks(e.target.checked)} className="h-4 w-4 accent-[#7a54b8]" />
            <span className="h-3 w-3 rounded-sm" style={{ background: TASK_COLOR }} /> TaskMate tasks
          </label>
          <label className="flex cursor-pointer items-center gap-2 py-1 text-sm text-slate-800 dark:text-slate-100">
            <input type="checkbox" checked={showGoogle} onChange={(e) => setShowGoogle(e.target.checked)} className="h-4 w-4 accent-[#1a73e8]" />
            <span className="h-3 w-3 rounded-sm" style={{ background: GOOGLE_COLOR }} /> Google Calendar
          </label>
        </div>
      </aside>
      <div className="min-w-0 flex-1 space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="icon" aria-label={showPanel ? 'Hide side panel' : 'Show side panel'} onClick={() => setShowPanel((v) => !v)}><PanelLeft className="h-5 w-5" /></Button>
        <Button variant="outline" size="sm" onClick={() => setAnchor(startOfDay(new Date()))}>Today</Button>
        <Button variant="ghost" size="icon" aria-label="Previous" onClick={() => setAnchor((a) => shiftAnchor(view, a, -1))}><ChevronLeft className="h-5 w-5" /></Button>
        <Button variant="ghost" size="icon" aria-label="Next" onClick={() => setAnchor((a) => shiftAnchor(view, a, 1))}><ChevronRight className="h-5 w-5" /></Button>
        <h2 className="min-w-0 flex-1 truncate text-[18px] font-semibold text-slate-900 dark:text-white">{formatRangeTitle(view, anchor)}</h2>
        <div role="group" aria-label="Calendar view" className="inline-flex rounded-lg border border-slate-300 p-0.5 dark:border-white/15">
          {(['day', 'week', 'month'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1 text-sm capitalize ${view === v ? 'bg-[#7a54b8] text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              {v}
            </button>
          ))}
        </div>
        {connected ? (
          <Button variant="outline" size="sm" onClick={() => void runSync(false)} disabled={syncing}>
            <RefreshCw className={`mr-1.5 h-4 w-4 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? 'Syncing…' : 'Sync'}
          </Button>
        ) : (
          <Link to="/settings" className="text-sm font-medium text-[#7a54b8] underline">Connect Google Calendar</Link>
        )}
      </div>

      {notice && <p role="status" className="text-sm text-[var(--text-secondary)]">{notice}</p>}
      {status?.lastSyncError && <p className="text-sm text-red-500">{status.lastSyncError}</p>}

      {isLoading ? (
        <p className="text-sm text-[var(--text-secondary)]">Loading your calendar…</p>
      ) : view === 'month' ? (
        <div className="overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)]">
          <div className="grid grid-cols-7 border-b border-[var(--border-default)] text-center text-xs font-medium text-[var(--text-secondary)]">
            {WEEKDAYS.map((w) => <div key={w} className="py-2">{w}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {itemsByDay.map(({ day, allDay, timed }) => {
              const all = [...allDay, ...timed];
              const inMonth = day.getMonth() === anchor.getMonth();
              const isToday = isSameDay(day, now);
              return (
                <div
                  key={day.toISOString()}
                  onClick={() => openCreateAt(new Date(startOfDay(day).getTime() + 9 * 3600_000))}
                  className={`min-h-[110px] cursor-pointer border-b border-r border-[var(--border-default)] p-1.5 ${inMonth ? '' : 'opacity-45'}`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAnchor(day);
                      setView('day');
                    }}
                    className={`mb-1 flex h-7 w-7 items-center justify-center rounded-full text-sm ${isToday ? 'bg-[var(--accent)] font-semibold text-white' : 'text-[var(--text-primary)]'}`}
                  >
                    {day.getDate()}
                  </button>
                  <div className="space-y-1">
                    {all.slice(0, 3).map((it) => (
                      <button
                        key={it.key}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openItem(it);
                        }}
                        style={chipStyle(it)}
                        className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-xs ${chipClass(it)}`}
                      >
                        {it.allDay ? '' : `${it.start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} `}
                        {it.title}
                      </button>
                    ))}
                    {all.length > 3 && <p className="px-1 text-xs text-[var(--text-secondary)]">+{all.length - 3} more</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="overflow-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)]">
          <div className="min-w-[640px]">
            <div className="grid border-b border-[var(--border-default)]" style={{ gridTemplateColumns: `56px repeat(${range.days.length}, minmax(0,1fr))` }}>
              <div />
              {range.days.map((day) => (
                <div key={day.toISOString()} className="py-2 text-center">
                  <div className="text-xs text-[var(--text-secondary)]">{WEEKDAYS[day.getDay()]}</div>
                  <div className={`mx-auto mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-base ${isSameDay(day, now) ? 'bg-[var(--accent)] font-semibold text-white' : 'text-[var(--text-primary)]'}`}>
                    {day.getDate()}
                  </div>
                </div>
              ))}
            </div>
            <div className="grid border-b border-[var(--border-default)]" style={{ gridTemplateColumns: `56px repeat(${range.days.length}, minmax(0,1fr))` }}>
              <div className="px-1 py-1 text-[10px] text-[var(--text-secondary)]">all day</div>
              {itemsByDay.map(({ day, allDay }) => (
                <div key={day.toISOString()} className="space-y-1 border-l border-[var(--border-default)] p-1">
                  {allDay.map((it) => (
                    <button key={it.key} type="button" onClick={() => openItem(it)} style={chipStyle(it)} className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-xs ${chipClass(it)}`}>
                      {it.title}
                    </button>
                  ))}
                  <span className="sr-only">{day.toDateString()}</span>
                </div>
              ))}
            </div>
            <div className="relative grid" style={{ gridTemplateColumns: `56px repeat(${range.days.length}, minmax(0,1fr))` }}>
              <div>
                {HOURS.map((h) => (
                  <div key={h} style={{ height: HOUR_PX }} className="pr-2 text-right text-[11px] text-[var(--text-secondary)]">
                    {h === 0 ? '' : new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })}
                  </div>
                ))}
              </div>
              {itemsByDay.map(({ day, timed }) => {
                const layout = layoutLanes(timed);
                return (
                  <div
                    key={day.toISOString()}
                    onClick={(e) => handleColumnClick(day, e)}
                    className="relative cursor-pointer border-l border-[var(--border-default)]"
                    style={{ height: 24 * HOUR_PX }}
                  >
                    {HOURS.map((h) => (
                      <div key={h} style={{ top: h * HOUR_PX }} className="pointer-events-none absolute left-0 right-0 border-t border-[var(--border-default)]/60" />
                    ))}
                    {isSameDay(day, now) && (
                      <div style={{ top: minutesOfDay(now) * (HOUR_PX / 60) }} className="pointer-events-none absolute left-0 right-0 z-10 border-t-2 border-red-500" />
                    )}
                    {timed.map((it) => {
                      const s = itemStyle(it, day, layout.get(it.key) ?? { lane: 0, lanes: 1 });
                      return (
                        <button
                          key={it.key}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openItem(it);
                          }}
                          style={{ ...chipStyle(it), top: s.top, height: s.height, left: s.left, width: s.width }}
                          className={`absolute overflow-hidden rounded-md px-1.5 py-0.5 text-left text-xs ${chipClass(it)}`}
                        >
                          {s.height > 34 ? (
                            <>
                              <span className="block truncate font-medium">{it.title}</span>
                              <span className="block truncate text-[10px] text-slate-600 dark:text-slate-300">
                                {it.start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                              </span>
                            </>
                          ) : (
                            <span className="block truncate font-medium">
                              {it.start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} {it.title}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <p className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
        <CalendarDays className="h-3.5 w-3.5" />
        Blue events come from Google Calendar. Purple events are TaskMate tasks and sync to Google when connected.
      </p>

      <EventDialog
        state={dialog}
        onClose={() => setDialog(null)}
        onSave={handleSave}
        onDelete={handleDelete}
        onToggleComplete={handleToggle}
      />
      </div>
    </div>
    </AppLayout>
  );
};

/** Next whole hour on the anchor day, or the current hour when the anchor is today. */
function defaultStart(anchor: Date): Date {
  const now = new Date();
  const base = isSameDay(anchor, now) ? now : new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 9, 0);
  base.setMinutes(0, 0, 0);
  return isSameDay(anchor, now) ? new Date(base.getTime() + 3600_000) : base;
}

export default CalendarPage;
