import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckSquare, FileText, Target } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { EmptyState, OfflineNotice, Panel, PanelHeader, SkeletonRows, formatDue, PRIORITY_STYLE } from '@/components/app/kit';
import { useAuth } from '@/contexts/AuthContext';
import { useTaskContext } from '@/contexts/TaskContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useMilestones, useNotes } from '@/hooks/useLiveData';
import { milestoneProgress } from '@/data/model';
import { FREE_LIMITS } from '@/lib/entitlements';
import { safeIsPast, safeIsToday, safeParseDate } from '@/lib/dateUtils';
import { extractTextFromHtml } from '@/lib/htmlUtils';
import { cn } from '@/lib/utils';
import PendingCapturePanel from '@/components/tasks/PendingCapturePanel';
import SetupChecklist from '@/components/activation/SetupChecklist';
import type { Task } from '@/types/task';

const greeting = (d: Date) => (d.getHours() < 12 ? 'Good morning' : d.getHours() < 18 ? 'Good afternoon' : 'Good evening');

const TaskLine = ({ t }: { t: Task }) => (
  <li>
    <Link to="/tasks" className="flex min-h-[52px] items-center gap-3 px-4 py-2 hover:bg-slate-50 dark:hover:bg-white/[0.03]">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium text-slate-900 dark:text-slate-100">{t.title}</span>
        <span className="block truncate text-[13px] text-slate-500 dark:text-slate-400">{formatDue(t.dueDate) ?? 'No due date'}</span>
      </span>
      {t.priorityLevel && t.priorityLevel !== 'none' && (
        <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize', PRIORITY_STYLE[t.priorityLevel])}>{t.priorityLevel}</span>
      )}
    </Link>
  </li>
);

const ViewAll = ({ to, label }: { to: string; label: string }) => (
  <Link to={to} className="inline-flex items-center gap-1 text-[13px] font-medium text-[#6a47a6] hover:underline dark:text-[#b79cff]">
    {label} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
  </Link>
);

