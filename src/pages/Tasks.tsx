import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, CheckCircle2, Circle, ListChecks, Plus, Repeat, Search, Trash2 } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import TaskEditor from '@/components/tasks/TaskEditor';
import QuickAdd from '@/components/tasks/QuickAdd';
import PendingCapturePanel from '@/components/tasks/PendingCapturePanel';
import UpcomingWeek from '@/components/tasks/UpcomingWeek';
import CreateMenu from '@/components/calendar/CreateMenu';
import Nudge from '@/components/activation/Nudge';
import QuickCreate from '@/components/calendar/QuickCreate';
import type { PopupAnchor } from '@/components/calendar/DayPopup';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTaskLists } from '@/hooks/useTaskLists';
import { defaultStart, newDraft, type EventDraft } from '@/lib/calendarDraft';
import { taskFieldsFromDraft, taskSeedFromDraft, type TaskSeed } from '@/lib/taskDraft';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { EmptyState, ErrorNotice, OfflineNotice, Panel, SkeletonRows, btnPrimary, btnSecondary, formatDue, inputCls, PRIORITY_STYLE } from '@/components/app/kit';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { markLessonLearned } from '@/data/onboardingRepo';
import { useTaskContext } from '@/contexts/TaskContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { toast } from '@/hooks/use-toast';
import { safeIsPast, safeIsToday, safeParseDate } from '@/lib/dateUtils';
import { completionsByDay, dayKey } from '@/lib/productivity';
import { noonOn } from '@/lib/upcomingWeek';
import { cn } from '@/lib/utils';
import type { Task } from '@/types/task';

type Filter = 'all' | 'today' | 'upcoming' | 'overdue' | 'done';

const dueState = (t: Task): 'overdue' | 'today' | 'upcoming' | 'none' => {
  if (!t.dueDate) return 'none';
  const d = safeParseDate(t.dueDate);
  if (!d) return 'none';
  if (safeIsToday(d)) return 'today';
  return safeIsPast(d) ? 'overdue' : 'upcoming';
};

const subtaskProgress = (t: Task) => {
  const total = t.subtasks?.length ?? 0;
  return total ? `${t.subtasks!.filter((s) => s.completed).length}/${total}` : null;
};

/** Original art for "Today is clear": a soft ring with a check mark, in the app's accent colours. */
const ClearedArt = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
    <circle cx="40" cy="40" r="36" className="fill-[#7a54b8]/10 dark:fill-[#b79cff]/10" />
    <circle cx="40" cy="40" r="24" className="fill-[#2f9e97]/15" />
    <path d="M28 41.5l8 8 16-17" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="stroke-[#2f9e97]" />
    <circle cx="66" cy="14" r="3" className="fill-[#7a54b8] dark:fill-[#b79cff]" />
    <circle cx="12" cy="62" r="2" className="fill-[#2f9e97]" />
  </svg>
);

/* -------------------------------------------------------------------- row */

const TaskRow = ({ task, onOpen, onToggle, groupName }: { task: Task; onOpen: () => void; onToggle: () => void; groupName?: string }) => {
  const due = formatDue(task.dueDate);
  const sub = subtaskProgress(task);
  const state = dueState(task);
  const done = !!task.isCompleted;
  return (
    <li className="flex items-center gap-1 border-b border-slate-100 last:border-0 dark:border-white/5">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`${done ? 'Mark incomplete' : 'Mark complete'}: ${task.title}`}
        onClick={onToggle}
        className="ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 hover:text-[#7a54b8]"
      >
        {done ? <CheckCircle2 className="h-5 w-5 text-[#2f9e97]" /> : <Circle className="h-5 w-5" />}
      </button>
      <button type="button" onClick={onOpen} className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2.5 pr-4 text-left">
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-[15px] font-medium', done ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-900 dark:text-slate-100')}>{task.title || 'Untitled task'}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-slate-500 dark:text-slate-400">
            <span className="sr-only">{done ? 'Completed.' : 'Pending.'}</span>
            {due && <span className={cn(!done && state === 'overdue' && 'font-medium text-red-600 dark:text-red-400', !done && state === 'today' && 'font-medium text-[#7a54b8] dark:text-[#b79cff]')}>{!done && state === 'overdue' ? `Overdue · ${due}` : due}</span>}
            {groupName && <span className="rounded bg-slate-100 px-1.5 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">{groupName}</span>}
            {sub && <span>{sub} subtasks</span>}
            {task.recurrenceType && task.recurrenceType !== 'none' && (
              <span className="inline-flex items-center gap-1"><Repeat className="h-3 w-3" aria-hidden="true" />{task.recurrenceType}</span>
            )}
          </span>
        </span>
        {task.priorityLevel && task.priorityLevel !== 'none' && (
          <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize', PRIORITY_STYLE[task.priorityLevel])}>{task.priorityLevel}</span>
        )}
      </button>
    </li>
  );
};

