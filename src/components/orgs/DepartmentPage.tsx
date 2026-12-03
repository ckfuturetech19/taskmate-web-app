import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, Flag, Pencil, Plus, Users } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnSecondary } from '@/components/app/kit';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { OrgTask } from '@/data/orgsRepo';
import { useAllOrgTasks, useDepartments, useProjects, useTeams } from '@/hooks/useOrgs';
import { subdepartmentsOf } from '@/lib/orgDepartments';
import { PROJECT_STATUS_LABEL, effectiveTeamId, progressOf, sortTasks, summarizeTasks, ymd } from '@/lib/orgLogic';
import { shortDate } from './format';
import DepartmentForm from './DepartmentForm';
import { useOrg } from './orgContext';
import { Avatar, Failed, LoadingRows, ProgressBar, Stat, StatusBadge } from './shared';

/**
 * One department: its managers, its subdepartments, its teams and the people in them. For a top-level department
 * the teams of its subdepartments are included too. Staff also see the projects and open work of those teams.
 */
export default function DepartmentPage() {
  const { departmentId = '' } = useParams();
  const { orgId, staff, manage, members, memberName } = useOrg();
  const departments = useDepartments(orgId);
  const teams = useTeams(orgId);
  const projects = useProjects(orgId, staff);
  const projectIds = projects.data.map((p) => p.id);
  const tasks = useAllOrgTasks(orgId, staff ? projectIds : [], staff);
  const [dialog, setDialog] = useState<'edit' | 'sub' | null>(null);

  if (departments.loading || teams.loading || projects.loading) return <LoadingRows rows={5} />;
  if (departments.error || teams.error || projects.error) return <Failed error={departments.error ?? teams.error ?? projects.error} />;

  const dept = departments.data.find((d) => d.id === departmentId);
  if (!dept) {
    return (
      <Panel>
        <EmptyState icon={Building2} title="Department not found" body="It may have been deleted, or the link is wrong." action={<Link to={`/orgs/${orgId}/teams`} className={btnSecondary}><ArrowLeft className="h-4 w-4" aria-hidden="true" />All teams</Link>} />
      </Panel>
    );
  }

  const parent = dept.parentId ? departments.data.find((d) => d.id === dept.parentId) : undefined;
  const subs = dept.parentId ? [] : subdepartmentsOf(departments.data, dept.id);
  const scope = new Set([dept.id, ...subs.map((s) => s.id)]);
  const scopedTeams = teams.data.filter((t) => t.departmentId !== null && scope.has(t.departmentId));
  const teamIds = new Set(scopedTeams.map((t) => t.id));
  const people = [...new Set(scopedTeams.flatMap((t) => t.memberIds))].sort((a, b) => memberName(a).localeCompare(memberName(b)));
  const deptName = (id: string | null) => departments.data.find((d) => d.id === id)?.name ?? 'Unknown department';

  const projectById = new Map(projects.data.map((p) => [p.id, p] as const));
  const projectsHere = projects.data.filter((p) => p.teamId !== null && teamIds.has(p.teamId));
  const allTasks: OrgTask[] = staff ? tasks.data : [];
  const tasksHere = allTasks.filter((t) => {
    const teamId = effectiveTeamId(t, projectById.get(t.projectId)?.teamId);
    return !!teamId && teamIds.has(teamId);
  });
  const today = ymd();
  const summary = summarizeTasks(tasksHere, today);
  const openTasks = sortTasks(tasksHere.filter((t) => t.status !== 'done'));
  const tasksByProject = new Map<string, OrgTask[]>();
  for (const t of tasksHere) tasksByProject.set(t.projectId, [...(tasksByProject.get(t.projectId) ?? []), t]);

  return (
    <div className="space-y-5">
      <div>
        <Link to={`/orgs/${orgId}/teams`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft className="h-4 w-4" aria-hidden="true" />All teams</Link>
      </div>

      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          {parent && (
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              <Link to={`/orgs/${orgId}/departments/${parent.id}`} className="hover:underline">{parent.name}</Link> / {dept.name}
            </p>
          )}
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{dept.name}</h2>
          {dept.description && <p className="whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{dept.description}</p>}
          <p className="text-[13px] text-slate-600 dark:text-slate-300">
            <span className="text-slate-500">Managers: </span>{dept.managerIds.length ? dept.managerIds.map((id) => memberName(id)).join(', ') : 'None'}
          </p>
        </div>
        {manage && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setDialog('edit')} className={btnSecondary}><Pencil className="h-4 w-4" aria-hidden="true" />Edit</button>
            {!dept.parentId && <button type="button" onClick={() => setDialog('sub')} className={btnSecondary}><Plus className="h-4 w-4" aria-hidden="true" />New subdepartment</button>}
          </div>
        )}
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Teams" value={scopedTeams.length} />
        <Stat label="People" value={people.length} />
        <Stat label="Projects" value={projectsHere.length} />
        <Stat label="Open tasks" value={staff ? summary.open : '—'} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {!dept.parentId && (
            <Panel>
              <PanelHeader title="Subdepartments" />
              {subs.length === 0 ? (
                <EmptyState icon={Building2} title="No subdepartments" body={manage ? 'Add a subdepartment to split this department, such as Web under Engineering.' : 'Owners and admins add subdepartments.'} />
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-white/10">
                  {subs.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                      <Link to={`/orgs/${orgId}/departments/${s.id}`} className="font-medium text-slate-900 hover:underline dark:text-white">{s.name}</Link>
                      <span className="ml-auto text-[12px] text-slate-500 dark:text-slate-400">{teams.data.filter((t) => t.departmentId === s.id).length} teams</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          <Panel>
            <PanelHeader title="Teams" />
            {scopedTeams.length === 0 ? (
              <EmptyState icon={Users} title="No teams here" body="Teams are put in a department from the Teams tab." />
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {scopedTeams.map((t) => (
                  <li key={t.id} className="space-y-1 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/orgs/${orgId}/teams/${t.id}`} className="font-medium text-slate-900 hover:underline dark:text-white">{t.name}</Link>
                      {t.departmentId !== dept.id && <span className="text-[12px] text-slate-500 dark:text-slate-400">in {deptName(t.departmentId)}</span>}
                      <span className="ml-auto text-[12px] text-slate-500 dark:text-slate-400">{t.memberIds.length} {t.memberIds.length === 1 ? 'member' : 'members'}</span>
                    </div>
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">Managers: {t.managerIds.length ? t.managerIds.map((id) => memberName(id)).join(', ') : 'none'}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Projects" />
            {projectsHere.length === 0 ? (
              <EmptyState icon={Flag} title="No projects linked" body="A project is linked to a team in its settings. Its team's department shows here." />
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {projectsHere.map((p) => {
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
              <EmptyState icon={Flag} title="Tasks are for staff" body="Guests see the department, its teams and its projects." />
            ) : tasks.loading ? (
              <LoadingRows rows={4} />
            ) : tasks.error ? (
              <Failed error={tasks.error} />
            ) : openTasks.length === 0 ? (
              <EmptyState icon={Flag} title="Nothing open" body="Open tasks for this department's teams appear here." />
            ) : (
              <>
                <ul className="divide-y divide-slate-200 dark:divide-white/10" aria-label="Open work for this department">
                  {openTasks.slice(0, 50).map((t) => (
                    <li key={t.id}>
                      <Link to={`/orgs/${orgId}/projects/${t.projectId}?task=${t.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-white">{t.title}</span>
                        <span className="text-[12px] text-slate-500 dark:text-slate-400">{projectById.get(t.projectId)?.name ?? 'Project'}</span>
                        <StatusBadge status={t.status} />
                        {t.dueDate && <span className="text-[12px] text-slate-500 dark:text-slate-400">Due {shortDate(t.dueDate)}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
                {openTasks.length > 50 && <p className="px-4 py-3 text-[12px] text-slate-500 dark:text-slate-400">Showing 50 of {openTasks.length} open tasks.</p>}
              </>
            )}
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel>
            <PanelHeader title="People" />
            {people.length === 0 ? (
              <EmptyState icon={Users} title="No people yet" body="People in this department's teams appear here." />
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {people.map((id) => (
                  <li key={id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <Avatar name={memberName(id)} className="h-6 w-6 text-[10px]" />
                    <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-200">{memberName(id)}</span>
                    {dept.managerIds.includes(id) && <span className="text-[11px] font-medium text-sky-700 dark:text-sky-300">Manager</span>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>

      <Dialog open={dialog !== null} onOpenChange={(open) => { if (!open) setDialog(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogTitle className="text-lg font-semibold">{dialog === 'sub' ? 'New subdepartment' : 'Edit department'}</DialogTitle>
          <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">Managers are shown on the department page.</DialogDescription>
          {dialog && (
            <DepartmentForm
              key={dialog}
              department={dialog === 'edit' ? dept : null}
              parentId={dialog === 'sub' ? dept.id : undefined}
              departments={departments.data}
              members={members}
              memberName={memberName}
              onDone={() => setDialog(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
