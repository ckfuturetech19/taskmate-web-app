import { useContext, useState } from 'react';
import { Clock, Pause, Play } from 'lucide-react';
import type { OrgTask } from '@/data/orgsRepo';
import * as o from '@/data/orgsRepo';
import { toast } from '@/hooks/use-toast';
import { useActiveTimer, useDataContext, useMyEntries } from '@/hooks/useOrgs';
import { formatClock, ymd } from '@/lib/orgLogic';
import { dayTotals, overtimeDecision } from '@/lib/orgTime';
import { friendly } from './format';
import { OrgContext } from './orgContext';
import { useNow } from './useNow';

/**
 * The timer on a task row. On the task that is running: the live clock and a stop button. On the assignee's own task
 * when nothing runs: a start button. Starting follows the organization's working-day and overtime rules, so it is
 * offered only on an organization's pages; stopping works anywhere.
 */
export default function TaskTimer({ task }: { task: OrgTask }) {
  const org = useContext(OrgContext);
  const c = useDataContext();
  const timer = useActiveTimer();
  const runningHere = timer && timer.taskId === task.id ? timer : null;
  const now = useNow(runningHere ? 1000 : 0);
  const today = ymd();
  const canStart = !!org && !!c && task.assigneeIds.includes(c.uid) && org.timeTrackingOn && task.status !== 'done' && !timer;
  const todayEntries = useMyEntries(task.orgId, today, today, canStart);
  const [busy, setBusy] = useState(false);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast({ title: label, description: friendly(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  if (runningHere && c) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#7a54b8]/10 py-0.5 pl-2 pr-1 text-[12px] font-medium text-[#5b3a94] dark:text-[#c4a6ee]">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="font-mono tabular-nums" aria-label="Running timer">{formatClock(now - new Date(runningHere.startedAt).getTime())}</span>
        <button
          type="button"
          disabled={busy}
          onClick={() => run('Could not stop the timer', () => o.stopTimer(c, runningHere, runningHere.startedAt))}
          aria-label="Stop timer"
          className="rounded-full p-1 hover:bg-[#7a54b8]/15 disabled:opacity-50"
        >
          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </span>
    );
  }

  if (canStart && org && c) {
    const todayMinutes = todayEntries.data.reduce((sum, e) => sum + e.minutes, 0);
    const totals = dayTotals(todayMinutes, org.policy);
    const decision = overtimeDecision({ dayMinutes: totals.tracked, role: org.role, policy: org.policy });
    return (
      <button
        type="button"
        disabled={busy || decision.ok === false}
        title={decision.ok === false ? decision.reason : 'Start the timer on this task'}
        aria-label={`Start timer on ${task.title}`}
        onClick={() => run('Could not start the timer', () => o.startTimer(c, task.orgId, task.projectId, task.id, { date: today, overtime: decision.ok === true && decision.overtime }))}
        className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
      >
        <Play className="h-3.5 w-3.5" aria-hidden="true" />
        Start
      </button>
    );
  }

  return null;
}