/* ------------------------------------------------------------ detail sheet */

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</dt>
    <dd className="mt-1 text-[15px] text-slate-900 dark:text-slate-100">{children}</dd>
  </div>
);

const TaskDetail = ({ task, onClose, onEdit, onDelete, onToggleSubtask }: {
  task: Task | null; onClose: () => void; onEdit: (t: Task) => void; onDelete: (t: Task) => void; onToggleSubtask: (t: Task, id: string) => void;
}) => (
  <Sheet open={!!task} onOpenChange={(o) => !o && onClose()}>
    <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto border-slate-200 bg-white p-0 dark:border-white/10 dark:bg-[#12121a] sm:max-w-[440px]">
      {task && (
        <>
          <div className="border-b border-slate-200 p-5 pr-12 dark:border-white/10">
            <SheetTitle className="text-lg font-semibold leading-snug tracking-tight text-slate-900 dark:text-white">{task.title || 'Untitled task'}</SheetTitle>
            <SheetDescription className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
              {task.isCompleted ? 'Completed' : 'Pending'}
              {task.priorityLevel && task.priorityLevel !== 'none' ? ` · ${task.priorityLevel} priority` : ''}
            </SheetDescription>
          </div>
          <dl className="flex-1 space-y-5 p-5">
            {formatDue(task.dueDate) && <Field label="Due">{formatDue(task.dueDate)}</Field>}
            {formatDue(task.deadline) && <Field label="Deadline">{formatDue(task.deadline)}</Field>}
            {formatDue(task.reminder) && <Field label="Reminder">{formatDue(task.reminder)}</Field>}
            {task.recurrenceType && task.recurrenceType !== 'none' && <Field label="Repeats"><span className="capitalize">{task.recurrenceType}</span></Field>}
            {task.description && <Field label="Description"><span className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{task.description}</span></Field>}
            {!!task.subtasks?.length && (
              <Field label={`Subtasks (${subtaskProgress(task)})`}>
                <ul className="mt-1 space-y-1">
                  {task.subtasks.map((s) => (
                    <li key={s.id} className="flex items-center gap-2.5 py-1">
                      <button type="button" role="checkbox" aria-checked={s.completed} aria-label={s.title} onClick={() => onToggleSubtask(task, s.id)} className="flex h-6 w-6 items-center justify-center">
                        {s.completed ? <CheckCircle2 className="h-[18px] w-[18px] text-[#2f9e97]" /> : <Circle className="h-[18px] w-[18px] text-slate-400" />}
                      </button>
                      <span className={cn('text-[15px]', s.completed && 'text-slate-400 line-through')}>{s.title}</span>
                    </li>
                  ))}
                </ul>
              </Field>
            )}
          </dl>
          <div className="border-t border-slate-200 p-4 dark:border-white/10">
            <div className="flex gap-2">
              <button type="button" className={cn(btnPrimary, 'flex-1')} onClick={() => onEdit(task)}>Edit task</button>
              <button type="button" className={btnSecondary} onClick={() => onDelete(task)} aria-label="Delete task"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        </>
      )}
    </SheetContent>
  </Sheet>
);

/* -------------------------------------------------------------------- page */

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'done', label: 'Completed' },
];

