import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Plus } from 'lucide-react';
import { EmptyState, Panel, btnPrimary } from '@/components/app/kit';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useProjects } from '@/hooks/useOrgs';
import { useProjectProgress } from '@/hooks/useProjectProgress';
import type { ProjectStatus } from '@/data/orgsRepo';
import { PROJECT_STATUS_LABEL, canCreateProject } from '@/lib/orgLogic';
import { useOrg } from './orgContext';
import ProjectForm from './ProjectForm';
import { Failed, LoadingRows, ProgressBar, PriorityBadge } from './shared';
import { shortDate } from './format';

const FILTERS: Array<'all' | ProjectStatus> = ['all', 'active', 'planned', 'on_hold', 'completed', 'archived'];

export default function ProjectsList() {
  const { orgId, role, staff, memberName } = useOrg();
  const projects = useProjects(orgId, staff);
  const progress = useProjectProgress(orgId, projects.data.map((p) => p.id), staff);
  const [filter, setFilter] = useState<'all' | ProjectStatus>('all');
  const [creating, setCreating] = useState(false);
  const canCreate = canCreateProject(role);
  const shown = projects.data.filter((p) => filter === 'all' || p.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter projects by status" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3 py-1 text-[13px] font-medium transition-colors ${filter === f ? 'border-[#7a54b8] bg-[#7a54b8]/10 text-[#5b3a94] dark:text-[#c4a6ee]' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5'}`}
            >
              {f === 'all' ? 'All' : PROJECT_STATUS_LABEL[f]}
            </button>
          ))}
        </div>
        {canCreate && (
          <button type="button" onClick={() => setCreating(true)} className={btnPrimary}><Plus className="h-4 w-4" aria-hidden="true" />New project</button>
        )}
      </div>

      <Panel>
        {projects.loading ? (
          <LoadingRows rows={4} />
        ) : projects.error ? (
          <div className="p-4"><Failed error={projects.error} /></div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title={projects.data.length === 0 ? 'No projects yet' : 'No projects with this status'}
            body={projects.data.length === 0 ? (canCreate ? 'Create a project, add its team and members, then break the work into tasks.' : 'Projects you are added to appear here.') : 'Try another status.'}
            action={projects.data.length === 0 && canCreate ? <button type="button" onClick={() => setCreating(true)} className={btnPrimary}>New project</button> : undefined}
          />
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-white/10">
            {shown.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <Link to={`/orgs/${orgId}/projects/${p.id}`} className="block truncate text-[15px] font-semibold text-slate-900 hover:text-[#5b3a94] dark:text-white dark:hover:text-[#c4a6ee]">{p.name}</Link>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {PROJECT_STATUS_LABEL[p.status]}
                    {p.managerId ? ` · Manager ${memberName(p.managerId)}` : ''}
                    {p.endDate ? ` · Due ${shortDate(p.endDate)}` : ''}
                  </p>
                </div>
                <PriorityBadge priority={p.priority} />
                <div className="w-40">
                  {staff && progress[p.id] ? (
                    <>
                      <ProgressBar percent={progress[p.id].percent} />
                      <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">{progress[p.id].done} of {progress[p.id].total} done</p>
                    </>
                  ) : (
                    <p className="text-[12px] text-slate-400">Progress for staff</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogTitle className="text-lg font-semibold">New project</DialogTitle>
          <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">Projects group tasks. Guests see only the projects they are added to.</DialogDescription>
          <ProjectForm onDone={() => setCreating(false)} onCancel={() => setCreating(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