const Dashboard = () => {
  const { user } = useAuth();
  const { getPersonalTasks, tasks, tasksLoading, tasksOffline } = useTaskContext();
  const { entitlement } = useEntitlement();
  const notes = useNotes();
  const milestones = useMilestones();
  const now = new Date();

  const personal = useMemo(() => getPersonalTasks(), [getPersonalTasks, tasks]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = useMemo(() => {
    const pending = personal.filter((t) => !t.isCompleted);
    const dated = pending.filter((t) => t.dueDate).map((t) => ({ t, d: safeParseDate(t.dueDate!) })).filter((x) => x.d);
    const today = dated.filter((x) => safeIsToday(x.d!)).map((x) => x.t);
    const overdue = dated.filter((x) => !safeIsToday(x.d!) && safeIsPast(x.d!)).map((x) => x.t);
    const upcoming = dated
      .filter((x) => !safeIsToday(x.d!) && !safeIsPast(x.d!))
      .sort((a, b) => a.d!.getTime() - b.d!.getTime())
      .map((x) => x.t);
    return { total: personal.length, pending: pending.length, completed: personal.length - pending.length, today, overdue, upcoming };
  }, [personal]);

  const first = (user?.displayName || '').split(' ')[0];
  const dateStr = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const isNew = !tasksLoading && !notes.loading && !milestones.loading && s.total === 0 && notes.data.length === 0 && milestones.data.length === 0;
  const focusList = [...s.overdue, ...s.today].slice(0, 6);
  const pct = s.total ? Math.round((s.completed / s.total) * 100) : 0;

  const stats = [
    { label: 'Pending', value: s.pending },
    { label: 'Due today', value: s.today.length },
    { label: 'Overdue', value: s.overdue.length, tone: s.overdue.length ? 'text-red-600 dark:text-red-400' : '' },
    { label: 'Completed', value: s.completed },
  ];

  return (
    <AppLayout title="Dashboard">
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-[28px]">{greeting(now)}{first ? `, ${first}` : ''}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{dateStr}</p>
        </div>

        {tasksOffline && <OfflineNotice />}
        <SetupChecklist />
        <PendingCapturePanel />

        {isNew ? (
          <Panel>
            <EmptyState
              icon={CheckSquare}
              title="Your workspace is ready"
              body="Tasks you create in the TaskMate Android app appear here in real time. You can also write notes and set a milestone from the web."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link to="/notes" className="inline-flex h-9 items-center rounded-lg bg-[#7a54b8] px-4 text-sm font-semibold text-white hover:bg-[#6a47a6]">Write a note</Link>
                  <Link to="/milestones" className="inline-flex h-9 items-center rounded-lg border border-slate-300 px-4 text-sm font-medium dark:border-white/15">Set a milestone</Link>
                </div>
              }
            />
          </Panel>
        ) : (
          <>
            <Panel>
              <dl className="grid grid-cols-2 divide-slate-200 dark:divide-white/10 sm:grid-cols-4 sm:divide-x [&>div:nth-child(-n+2)]:border-b [&>div:nth-child(-n+2)]:border-slate-200 sm:[&>div:nth-child(-n+2)]:border-b-0 dark:[&>div:nth-child(-n+2)]:border-white/10 [&>div:nth-child(odd)]:border-r [&>div:nth-child(odd)]:border-slate-200 sm:[&>div:nth-child(odd)]:border-r-0 dark:[&>div:nth-child(odd)]:border-white/10">
                {stats.map((x) => (
                  <div key={x.label} className="px-5 py-4">
                    <dt className="text-[13px] text-slate-500 dark:text-slate-400">{x.label}</dt>
                    <dd className={cn('mt-1 text-[28px] font-semibold leading-none tabular-nums tracking-tight text-slate-900 dark:text-white', x.tone)}>{tasksLoading ? '–' : x.value}</dd>
                  </div>
                ))}
              </dl>
              {s.total > 0 && (
                <div className="flex items-center gap-3 border-t border-slate-200 px-5 py-3 dark:border-white/10">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-label="Tasks completed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                    <div className="h-full rounded-full bg-[#2f9e97]" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-[13px] tabular-nums text-slate-500 dark:text-slate-400">{s.completed} of {s.total} done</span>
                </div>
              )}
            </Panel>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-6">
                <Panel>
                  <PanelHeader title="Needs attention" action={<ViewAll to="/tasks" label="All tasks" />} />
                  {tasksLoading ? (
                    <SkeletonRows rows={3} />
                  ) : focusList.length ? (
                    <ul className="divide-y divide-slate-100 dark:divide-white/5">{focusList.map((t) => <TaskLine key={t.id} t={t} />)}</ul>
                  ) : (
                    <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Nothing is overdue or due today.</p>
                  )}
                </Panel>

                <Panel>
                  <PanelHeader title="Coming up" />
                  {tasksLoading ? (
                    <SkeletonRows rows={3} />
                  ) : s.upcoming.length ? (
                    <ul className="divide-y divide-slate-100 dark:divide-white/5">{s.upcoming.slice(0, 5).map((t) => <TaskLine key={t.id} t={t} />)}</ul>
                  ) : (
                    <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">No upcoming tasks with a due date.</p>
                  )}
                </Panel>
              </div>

              <div className="space-y-6">
                <Panel>
                  <PanelHeader title="Milestones" action={<ViewAll to="/milestones" label="Open" />} />
                  {milestones.loading ? (
                    <SkeletonRows rows={2} />
                  ) : milestones.data.length ? (
                    <ul className="divide-y divide-slate-100 dark:divide-white/5">
                      {milestones.data.slice(0, 3).map((m) => {
                        const p = milestoneProgress(m);
                        return (
                          <li key={m.id} className="px-4 py-3">
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="truncate text-[15px] font-medium text-slate-900 dark:text-slate-100">{m.title}</span>
                              <span className="shrink-0 text-[13px] tabular-nums text-slate-500 dark:text-slate-400">{p.percent !== null ? `${p.percent}%` : `Day ${p.daysElapsed + 1}`}</span>
                            </div>
                            {p.percent !== null && (
                              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"><div className="h-full rounded-full bg-[#7a54b8] dark:bg-[#b79cff]" style={{ width: `${p.percent}%` }} /></div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">No milestones yet.</p>
                  )}
                </Panel>

                <Panel>
                  <PanelHeader title="Recent notes" action={<ViewAll to="/notes" label="Open" />} />
                  {notes.loading ? (
                    <SkeletonRows rows={2} />
                  ) : notes.data.length ? (
                    <ul className="divide-y divide-slate-100 dark:divide-white/5">
                      {notes.data.slice(0, 3).map((n) => (
                        <li key={n.id}>
                          <Link to={`/notes/${n.id}`} className="block px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                            <span className="block truncate text-[15px] font-medium text-slate-900 dark:text-slate-100">{n.title || 'Untitled'}</span>
                            <span className="mt-0.5 line-clamp-1 block text-[13px] text-slate-500 dark:text-slate-400">{extractTextFromHtml(n.content) || 'Empty note'}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">No notes yet.</p>
                  )}
                </Panel>

                {!entitlement.isPro && !entitlement.isUnverified && (
                  <Panel className="p-4">
                    <h2 className="text-[13px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Free plan</h2>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between"><dt className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><FileText className="h-4 w-4" aria-hidden="true" />Notes</dt><dd className="tabular-nums font-medium">{notes.data.length} of {FREE_LIMITS.notes}</dd></div>
                      <div className="flex justify-between"><dt className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><Target className="h-4 w-4" aria-hidden="true" />Milestones</dt><dd className="tabular-nums font-medium">{milestones.data.length} of {FREE_LIMITS.milestones}</dd></div>
                    </dl>
                  </Panel>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
};

export default Dashboard;
