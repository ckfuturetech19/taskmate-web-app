import { useEffect, useState } from 'react';
import { Panel, PanelHeader } from '@/components/app/kit';
import { useMyAttendance, useMyWeek, useProjects } from '@/hooks/useOrgs';
import { countedMinutes, dayKey, formatMinutes } from '@/lib/orgAttendance';
import { mondayOf, weekDays } from '@/lib/orgPlan';
import { useOrg } from './orgContext';
import { Failed, LoadingRows } from './shared';
import { clockTime, dayLabel } from '@/lib/orgTime';
import WeekNav from './WeekNav';

/**
 * A person's week: the time they clocked each day, beside the hours planned for them on each project (a project's
 * managers set those on the Plan page). The two come from different records and are not matched against each other.
 */
export default function TimesheetPage() {
  const { orgId, staff } = useOrg();
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const attendance = useMyAttendance(orgId, true);
  const plans = useMyWeek(orgId, weekStart, true);
  const projects = useProjects(orgId, staff);

  if (attendance.loading || plans.loading) return <LoadingRows rows={5} />;
  if (attendance.error || plans.error) return <Failed error={attendance.error ?? plans.error} />;

  const today = dayKey(now);
  const days = weekDays(weekStart).map((day) => {
    const rec = attendance.data.find((r) => r.date === day);
    return { day, inAt: rec?.inAt ?? null, outAt: rec?.outAt ?? null, minutes: countedMinutes(rec, today, now) };
  });
  const clocked = days.reduce((sum, d) => sum + d.minutes, 0);
  const planned = [...plans.data].sort((a, b) => b.minutes - a.minutes);
  const plannedTotal = planned.reduce((sum, a) => sum + a.minutes, 0);
  const projectName = (projectId: string) => projects.data.find((p) => p.id === projectId)?.name ?? 'Project';

  return (
    <div className="space-y-5">
      <WeekNav weekStart={weekStart} onChange={setWeekStart} />

      <Panel>
        <PanelHeader
          title="Clocked"
          action={<span className="text-sm text-slate-500 dark:text-slate-400">{formatMinutes(clocked)} this week</span>}
        />
        <ul className="divide-y divide-slate-100 dark:divide-white/5">
          {days.map((d) => (
            <li key={d.day} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm">
              <span className="w-36 font-medium text-slate-800 dark:text-slate-100">
                {dayLabel(d.day)}
                {d.day === today && <span className="ml-2 text-xs font-medium text-[#5b3a94] dark:text-[#c4a6ee]">Today</span>}
              </span>
              {d.inAt ? (
                <>
                  <span className="text-slate-600 dark:text-slate-300">In {clockTime(d.inAt)}</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {d.outAt ? `Out ${clockTime(d.outAt)}` : d.day === today ? 'Still in' : 'No clock out'}
                  </span>
                  <span className="ml-auto tabular-nums text-slate-700 dark:text-slate-200">
                    {d.minutes > 0 || d.outAt || d.day === today ? formatMinutes(d.minutes) : '—'}
                  </span>
                </>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">Not clocked in</span>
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
        Clocked time comes from Attendance. Planned hours are what project managers set on the Plan page. The two are not matched against each other.
      </p>
    </div>
  );
}
