import { Link } from 'react-router-dom';
import { Activity, Briefcase, ListChecks, Users } from 'lucide-react';
import { EmptyState, Panel, PanelHeader, btnPrimary, btnSecondary } from '@/components/app/kit';
import { useAbsences, useActivity, useAssignedToMe, useEmployees, useLeaveQueue, useMyEntries, useProjects } from '@/hooks/useOrgs';
import { useProjectProgress } from '@/hooks/useProjectProgress';
import { orgProActive } from '@/lib/orgBilling';
import { BUCKET_LABEL, countBuckets, taskBucket, sortTasks, ymd, type TaskBucket } from '@/lib/orgLogic';
import { formatMinutes } from '@/lib/orgAttendance';
import { absencesOn } from '@/lib/orgLeave';
import { mondayOf, weekDays } from '@/lib/orgPlan';
import { useOrg } from './orgContext';
import { Avatar, Failed, LoadingRows, ProgressBar, Stat } from './shared';
import { dateTime, shortDate } from './format';
import TaskRow from './TaskRow';

/** Owners and admins: the Org Pro status, with a button to the Settings page where it is bought and managed. */
function OrgProCard() {
  const { orgId, org } = useOrg();
  const expires = org.planExpiresAt ? new Date(org.planExpiresAt) : null;
  const active = orgProActive(org.plan, expires, new Date());
  return (
    <Panel>
      <PanelHeader title="Org Pro" />
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-sm text-slate-700 dark:text-slate-300">
          {active && expires
            ? `Active until ${expires.toLocaleDateString()}.`
            : 'Not active. Buy Org Pro for the whole team, billed monthly, every 6 months or yearly.'}
        </p>
        <Link to={`/orgs/${orgId}/settings`} className={btnPrimary}>{active ? 'Manage Org Pro' : 'Buy Org Pro'}</Link>
      </div>
    </Panel>
  );
}

