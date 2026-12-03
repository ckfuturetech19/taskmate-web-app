import { useEffect, useMemo } from 'react';
import AppLayout from '@/components/app/AppLayout';
import { EmptyState, OfflineNotice, Panel, PanelHeader, SkeletonRows } from '@/components/app/kit';
import { useAuth } from '@/contexts/AuthContext';
import { useTaskContext } from '@/contexts/TaskContext';
import { markLessonLearned } from '@/data/onboardingRepo';
import { safeIsPast, safeIsToday, safeParseDate } from '@/lib/dateUtils';
import { LineChart } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Insights computed ONLY from the user's own tasks (users/{uid}/tasks). Nothing is estimated or
 * invented: every number below is a count of real documents.
 */
const Analytics = () => {
  const { getPersonalTasks, tasks, tasksLoading, tasksOffline } = useTaskContext();
  const personal = useMemo(() => getPersonalTasks(), [getPersonalTasks, tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const { user } = useAuth();
  // Opening Insights ticks the "Look at your productivity" lesson.
  useEffect(() => {
    markLessonLearned(user?.id ?? '', 'l24');
  }, [user?.id]);

  const d = useMemo(() => {
    const pending = personal.filter((t) => !t.isCompleted);
    const completed = personal.length - pending.length;
    const overdue = pending.filter((t) => { const x = t.dueDate && safeParseDate(t.dueDate); return x && !safeIsToday(x) && safeIsPast(x); }).length;
    const byPriority = (['high', 'medium', 'low', 'none'] as const).map((p) => ({ p, n: pending.filter((t) => (t.priorityLevel ?? 'none') === p).length }));
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(start); day.setDate(start.getDate() + i);
      const n = pending.filter((t) => { const x = t.dueDate && safeParseDate(t.dueDate); return x && x.getFullYear() === day.getFullYear() && x.getMonth() === day.getMonth() && x.getDate() === day.getDate(); }).length;
      return { label: i === 0 ? 'Today' : day.toLocaleDateString(undefined, { weekday: 'short' }), n };
    });
    const subs = personal.flatMap((t) => t.subtasks ?? []);
    return { total: personal.length, pending: pending.length, completed, overdue, byPriority, days, subTotal: subs.length, subDone: subs.filter((s) => s.completed).length };
  }, [personal]);

  const rate = d.total ? Math.round((d.completed / d.total) * 100) : 0;
  const maxDay = Math.max(1, ...d.days.map((x) => x.n));
  const maxPri = Math.max(1, ...d.byPriority.map((x) => x.n));
  const PRI_LABEL = { high: 'High', medium: 'Medium', low: 'Low', none: 'No priority' } as const;
  const PRI_COLOR = { high: 'bg-red-500', medium: 'bg-amber-500', low: 'bg-sky-500', none: 'bg-slate-400' } as const;

  return (
    <AppLayout title="Insights">
      <div className="space-y-6">
        {tasksOffline && <OfflineNotice />}
        {tasksLoading ? (
          <Panel><SkeletonRows rows={4} /></Panel>
        ) : d.total === 0 ? (
          <Panel><EmptyState icon={LineChart} title="No insights yet" body="Insights are calculated from your tasks. Create tasks in the TaskMate app and they appear here." /></Panel>
        ) : (
          <>
            <Panel>
              <dl className="grid grid-cols-2 sm:grid-cols-4 [&>div]:border-slate-200 dark:[&>div]:border-white/10 [&>div:nth-child(odd)]:border-r sm:[&>div]:border-r sm:[&>div:last-child]:border-r-0 [&>div:nth-child(-n+2)]:border-b sm:[&>div]:border-b-0">
                {[
                  ['Tasks', d.total],
                  ['Completed', d.completed],
                  ['Completion rate', `${rate}%`],
                  ['Overdue', d.overdue],
                ].map(([l, v]) => (
                  <div key={l as string} className="px-5 py-4">
                    <dt className="text-[13px] text-slate-500 dark:text-slate-400">{l}</dt>
                    <dd className={cn('mt-1 text-[28px] font-semibold leading-none tabular-nums tracking-tight', l === 'Overdue' && d.overdue ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white')}>{v}</dd>
                  </div>
                ))}
              </dl>
            </Panel>

            <div className="grid gap-6 lg:grid-cols-2">
              <Panel>
                <PanelHeader title="Due in the next 7 days" />
                <div className="p-4">
                  <ul className="flex h-40 items-end gap-2" aria-label="Pending tasks due each day">
                    {d.days.map((x) => (
                      <li key={x.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                        <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{x.n}</span>
                        <span className="w-full rounded-t bg-[#7a54b8] dark:bg-[#b79cff]" style={{ height: `${Math.max(x.n ? 6 : 2, (x.n / maxDay) * 100)}%`, opacity: x.n ? 1 : 0.25 }} />
                        <span className="text-xs text-slate-500 dark:text-slate-400">{x.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Panel>

              <Panel>
                <PanelHeader title="Pending by priority" />
                <ul className="space-y-3 p-4">
                  {d.byPriority.map(({ p, n }) => (
                    <li key={p} className="flex items-center gap-3 text-sm">
                      <span className="w-24 shrink-0 text-slate-600 dark:text-slate-300">{PRI_LABEL[p]}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"><span className={cn('block h-full rounded-full', PRI_COLOR[p])} style={{ width: `${(n / maxPri) * 100}%` }} /></span>
                      <span className="w-6 text-right tabular-nums text-slate-700 dark:text-slate-200">{n}</span>
                    </li>
                  ))}
                </ul>
                {d.subTotal > 0 && (
                  <p className="border-t border-slate-200 px-4 py-3 text-[13px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                    Subtasks: {d.subDone} of {d.subTotal} done
                  </p>
                )}
              </Panel>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
};

export default Analytics;
