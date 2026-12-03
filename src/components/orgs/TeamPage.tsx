import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Flag, Users } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnSecondary } from '@/components/app/kit';
import type { OrgTask } from '@/data/orgsRepo';
import { useActivity, useAllOrgTasks, useDepartments, useProjects, useTeams } from '@/hooks/useOrgs';
import { PROJECT_STATUS_LABEL, effectiveTeamId, progressOf, sortTasks, summarizeTasks, ymd } from '@/lib/orgLogic';
import { shortDate } from './format';
import { useOrg } from './orgContext';
import { Avatar, Failed, LoadingRows, ProgressBar, Stat, StatusBadge } from './shared';

/**
 * One team: its managers and members, the projects it is linked to, the work it is doing (tasks assigned to the
 * team, or in its projects when the task has no team of its own) and the activity in those projects.
 * Guests see the team, its members and its projects; tasks and activity are for staff.
 */
export default function TeamPage() {
  const { teamId = '' } = useParams();
  const { orgId, staff, memberName } = useOrg();
  const teams = useTeams(orgId);
  const departments = useDepartments(orgId);
  const projects = useProjects(orgId, staff);
  const projectIds = projects.data.map((p) => p.id);
  const tasks = useAllOrgTasks(orgId, staff ? projectIds : [], staff);
  const activity = useActivity(orgId, staff);

  if (teams.loading || departments.loading || projects.loading) return <LoadingRows rows={5} />;
  if (teams.error || departments.error || projects.error) return <Failed error={teams.error ?? departments.error ?? projects.error} />;

  const team = teams.data.find((t) => t.id === teamId);
  if (!team) {
    return (
      <Panel>
        <EmptyState icon={Users} title="Team not found" body="It may have been deleted, or the link is wrong." action={<Link to={`/orgs/${orgId}/teams`} className={btnSecondary}><ArrowLeft className="h-4 w-4" aria-hidden="true" />All teams</Link>} />
      </Panel>
    );
  }

  const today = ymd();
  const allTasks: OrgTask[] = staff ? tasks.data : [];
  const projectById = new Map(projects.data.map((p) => [p.id, p] as const));
  const teamProjects = projects.data.filter((p) => p.teamId === team.id);
  const teamTasks = allTasks.filter((t) => effectiveTeamId(t, projectById.get(t.projectId)?.teamId) === team.id);
  const summary = summarizeTasks(teamTasks, today);
  const openTasks = sortTasks(teamTasks.filter((t) => t.status !== 'done'));

  const tasksByProject = new Map<string, OrgTask[]>();
  for (const t of allTasks) tasksByProject.set(t.projectId, [...(tasksByProject.get(t.projectId) ?? []), t]);

  const relatedProjects = new Set([...teamProjects.map((p) => p.id), ...teamTasks.map((t) => t.projectId)]);
  const recent = staff ? activity.data.filter((a) => a.projectId && relatedProjects.has(a.projectId)).slice(0, 25) : [];

  const departmentName = team.departmentId
    ? (departments.data.find((d) => d.id === team.departmentId)?.name ?? 'Unknown department')
    : 'No department';
  const onTime = summary.dueDone ? `${Math.round((summary.onTime / summary.dueDone) * 100)}%` : '—';

  return (
    <div className="space-y-5">
      <div>
        <Link to={`/orgs/${orgId}/teams`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft className="h-4 w-4" aria-hidden="true" />All teams</Link>
      </div>

      <header className="space-y-2">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{team.name}</h2>
        {team.description && <p className="whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{team.description}</p>}
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-slate-600 dark:text-slate-300">
          <div><dt className="inline text-slate-500">Department: </dt><dd className="inline">{departmentName}</dd></div>
          <div><dt className="inline text-slate-500">Managers: </dt><dd className="inline">{team.managerIds.length ? team.managerIds.map((id) => memberName(id)).join(', ') : 'None'}</dd></div>
          <div><dt className="inline text-slate-500">Members: </dt><dd className="inline">{team.memberIds.length}</dd></div>
        </dl>
      </header>

      {staff && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Open tasks" value={summary.open} />
          <Stat label="Overdue" value={summary.overdue} tone={summary.overdue > 0 ? 'warn' : undefined} />
          <Stat label="Done" value={summary.done} tone="ok" />
          <Stat label="Finished on time" value={onTime} />
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel>
            <PanelHeader title="Projects" />
            {teamProjects.length === 0 ? (
              <EmptyState icon={Flag} title="No projects linked" body="Projects are linked to a team in their settings. Its members can then see the project." />
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {teamProjects.map((p) => {
                  const progress = progressOf(tasksByProject.get(p.id) ?? []);
                  return (
                    <li key={p.id} className="space-y-2 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/orgs/${orgId}/projects/${p.id}`} className="font-medium text-slate-900 hover:underline dark:text-white">{p.name}</Link>
                        <span className="ml-auto text-[12px] text-slate-500 dark:text-slate-400">{PROJECT_STATUS_LABEL[p.status]}</span>
                      </div>
                      {staff && (
                        <div className="max-w-md space-y-1">
                          <ProgressBar percent={progress.percent} />
                          <p className="text-[12px] text-slate-500 dark:text-slate-400">{progress.done} of {progress.total} tasks done</p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Open work" />
            {!staff ? (
              <EmptyState icon={Flag} title="Tasks are for staff" body="Guests see the team and its projects. Ask a manager about the work itself." />
            ) : tasks.loading ? (
              <LoadingRows rows={4} />
            ) : tasks.error ? (
              <Failed error={tasks.error} />
            ) : openTasks.length === 0 ? (
              <EmptyState icon={Flag} title="Nothing open" body="Tasks assigned to this team, or in its projects, appear here while they are open." />
            ) : (
              <>
                <ul className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Open work for this team">
                  {openTasks.slice(0, 50).map((t) => (
                    <li key={t.id}>
                      <Link to={`/orgs/${orgId}/projects/${t.projectId}?task=${t.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-white">{t.title}</span>
                        <span className="text-[12px] text-slate-500 dark:text-slate-400">{projectById.get(t.projectId)?.name ?? 'Project'}</span>
                        <StatusBadge status={t.status} />
                        <span className="text-[12px] text-slate-500 dark:text-slate-400">{t.assigneeIds.length ? t.assigneeIds.map((id) => memberName(id)).join(', ') : 'Unassigned'}</span>
                        {t.dueDate && <span className="text-[12px] text-slate-500 dark:text-slate-400">Due {shortDate(t.dueDate)}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
                {openTasks.length > 50 && <p className="px-4 py-3 text-[12px] text-slate-500 dark:text-slate-400">Showing 50 of {openTasks.length} open tasks. Use the project to see the rest.</p>}
              </>
            )}
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel>
            <PanelHeader title="Members" />
            {team.memberIds.length === 0 ? (
              <EmptyState icon={Users} title="No members" body="Managers add people to the team in the Teams tab." />
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {team.memberIds.map((id) => (
                  <li key={id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <Avatar name={memberName(id)} className="h-6 w-6 text-[10px]" />
                    <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-200">{memberName(id)}</span>
                    {team.managerIds.includes(id) && <span className="text-[11px] font-medium text-sky-700 dark:text-sky-300">Manager</span>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Team activity" />
            {!staff ? (
              <EmptyState icon={Flag} title="Activity is for staff" body="Ask a manager about changes in this team's projects." />
            ) : activity.loading ? (
              <LoadingRows rows={3} />
            ) : recent.length === 0 ? (
              <EmptyState icon={Flag} title="No activity yet" body="Changes to this team's projects and tasks appear here." />
            ) : (
              <ol className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Team activity">
                {recent.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                    <Avatar name={a.actorName || memberName(a.actorId)} className="h-6 w-6 text-[10px]" />
                    <p className="min-w-0 flex-1 text-slate-800 dark:text-slate-200">{a.summary}</p>
                    <time dateTime={a.createdAt} className="shrink-0 text-[12px] text-slate-500 dark:text-slate-400">{shortDate(a.createdAt)}</time>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
