import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ListChecks } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { EmptyState, Panel, PanelHeader, btnPrimary } from '@/components/app/kit';
import type { OrgTask } from '@/data/orgsRepo';
import { useAssignedToMe, useCreatedByMe, useMyOrgs, useProjectNames } from '@/hooks/useOrgs';
import { BUCKET_LABEL, isStaff, sortTasks, taskBucket, ymd, type TaskBucket } from '@/lib/orgLogic';
import { Failed, LoadingRows } from './shared';
import TaskRow from './TaskRow';

const ORDER: TaskBucket[] = ['overdue', 'today', 'upcoming', 'later', 'no_date', 'done'];
type Tab = 'assigned' | 'created';

/** Your tasks across the organizations you belong to: assigned to you, or created by you in one organization. */
export default function MyWork() {
  const mine = useMyOrgs();
  const orgs = mine.data;
  const [tab, setTab] = useState<Tab>('assigned');
  const [chosenOrg, setChosenOrg] = useState('');

  const orgIds = useMemo(() => new Set(orgs.map((r) => r.org.id)), [orgs]);
  const orgName = useMemo(() => new Map(orgs.map((r) => [r.org.id, r.org.name])), [orgs]);
  const createdOrgId = orgIds.has(chosenOrg) ? chosenOrg : (orgs[0]?.org.id ?? '');

  const assigned = useAssignedToMe();
  const created = useCreatedByMe(tab === 'created' ? createdOrgId : '');
  const names = useProjectNames(orgs.map((r) => ({ orgId: r.org.id, staff: isStaff(r.role) })));

  const source = tab === 'assigned' ? assigned : created;
  // Only organizations you still belong to: a removed member can still hold a stale assignment until it is cleared.
  const tasks = useMemo(() => source.data.filter((t) => orgIds.has(t.orgId)), [source.data, orgIds]);
  const today = ymd();
  const groups = useMemo(() => {
    const map = new Map<TaskBucket, OrgTask[]>(ORDER.map((b) => [b, []]));
    for (const t of tasks) map.get(taskBucket(t, today))?.push(t);
    return map;
  }, [tasks, today]);

  const open = tasks.filter((t) => t.status !== 'done').length;

  let body: ReactNode;
  if (mine.error) {
    body = <Failed error={mine.error} />;
  } else if (mine.loading) {
    body = <LoadingRows rows={4} />;
  } else if (orgs.length === 0) {
    body = (
      <Panel>
        <EmptyState
          icon={ListChecks}
          title="No organization yet"
          body="My work lists the tasks of the organizations you belong to. Join or create one first."
          action={<Link to="/orgs" className={btnPrimary}>Go to organizations</Link>}
        />
      </Panel>
    );
  } else if (source.error) {
    body = <Failed error={source.error} />;
  } else if (source.loading) {
    body = <LoadingRows rows={4} />;
  } else if (tasks.length === 0) {
    body = (
      <Panel>
        <EmptyState
          icon={ListChecks}
          title={tab === 'assigned' ? 'Nothing is assigned to you' : 'You have not created any tasks here'}
          body={tab === 'assigned' ? 'Tasks assigned to you in your organizations appear here, grouped by due date.' : 'Tasks you create in this organization appear here.'}
        />
      </Panel>
    );
  } else {
    body = (
      <div className="space-y-5">
        <p className="text-[13px] text-slate-500 dark:text-slate-400">{open} open · {tasks.length - open} done</p>
        {ORDER.filter((b) => (groups.get(b)?.length ?? 0) > 0).map((b) => {
          const items = sortTasks(groups.get(b) ?? []);
          return (
            <Panel key={b}>
              <PanelHeader title={`${BUCKET_LABEL[b]} · ${items.length}`} />
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {items.map((t) => {
                  const projectLabel = names.get(`${t.orgId}/${t.projectId}`);
                  const org = orgName.get(t.orgId);
                  return (
                    <TaskRow
                      key={`${t.orgId}/${t.id}`}
                      task={t}
                      projectName={[org, projectLabel].filter(Boolean).join(' · ') || undefined}
                      href={`/orgs/${t.orgId}/projects/${t.projectId}?task=${t.id}`}
                      overdue={b === 'overdue'}
                    />
                  );
                })}
              </ul>
            </Panel>
          );
        })}
      </div>
    );
  }

  return (
    <AppLayout title="My work">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-white/5" role="group" aria-label="Which tasks to show">
            <TabButton active={tab === 'assigned'} onClick={() => setTab('assigned')}>Assigned to me</TabButton>
            <TabButton active={tab === 'created'} onClick={() => setTab('created')}>Created by me</TabButton>
          </div>
          {tab === 'created' && orgs.length > 1 && (
            <select
              aria-label="Organization"
              value={createdOrgId}
              onChange={(e) => setChosenOrg(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-white/15 dark:bg-[#0f0f16] dark:text-slate-100"
            >
              {orgs.map((r) => <option key={r.org.id} value={r.org.id}>{r.org.name}</option>)}
            </select>
          )}
        </div>
        {body}
      </div>
    </AppLayout>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${active ? 'bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}
    >
      {children}
    </button>
  );
}