export default function OrgDashboard() {
  const { orgId, org, role, staff, manage, members, memberName, uid } = useOrg();
  const projects = useProjects(orgId, staff);
  const assigned = useAssignedToMe();
  const activity = useActivity(orgId, staff);
  const progress = useProjectProgress(orgId, projects.data.map((p) => p.id), staff);

  const now = new Date();
  const today = ymd();
  const week = weekDays(mondayOf(now));
  const approver = role === 'owner' || role === 'admin' || role === 'manager';
  const everyone = role === 'owner' || role === 'admin';
  const employees = useEmployees(orgId, approver);
  // Owners and admins see every pending request; a manager sees the requests of the people who report to them.
  const reportUids = employees.data.filter((e) => e.reportingManagerId === uid && e.status === 'active').map((e) => e.uid);
  const queue = useLeaveQueue(orgId, everyone ? 'all' : reportUids, approver && (everyone || reportUids.length > 0));
  const myEntries = useMyEntries(orgId, week[0], week[week.length - 1], staff);
  const absences = useAbsences(orgId, String(now.getFullYear()), staff);
  const trackedThisWeek = myEntries.data.reduce((sum, e) => sum + e.minutes, 0);
  const outToday = absencesOn(absences.data, today).length;
  const toApprove = queue.data.filter((r) => r.status === 'pending').length;
  const overBudget = projects.data.filter((p) => p.budgetMinutes !== null && (progress[p.id]?.logged ?? 0) > p.budgetMinutes).length;
  const mine = assigned.data.filter((t) => t.orgId === orgId);
  const open = mine.filter((t) => t.status !== 'done');
  const buckets = countBuckets(open, today);
  const active = projects.data.filter((p) => p.status === 'active' || p.status === 'planned');
  const projectName = (id: string) => projects.data.find((p) => p.id === id)?.name ?? 'Project';
  const dueSoon = sortTasks(open.filter((t) => ['overdue', 'today', 'upcoming'].includes(taskBucket(t, today)))).slice(0, 8);

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        {manage && <OrgProCard />}
        <section aria-label="Summary" className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Active projects" value={projects.loading ? '…' : active.length} />
          <Stat label="Open tasks for me" value={assigned.loading ? '…' : open.length} />
          <Stat label="Overdue for me" value={buckets.overdue} tone={buckets.overdue > 0 ? 'warn' : undefined} />
          <Stat label="People" value={members.length} />
        </section>

        {staff && (
          <section aria-label="This week" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Tracked this week" value={myEntries.loading ? '…' : formatMinutes(trackedThisWeek)} />
            <Stat label="Out today" value={absences.loading ? '…' : outToday} />
            <Stat label="Over budget" value={projects.loading ? '…' : overBudget} tone={overBudget > 0 ? 'warn' : undefined} />
            {approver && <Stat label="Leave to approve" value={queue.loading ? '…' : toApprove} tone={toApprove > 0 ? 'warn' : undefined} />}
          </section>
        )}

        <Panel>
          <PanelHeader title="Projects" action={<Link to={`/orgs/${orgId}/projects`} className="text-[13px] font-medium text-[#5b3a94] hover:underline dark:text-[#c4a6ee]">View all</Link>} />
          {projects.loading ? (
            <LoadingRows rows={3} />
          ) : projects.error ? (
            <div className="p-4"><Failed error={projects.error} /></div>
          ) : projects.data.length === 0 ? (
            <EmptyState icon={Briefcase} title="No projects yet" body={staff ? 'Create a project to group tasks, set a team and track progress.' : 'You have not been added to a project yet.'} action={staff ? <Link to={`/orgs/${orgId}/projects`} className={btnSecondary}>Go to projects</Link> : undefined} />
          ) : (
            <ul className="grid gap-px bg-slate-200 sm:grid-cols-2 dark:bg-white/10">
              {projects.data.slice(0, 6).map((p) => (
                <li key={p.id} className="bg-white p-4 dark:bg-[#12121a]">
                  <Link to={`/orgs/${orgId}/projects/${p.id}`} className="text-[15px] font-semibold text-slate-900 hover:text-[#5b3a94] dark:text-white dark:hover:text-[#c4a6ee]">{p.name}</Link>
                  <p className="mt-0.5 text-[12px] capitalize text-slate-500 dark:text-slate-400">{p.status.replace('_', ' ')}{p.endDate ? ` · due ${shortDate(p.endDate)}` : ''}</p>
                  {staff && progress[p.id] ? (
                    <div className="mt-3 space-y-1.5">
                      <ProgressBar percent={progress[p.id].percent} />
                      <p className="text-[12px] text-slate-500 dark:text-slate-400">{progress[p.id].done} of {progress[p.id].total} tasks done</p>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHeader title="My work here" action={<Link to="/my-work" className="text-[13px] font-medium text-[#5b3a94] hover:underline dark:text-[#c4a6ee]">All my work</Link>} />
          {assigned.loading ? (
            <LoadingRows rows={3} />
          ) : assigned.error ? (
            <div className="p-4"><Failed error={assigned.error} /></div>
          ) : dueSoon.length === 0 ? (
            <EmptyState icon={ListChecks} title="Nothing due in the next 7 days" body="Tasks assigned to you in this organization that are overdue or due soon appear here." />
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/10">
              {dueSoon.map((t) => {
                const bucket: TaskBucket = taskBucket(t, today);
                return (
                  <TaskRow
                    key={t.id}
                    task={t}
                    projectName={projectName(t.projectId)}
                    href={`/orgs/${orgId}/projects/${t.projectId}?task=${t.id}`}
                    overdue={bucket === 'overdue'}
                  />
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <aside className="space-y-5">
        <Panel>
          <PanelHeader title="Organization" />
          <div className="space-y-3 p-4 text-sm">
            <p className="text-slate-600 dark:text-slate-300">{org.description || 'No description yet.'}</p>
            <dl className="grid grid-cols-2 gap-2 text-[13px]">
              <dt className="text-slate-500 dark:text-slate-400">Created</dt>
              <dd className="text-slate-900 dark:text-white">{dateTime(org.createdAt) || '—'}</dd>
              <dt className="text-slate-500 dark:text-slate-400">Time tracking</dt>
              <dd className="text-slate-900 dark:text-white">{org.timeTrackingEnabled ? 'On' : 'Off'}</dd>
              <dt className="text-slate-500 dark:text-slate-400">You</dt>
              <dd className="flex items-center gap-2 text-slate-900 dark:text-white"><Avatar name={memberName(uid)} className="h-5 w-5 text-[9px]" />{memberName(uid)}</dd>
            </dl>
          </div>
        </Panel>

        {staff && (
          <Panel>
            <PanelHeader title="Activity" action={<Activity className="h-4 w-4 text-slate-400" aria-hidden="true" />} />
            {activity.loading ? (
              <LoadingRows rows={4} />
            ) : activity.error ? (
              <div className="p-4"><Failed error={activity.error} /></div>
            ) : activity.data.length === 0 ? (
              <EmptyState icon={Users} title="No activity yet" body="Project, task and membership changes show up here as they happen." />
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10">
                {activity.data.slice(0, 20).map((a) => (
                  <li key={a.id} className="px-4 py-3 text-[13px]">
                    <p className="text-slate-800 dark:text-slate-200">{a.summary}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{a.actorName || memberName(a.actorId)} · {dateTime(a.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {open.length > 0 && (
          <Panel>
            <PanelHeader title="Your open tasks" />
            <ul className="space-y-2 p-4 text-[13px]">
              {(['overdue', 'today', 'upcoming', 'later', 'no_date'] as const).filter((b) => buckets[b] > 0).map((b) => (
                <li key={b} className="flex justify-between text-slate-700 dark:text-slate-300"><span>{BUCKET_LABEL[b]}</span><span className="font-semibold">{buckets[b]}</span></li>
              ))}
            </ul>
          </Panel>
        )}
      </aside>
    </div>
  );
}