const Tasks = () => {
  const { tasks, groups, tasksLoading, tasksOffline, tasksError, getPersonalTasks, addTask, updateTask, deleteTask, toggleTaskComplete } = useTaskContext();
  const { entitlement, can, loading: planLoading } = useEntitlement();
  const { user } = useAuth();
  const { gateFor, handleError } = useUpgradeGate();
  const notif = useNotificationPermission();

  const [scope, setScope] = useState<'mine' | 'groups'>('mine');
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  // Starting a search ticks the "Search your tasks" lesson once.
  const searching = q.trim().length > 0;
  useEffect(() => {
    if (searching) markLessonLearned(user?.id ?? '', 'l17');
  }, [searching, user?.id]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ open: boolean; task: Task | null; dueDefault?: string; seed?: TaskSeed }>({ open: false, task: null });
  /** The Create menu's Task popup, open beside the button that was used. */
  const [popup, setPopup] = useState<{ draft: EventDraft; anchor: PopupAnchor | null; saving: boolean; error: string | null } | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const lists = useTaskLists(user?.uid ?? null);
  const [confirmDelete, setConfirmDelete] = useState<Task | null>(null);

  const personal = useMemo(() => (scope === 'mine' ? getPersonalTasks() : tasks.filter((t) => t.groupId)), [scope, getPersonalTasks, tasks]);
  const groupName = (t: Task) => (scope === 'groups' ? groups.find((g) => g.id === t.groupId)?.name : undefined);
  const opened = personal.find((t) => t.id === openId) ?? null;

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, today: 0, upcoming: 0, overdue: 0, done: 0 };
    for (const t of personal) {
      if (t.isCompleted) { c.done++; continue; }
      c.all++;
      const s = dueState(t);
      if (s !== 'none') c[s]++;
    }
    return c;
  }, [personal]);

  const openPersonal = useMemo(() => personal.filter((t) => !t.isCompleted), [personal]);
  const doneToday = useMemo(() => {
    const now = new Date();
    return completionsByDay(personal, now).get(dayKey(now)) ?? 0;
  }, [personal]);
  const firstName = (user?.displayName || '').split(' ')[0];

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return personal.filter((t) => {
      if (needle && !`${t.title} ${t.description ?? ''}`.toLowerCase().includes(needle)) return false;
      if (filter === 'done') return !!t.isCompleted;
      if (t.isCompleted) return false;
      return filter === 'all' || dueState(t) === filter;
    });
  }, [personal, filter, q]);

  const run = async (fn: () => Promise<unknown>, failMsg: string) => {
    try {
      await fn();
    } catch (e) {
      if (!handleError(e)) toast({ title: failMsg, description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    }
  };

  /** Opens the editor. A day from the week strip becomes the due date (at noon, so it stays on that day). */
  const startAdd = (day?: Date) => {
    const d = can('task.create');
    if (!d.allowed) return gateFor('task.create', d);
    setDialog({ open: true, task: null, dueDefault: day ? noonOn(day).toISOString() : undefined });
  };

  /** The Create menu's Task item. The popup starts at the next whole hour, like the Calendar's. */
  const openTaskPopup = (anchor: PopupAnchor | null) => {
    const d = can('task.create');
    if (!d.allowed) return gateFor('task.create', d);
    setPopup({ draft: newDraft(defaultStart(new Date()), { kind: 'task' }), anchor, saving: false, error: null });
  };

  const savePopup = async () => {
    if (!popup) return;
    setPopup((p) => (p ? { ...p, saving: true, error: null } : p));
    try {
      const fields = { ...taskFieldsFromDraft(popup.draft), colorIndex: personal.length % 12 };
      await addTask(fields as Omit<Task, 'id' | 'createdAt' | 'userId' | 'completed'>);
      learnFromTasks([fields]);
      setPopup(null);
    } catch (e) {
      if (handleError(e)) return setPopup(null);
      setPopup((p) => (p ? { ...p, saving: false, error: e instanceof Error ? e.message : 'Could not save the task.' } : p));
    }
  };

  /** "More options" in the popup: the full task editor, started from what the popup holds. */
  const moreFromPopup = () => {
    if (!popup) return;
    const dueDefault = taskFieldsFromDraft(popup.draft).dueDate;
    setPopup(null);
    setDialog({ open: true, task: null, dueDefault, seed: taskSeedFromDraft(popup.draft) });
  };

  // The Calendar's task popup hands "More options" over here with its values; open the editor with them once.
  useEffect(() => {
    const incoming = (location.state as { newTask?: { seed: TaskSeed; dueDefault?: string } } | null)?.newTask;
    if (!incoming) return;
    navigate(location.pathname, { replace: true, state: null });
    const d = can('task.create');
    if (!d.allowed) {
      gateFor('task.create', d);
      return;
    }
    setDialog({ open: true, task: null, dueDefault: incoming.dueDefault, seed: incoming.seed });
  }, [location.state, location.pathname, navigate, can, gateFor]);

  /** Ticks the setup-guide lessons that a saved task teaches: a due date, a priority, a repeat, a list (project). */
  const learnFromTasks = (items: Array<Partial<Task>>) => {
    const uid = user?.id ?? '';
    if (items.some((t) => t.dueDate)) markLessonLearned(uid, 'l10');
    if (items.some((t) => t.priorityLevel && t.priorityLevel !== 'none')) markLessonLearned(uid, 'l11');
    if (items.some((t) => t.recurrenceType && t.recurrenceType !== 'none')) markLessonLearned(uid, 'l13');
    if (items.some((t) => t.listId)) markLessonLearned(uid, 'l05');
  };

  const save = async (data: Partial<Task> & { title: string }) => {
    const editing = dialog.task;
    try {
      if (editing?.id) await updateTask(editing.id, data);
      else await addTask(data as Omit<Task, 'id' | 'createdAt' | 'userId' | 'completed'>);
      learnFromTasks([data]);
      // Close without clearing the task, so the sheet keeps its heading and values while it fades out.
      setDialog((d) => ({ ...d, open: false }));
    } catch (e) {
      if (handleError(e)) return setDialog((d) => ({ ...d, open: false }));
      throw e; // the editor shows the message and keeps what was typed
    }
  };

  const quickAdd = async (items: Array<Partial<Task> & { title: string }>) => {
    try {
      for (const t of items) await addTask(t as Omit<Task, 'id' | 'createdAt' | 'userId' | 'completed'>);
      learnFromTasks(items);
      markLessonLearned(user?.id ?? '', 'l18');
      toast({ title: items.length === 1 ? 'Task added' : `${items.length} tasks added` });
    } catch (e) {
      if (!handleError(e)) toast({ title: 'Could not add the task', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    }
  };

  const sections = filter === 'all' && !q
    ? [
        { key: 'overdue', label: 'Overdue', items: visible.filter((t) => dueState(t) === 'overdue') },
        { key: 'today', label: 'Today', items: visible.filter((t) => dueState(t) === 'today') },
        { key: 'upcoming', label: 'Upcoming', items: visible.filter((t) => dueState(t) === 'upcoming') },
        { key: 'none', label: 'No due date', items: visible.filter((t) => dueState(t) === 'none') },
      ].filter((s) => s.items.length)
    : [{ key: 'flat', label: '', items: visible }];

  // The same Create menu as the Calendar: Event and Appointment schedule open there; Task opens the popup here.
  const addBtn = (
    <CreateMenu
      variant="pill"
      disabled={planLoading}
      onEvent={() => navigate('/calendar', { state: { create: 'event' } })}
      onTask={openTaskPopup}
      onSchedule={() => navigate('/calendar', { state: { create: 'schedule' } })}
    />
  );

  const groupsBtn = <Link to="/groups" className={btnSecondary}>Manage groups</Link>;

  return (
    <AppLayout title="Tasks" actions={scope === 'mine' ? addBtn : groupsBtn}>
      <div className="space-y-4">
        {tasksOffline && <OfflineNotice />}
        <div role="tablist" aria-label="Whose tasks" className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-white/10">
          {(['mine', 'groups'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={scope === k} onClick={() => { setScope(k); setFilter('all'); setOpenId(null); }} className={cn('h-8 rounded-md px-3 text-sm font-medium transition-colors', scope === k ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5')}>{k === 'mine' ? 'My tasks' : 'Group tasks'}</button>
          ))}
        </div>
        {scope === 'mine' && <PendingCapturePanel />}
        {scope === 'mine' && <QuickAdd allowReminder={notif.state === 'granted'} nextColorIndex={personal.length % 12} onAdd={quickAdd} />}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="tablist" aria-label="Filter tasks" className="flex gap-1 overflow-x-auto pb-1 sm:pb-0">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  'flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors',
                  filter === f.id ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-white/5',
                )}
              >
                {f.label}
                <span className={cn('text-xs tabular-nums', filter === f.id ? 'opacity-70' : 'text-slate-400')}>{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <label className="relative sm:w-64">
            <span className="sr-only">Search tasks</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks" className={cn(inputCls, 'pl-9')} />
          </label>
        </div>

        {scope === 'mine' && (filter === 'today' || filter === 'upcoming') && (
          <Nudge
            uid={user?.id ?? null}
            nudgeKey="connect-calendar"
            title="Connect your calendar"
            body="See your Google Calendar events next to your tasks on Today and Upcoming."
            action={<Link to="/calendar" className="text-sm font-medium text-[var(--brand-purple)] hover:underline">Open Calendar</Link>}
          />
        )}
        {scope === 'mine' && filter === 'upcoming' && !tasksLoading && !tasksError && (
          <UpcomingWeek tasks={openPersonal} onAdd={(day) => startAdd(day)} onOpen={(t) => setOpenId(t.id!)} />
        )}

        {tasksError ? (
          <ErrorNotice title="Could not load your tasks" body={tasksError.message || 'Check your connection and reload the page.'} />
        ) : tasksLoading ? (
          <Panel><SkeletonRows rows={5} /></Panel>
        ) : filter === 'today' && !q && personal.length > 0 && visible.length === 0 ? (
          <Panel>
            {doneToday > 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center" data-testid="today-cleared">
                <ClearedArt className="mb-4 h-20 w-20" />
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">Today is clear{firstName ? `, ${firstName}` : ''}</h3>
                <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  You finished {doneToday} {doneToday === 1 ? 'task' : 'tasks'} today. Enjoy the rest of your day.
                </p>
                <button type="button" onClick={() => setFilter('upcoming')} className={cn(btnSecondary, 'mt-5')}>
                  Plan ahead
                </button>
              </div>
            ) : (
              <EmptyState
                icon={CalendarCheck}
                title="Nothing due today"
                body="Tasks due today appear here. Look under Upcoming for what is next."
                action={<button type="button" onClick={() => startAdd(new Date())} className={btnPrimary}><Plus className="h-4 w-4" aria-hidden="true" /> Add task for today</button>}
              />
            )}
          </Panel>
        ) : visible.length === 0 ? (
          <Panel>
            <EmptyState
              icon={ListChecks}
              title={q ? 'No tasks match your search' : personal.length === 0 ? 'No tasks yet' : filter === 'done' ? 'Nothing completed yet' : 'Nothing here'}
              body={q ? 'Try a different word.' : personal.length === 0 ? 'Add your first task, or create one in the Android app. It will appear here instantly.' : 'You are all caught up for this view.'}
              action={personal.length === 0 ? addBtn : undefined}
            />
          </Panel>
        ) : (
          <div className="space-y-5">
            {sections.map((s) => (
              <div key={s.key}>
                {s.label && <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{s.label} <span className="ml-1 font-normal tabular-nums">{s.items.length}</span></h2>}
                <Panel>
                  <ul>
                    {s.items.map((t) => (
                      <TaskRow key={t.id} task={t} groupName={groupName(t)} onOpen={() => setOpenId(t.id!)} onToggle={() => {
                        if (!t.isCompleted) markLessonLearned(user?.id ?? '', 'l09');
                        void run(() => toggleTaskComplete(t.id!), 'Could not update the task');
                      }} />
                    ))}
                  </ul>
                </Panel>
              </div>
            ))}
          </div>
        )}
      </div>

      <TaskDetail
        task={opened}
        onClose={() => setOpenId(null)}
        onEdit={(t) => { setOpenId(null); setDialog({ open: true, task: t }); }}
        onDelete={(t) => setConfirmDelete(t)}
        onToggleSubtask={(t, id) => run(() => updateTask(t.id!, { subtasks: t.subtasks!.map((s) => (s.id === id ? { ...s, completed: !s.completed } : s)) }), 'Could not update the subtask')}
      />

      {popup && (
        <QuickCreate
          draft={popup.draft}
          entry="timed"
          calendars={[]}
          taskLists={lists}
          anchor={popup.anchor}
          saving={popup.saving}
          error={popup.error}
          onChange={(patch) => setPopup((p) => (p ? { ...p, draft: { ...p.draft, ...patch } } : p))}
          onSave={() => void savePopup()}
          onMore={moreFromPopup}
          onClose={() => setPopup(null)}
          onEventTab={() => {
            setPopup(null);
            navigate('/calendar', { state: { create: 'event' } });
          }}
          onAppointment={() => {
            setPopup(null);
            navigate('/calendar', { state: { create: 'schedule' } });
          }}
        />
      )}
      <TaskEditor open={dialog.open} task={dialog.task} nextColorIndex={personal.length % 12} defaultDue={dialog.dueDefault} seed={dialog.seed} isPro={entitlement.isPro} onClose={() => setDialog((d) => ({ ...d, open: false }))} onSave={save} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>"{confirmDelete?.title}" will be removed from the web and the mobile app.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const t = confirmDelete; setConfirmDelete(null); setOpenId(null); if (t?.id) void run(() => deleteTask(t.id!), 'Could not delete the task'); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
};

export default Tasks;
