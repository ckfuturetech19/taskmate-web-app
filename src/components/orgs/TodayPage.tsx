import { Panel, PanelHeader } from '@/components/app/kit';
import { useMyEntries, useProjects } from '@/hooks/useOrgs';
import { formatMinutes, minutesSince, ymd } from '@/lib/orgLogic';
import { dayTotals } from '@/lib/orgTime';
import { useOrg } from './orgContext';
import { Failed, LoadingRows } from './shared';
import { useNow } from './useNow';

/**
 * Today: the time you tracked on tasks today, against your standard working day. There is no clock in or out. Time
 * counts toward the day when a task timer runs or when you add time to a task. A running timer counts up to now.
 */
export default function TodayPage() {
  const { orgId, staff, policy } = useOrg();
  const now = useNow(60_000);
  const today = ymd(new Date(now));
  const entries = useMyEntries(orgId, today, today, staff);
  const projects = useProjects(orgId, staff);

  if (entries.loading) return <LoadingRows rows={4} />;
  if (entries.error) return <Failed error={entries.error} />;

  const minutesOf = (e: { endedAt: string | null; minutes: number; startedAt: string }) => (e.endedAt ? e.minutes : minutesSince(e.startedAt, now));
  const totals = dayTotals(entries.data.reduce((sum, e) => sum + minutesOf(e), 0), policy);
  const rows = [...entries.data].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const projectName = (id: string) => projects.data.find((p) => p.id === id)?.name ?? 'Project';

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader title="Today" action={<span className="text-sm text-slate-500 dark:text-slate-400">{formatMinutes(totals.tracked)} tracked</span>} />
        <dl className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
          <Figure label="Standard day" value={formatMinutes(totals.standard)} />
          <Figure label="Tracked" value={formatMinutes(totals.tracked)} />
          <Figure label="Left in the day" value={formatMinutes(totals.remaining)} />
          <Figure label="Overtime" value={formatMinutes(totals.overtime)} />
        </dl>
      </Panel>

      <Panel>
        <PanelHeader title="Entries" />
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 dark:text-slate-400">Nothing tracked today yet. Start a timer on a task, or add time to it.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {rows.map((e) => (
              <li key={`${e.projectId}-${e.taskId}-${e.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100">
                  {projectName(e.projectId)}
                  {e.note ? <span className="text-slate-500 dark:text-slate-400"> · {e.note}</span> : null}
                </span>
                {e.overtime && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-400/10 dark:text-amber-300">Overtime</span>
                )}
                <span className="tabular-nums text-slate-700 dark:text-slate-200">{e.endedAt ? formatMinutes(e.minutes) : 'Running'}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        There is no clock in or clock out. Overtime is allowed only when the organization policy allows it for your role, and it stops at the daily limit.
      </p>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{value}</dd>
    </div>
  );
}
