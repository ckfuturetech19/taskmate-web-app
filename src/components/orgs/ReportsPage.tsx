import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Flag } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnSecondary } from '@/components/app/kit';
import * as o from '@/data/orgsRepo';
import { useAllOrgTasks, useDataContext, useProjects, useTeams } from '@/hooks/useOrgs';
import { PROJECT_STATUS_LABEL, effectiveTeamId, formatMinutes, memberWork, summarizeTasks, varianceLabel, ymd, type WorkSummary } from '@/lib/orgLogic';
import { friendly, shortDate } from './format';
import { useOrg } from './orgContext';
import { Failed, LoadingRows, Stat } from './shared';

const th = 'px-4 py-2 text-left text-[12px] font-medium text-slate-500 dark:text-slate-400';
const thNum = 'px-4 py-2 text-right text-[12px] font-medium text-slate-500 dark:text-slate-400';
const td = 'px-4 py-2.5 text-sm text-slate-800 dark:text-slate-200';
const tdNum = 'px-4 py-2.5 text-right text-sm tabular-nums text-slate-800 dark:text-slate-200';

/** Share of finished tasks that were done on or before their due date. */
const onTimeOf = (s: WorkSummary) => (s.dueDone ? `${Math.round((s.onTime / s.dueDone) * 100)}%` : '—');

function Variance({ estimate, actual }: { estimate: number; actual: number }) {
  const v = varianceLabel(estimate, actual);
  const tone = v.tone === 'over' ? 'text-red-600 dark:text-red-400' : v.tone === 'under' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400';
  return <span className={tone}>{v.text}</span>;
}

/**
 * Work across the organization: projects, teams and people, plus logged time. Owners, admins and managers only
 * (the route checks this). Task totals are live; timer entries are read on request, one task at a time, because
 * they sit in a subcollection of each task.
 */
