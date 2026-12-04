import { useState } from 'react';
import { Panel, PanelHeader } from '@/components/app/kit';
import { useMyEntries, useMyWeek, useProjects } from '@/hooks/useOrgs';
import { mondayOf, weekDays } from '@/lib/orgPlan';
import { addDays, formatMinutes, ymd } from '@/lib/orgLogic';
import { dayLabel, dayTotals } from '@/lib/orgTime';
import { useOrg } from './orgContext';
import { Failed, LoadingRows } from './shared';
import { useNow } from './useNow';
import WeekNav from './WeekNav';

/**
 * A person's week: the time they tracked each day against their standard working day, beside the hours planned for
 * them on each project (a project's managers set those on the Plan page). The two come from different records and are
 * not matched against each other.
 */
export default function TimesheetPage() {
  const { orgId, staff, policy } = useOrg();
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const now = useNow(60_000);
  const today = ymd(new Date(now));

  const entries = useMyEntries(orgId, weekStart, addDays(weekStart, 6), staff);
  const plans = useMyWeek(orgId, weekStart, true);
  const projects = useProjects(orgId, staff);

  if (entries.loading || plans.loading) return <LoadingRows rows={5} />;
  if (entries.error || plans.error) return <Failed error={entries.error ?? plans.error} />;

  const days = weekDays(weekStart).map((day) => ({
    day,
    ...dayTotals(entries.data.filter((e) => e.date === day).reduce((sum, e) => sum + e.minutes, 0), policy),
  }));
  const tracked = days.reduce((sum, d) => sum + d.tracked, 0);
  const overtime = days.reduce((sum, d) => sum + d.overtime, 0);
  const planned = [...plans.data].sort((a, b) => b.minutes - a.minutes);
  const plannedTotal = planned.reduce((sum, a) => sum + a.minutes, 0);
  const projectName = (projectId: string) => projects.data.find((p) => p.id === projectId)?.name ?? 'Project';

  return (
    <div className="space-y-5">
      <WeekNav weekStart={weekStart} onChange={setWeekStart} />

      <Panel>
        <PanelHeader
          title="Tracked"
          action={
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {formatMinutes(tracked)} this week{overtime > 0 ? ` · ${formatMinutes(overtime)} overtime` : ''}
            </span>
          }
        />
        <ul className="divide-y divide-slate-100 dark:divide-white/5">
          {days.map((d) => (
            <li key={d.day} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
              <span className="w-36 font-medium text-slate-800 dark:text-slate-100">
                {dayLabel(d.day)}
                {d.day === today && <span className="ml-2 text-xs font-medium text-[#5b3a94] dark:text-[#c4a6ee]">Today</span>}
              </span>
              {d.tracked > 0 ? (
                <>
                  <span className="text-slate-600 dark:text-slate-300">
                    {formatMinutes(d.tracked - d.overtime)} of {formatMinutes(d.standard)}
                  </span>
                  {d.overtime > 0 && <span className="text-amber-700 dark:text-amber-300">+ {formatMinutes(d.overtime)} overtime</span>}
                  <span className="ml-auto tabular-nums text-slate-700 dark:text-slate-200">{formatMinutes(d.tracked)}</span>
                </>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">Nothing tracked</span>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel>
        <PanelHeader
          title="Planned"
          action={<span className="text-sm text-slate-500 dark:text-slate-400">{formatMinutes(plannedTotal)} this week</span>}
        />
        {planned.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 dark:text-slate-400">Nothing is planned for you this week.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {planned.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-100">{projectName(a.projectId)}</span>
                <span className="tabular-nums text-slate-700 dark:text-slate-200">{formatMinutes(a.minutes)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Tracked time comes from task timers and manual entries. Planned hours are what project managers set on the Plan page. The two are not matched against each other.
      </p>
    </div>
  );
}