export default function ReportsPage() {
  const { orgId, members, memberName, timeTrackingOn } = useOrg();
  const c = useDataContext();
  const projects = useProjects(orgId, true);
  const teams = useTeams(orgId);
  const tasks = useAllOrgTasks(orgId, projects.data.map((p) => p.id), true);
  const [entries, setEntries] = useState<o.TimeEntry[] | null>(null);
  const [denied, setDenied] = useState<string[]>([]);
  const [timeBusy, setTimeBusy] = useState(false);
  const [timeError, setTimeError] = useState('');

  if (projects.loading || teams.loading || tasks.loading) return <LoadingRows rows={6} />;
  if (projects.error || teams.error || tasks.error) return <Failed error={projects.error ?? teams.error ?? tasks.error} />;

  const today = ymd();
  const all = tasks.data;
  const projectById = new Map(projects.data.map((p) => [p.id, p] as const));
  const teamOf = (t: o.OrgTask) => effectiveTeamId(t, projectById.get(t.projectId)?.teamId);

  const overall = summarizeTasks(all, today);
  const projectRows = projects.data.map((p) => ({ project: p, s: summarizeTasks(all.filter((t) => t.projectId === p.id), today) }));
  const teamRows = teams.data.map((team) => ({ id: team.id, name: team.name, s: summarizeTasks(all.filter((t) => teamOf(t) === team.id), today) }));
  const noTeam = summarizeTasks(all.filter((t) => teamOf(t) === null), today);

  const work = memberWork(all, (entries ?? []).map((e) => ({ userId: e.userId, minutes: e.minutes })), today);
  const seen = new Set(work.map((w) => w.uid));
  const people = [
    ...work,
    ...members.filter((m) => !seen.has(m.uid)).map((m) => ({ uid: m.uid, open: 0, done: 0, overdue: 0, logged: 0 })),
  ];

  const topTime = all.filter((t) => t.actualMinutes > 0).sort((a, b) => b.actualMinutes - a.actualMinutes).slice(0, 10);

  const loadTime = async () => {
    if (!c) return;
    setTimeBusy(true);
    setTimeError('');
    try {
      const res = await o.fetchTimeEntries(c, all);
      setEntries(res.entries);
      setDenied(res.denied);
    } catch (e) {
      setTimeError(friendly(e));
    } finally {
      setTimeBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Reports</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Work across every project in this organization, as of today.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Tasks" value={overall.total} />
        <Stat label="Done" value={`${overall.done} (${overall.percent}%)`} tone="ok" />
        <Stat label="Overdue" value={overall.overdue} tone={overall.overdue > 0 ? 'warn' : undefined} />
        <Stat label="Finished on time" value={onTimeOf(overall)} />
      </div>

      <Panel>
        <PanelHeader title="Projects" />
        {projectRows.length === 0 ? (
          <EmptyState icon={Flag} title="No projects yet" body="Projects and their task totals appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table aria-label="Projects" className="w-full min-w-[720px]">
              <thead className="border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th scope="col" className={th}>Project</th>
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={thNum}>Tasks</th>
                  <th scope="col" className={thNum}>Done</th>
                  <th scope="col" className={thNum}>Overdue</th>
                  <th scope="col" className={thNum}>On time</th>
                  <th scope="col" className={thNum}>Estimate</th>
                  <th scope="col" className={thNum}>Actual</th>
                  <th scope="col" className={thNum}>Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {projectRows.map(({ project: p, s }) => (
                  <tr key={p.id}>
                    <td className={td}><Link to={`/orgs/${orgId}/projects/${p.id}`} className="font-medium hover:underline">{p.name}</Link></td>
                    <td className={td}>{PROJECT_STATUS_LABEL[p.status]}</td>
                    <td className={tdNum}>{s.total}</td>
                    <td className={tdNum}>{s.done}</td>
                    <td className={tdNum}>{s.overdue}</td>
                    <td className={tdNum}>{onTimeOf(s)}</td>
                    <td className={tdNum}>{formatMinutes(s.estimate)}</td>
                    <td className={tdNum}>{formatMinutes(s.actual)}</td>
                    <td className={tdNum}><Variance estimate={s.estimate} actual={s.actual} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel>
        <PanelHeader title="Teams" />
        {teamRows.length === 0 && noTeam.total === 0 ? (
          <EmptyState icon={Flag} title="No teams yet" body="Team totals count the tasks assigned to each team, or in its projects." />
        ) : (
          <div className="overflow-x-auto">
            <table aria-label="Teams" className="w-full min-w-[640px]">
              <thead className="border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th scope="col" className={th}>Team</th>
                  <th scope="col" className={thNum}>Tasks</th>
                  <th scope="col" className={thNum}>Open</th>
                  <th scope="col" className={thNum}>Overdue</th>
                  <th scope="col" className={thNum}>On time</th>
                  <th scope="col" className={thNum}>Estimate</th>
                  <th scope="col" className={thNum}>Actual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {teamRows.map((r) => (
                  <tr key={r.id}>
                    <td className={td}><Link to={`/orgs/${orgId}/teams/${r.id}`} className="font-medium hover:underline">{r.name}</Link></td>
                    <td className={tdNum}>{r.s.total}</td>
                    <td className={tdNum}>{r.s.open}</td>
                    <td className={tdNum}>{r.s.overdue}</td>
                    <td className={tdNum}>{onTimeOf(r.s)}</td>
                    <td className={tdNum}>{formatMinutes(r.s.estimate)}</td>
                    <td className={tdNum}>{formatMinutes(r.s.actual)}</td>
                  </tr>
                ))}
                {noTeam.total > 0 && (
                  <tr>
                    <td className={`${td} text-slate-500 dark:text-slate-400`}>No team</td>
                    <td className={tdNum}>{noTeam.total}</td>
                    <td className={tdNum}>{noTeam.open}</td>
                    <td className={tdNum}>{noTeam.overdue}</td>
                    <td className={tdNum}>{onTimeOf(noTeam)}</td>
                    <td className={tdNum}>{formatMinutes(noTeam.estimate)}</td>
                    <td className={tdNum}>{formatMinutes(noTeam.actual)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel>
        <PanelHeader title="People" />
        <div className="overflow-x-auto">
          <table aria-label="People" className="w-full min-w-[560px]">
            <thead className="border-b border-slate-200 dark:border-white/10">
              <tr>
                <th scope="col" className={th}>Person</th>
                <th scope="col" className={thNum}>Open</th>
                <th scope="col" className={thNum}>Done</th>
                <th scope="col" className={thNum}>Overdue</th>
                <th scope="col" className={thNum}>Logged time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-white/10">
              {people.map((p) => (
                <tr key={p.uid}>
                  <td className={td}>{memberName(p.uid)}</td>
                  <td className={tdNum}>{p.open}</td>
                  <td className={tdNum}>{p.done}</td>
                  <td className={tdNum}>{p.overdue}</td>
                  <td className={tdNum}>{entries === null ? <span className="text-slate-400">Not loaded</span> : formatMinutes(p.logged)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Time"
          action={
            <button type="button" onClick={loadTime} disabled={timeBusy || all.length === 0 || !c} className={btnSecondary}>
              <Clock className="h-4 w-4" aria-hidden="true" />
              {timeBusy ? 'Loading…' : entries === null ? 'Load time entries' : 'Reload time entries'}
            </button>
          }
        />
        <div className="space-y-3 px-4 py-4 text-sm text-slate-700 dark:text-slate-300">
          <p>
            Estimated {formatMinutes(overall.estimate)}, actual {formatMinutes(overall.actual)} across {overall.total} tasks.
          </p>
          {!timeTrackingOn && <p className="text-slate-500 dark:text-slate-400">Timers are turned off for this organization. Minutes entered on tasks still count.</p>}
          <p className="text-[12px] text-slate-500 dark:text-slate-400">Timer entries are read only when you ask, so this page stays quick.</p>
          {timeError && <p role="alert" className="text-red-600 dark:text-red-400">{timeError}</p>}
          {entries !== null && denied.length > 0 && (
            <p role="status" className="text-amber-700 dark:text-amber-300">
              Time entries for {denied.length} {denied.length === 1 ? 'task' : 'tasks'} could not be read, so their totals may be incomplete.
            </p>
          )}
        </div>
        {topTime.length > 0 && (
          <div className="overflow-x-auto border-t border-slate-200 dark:border-white/10">
            <table aria-label="Tasks with the most actual time" className="w-full min-w-[560px]">
              <thead className="border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th scope="col" className={th}>Task</th>
                  <th scope="col" className={th}>Project</th>
                  <th scope="col" className={th}>Due</th>
                  <th scope="col" className={thNum}>Estimate</th>
                  <th scope="col" className={thNum}>Actual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {topTime.map((t) => (
                  <tr key={t.id}>
                    <td className={td}>
                      <Link to={`/orgs/${orgId}/projects/${t.projectId}?task=${t.id}`} className="hover:underline">{t.title}</Link>
                    </td>
                    <td className={td}>{projectById.get(t.projectId)?.name ?? 'Project'}</td>
                    <td className={td}>{t.dueDate ? shortDate(t.dueDate) : '—'}</td>
                    <td className={tdNum}>{formatMinutes(t.estimateMinutes)}</td>
                    <td className={tdNum}>{formatMinutes(t.actualMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
