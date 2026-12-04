import { useEffect, useMemo } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Briefcase, ChevronLeft, Building2, LockKeyhole } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { EmptyState, Panel, btnSecondary } from '@/components/app/kit';
import { useMyMembership, useOrgDoc, useOrgMembers } from '@/hooks/useOrgs';
import { cn } from '@/lib/utils';
import { buildOrgCtx, OrgContext } from './orgContext';
import { Failed, LoadingRows, RoleBadge } from './shared';
import OrgDashboard from './OrgDashboard';
import OrgSearch from './OrgSearch';
import OrgSwitcher from './OrgSwitcher';
import NotificationBell from './NotificationBell';
import ProjectsList from './ProjectsList';
import ProjectDetail from './ProjectDetail';
import ReportsPage from './ReportsPage';
import TeamPage from './TeamPage';
import TeamsTab from './TeamsTab';
import DepartmentPage from './DepartmentPage';
import DirectoryPage from './DirectoryPage';
import EmployeePage from './EmployeePage';
import LeavePage from './LeavePage';
import LeaveCalendarPage from './LeaveCalendarPage';
import TodayPage from './TodayPage';
import ChatPage from './ChatPage';
import TimesheetPage from './TimesheetPage';
import PlanPage from './PlanPage';
import PeopleTab from './PeopleTab';
import SettingsTab from './SettingsTab';
import { canSeeReports } from '@/lib/orgLogic';
import { orgProActive } from '@/lib/orgBilling';
import { rememberOrg } from '@/lib/orgScope';
import { useAuth } from '@/contexts/AuthContext';
import { SeatMeter, WithProNote } from './PlanNotes';

/**
 * `gate`: who sees the tab. 'staff' is everyone but guests; 'manage' is owners and admins; 'reports' is owners,
 * admins and managers.
 */
const TABS = [
  { to: '', label: 'Overview', end: true, gate: 'all' },
  { to: 'projects', label: 'Projects', gate: 'all' },
  { to: 'teams', label: 'Teams', gate: 'all' },
  { to: 'people', label: 'People', gate: 'all' },
  { to: 'chat', label: 'Chat', gate: 'all' },
  { to: 'directory', label: 'Directory', gate: 'staff' },
  { to: 'leave', label: 'Leave', gate: 'staff' },
  { to: 'leave-calendar', label: 'Team calendar', gate: 'staff' },
  { to: 'attendance', label: 'Today', gate: 'staff' },
  { to: 'timesheet', label: 'Timesheet', gate: 'staff' },
  { to: 'plan', label: 'Plan', gate: 'staff' },
  { to: 'reports', label: 'Reports', gate: 'reports' },
  { to: 'settings', label: 'Settings', gate: 'manage' },
] as const;

/**
 * One organization: loads the organization, your membership and the member list, refuses people who are not
 * members, and renders the organization's pages with that context. On large screens the sections run down a
 * sidebar; on small ones the same links run across as a scrolling row.
 */
export default function OrgShell() {
  const { orgId = '' } = useParams();
  const { user } = useAuth();
  const uid = user?.id ?? '';
  const org = useOrgDoc(orgId);
  const membership = useMyMembership(orgId);
  const members = useOrgMembers(orgId, !!membership.data);

  // The Personal / Organization switch returns to the organization the person was last in.
  useEffect(() => {
    if (org.data) rememberOrg(orgId);
  }, [orgId, org.data]);

  const ctx = useMemo(
    () => (org.data && membership.data ? buildOrgCtx(orgId, org.data, membership.data.role, uid, members.data) : null),
    [org.data, membership.data, orgId, uid, members.data],
  );

  const title = org.data?.name ?? 'Organization';

  if (org.loading || membership.loading) {
    return <AppLayout title="Organization"><LoadingRows rows={5} /></AppLayout>;
  }
  if (org.error || membership.error) {
    return <AppLayout title="Organization"><Failed error={org.error ?? membership.error} onRetry={() => window.location.reload()} /></AppLayout>;
  }
  if (!org.data) {
    return (
      <AppLayout title="Organization">
        <Panel><EmptyState icon={Building2} title="Organization not found" body="It may have been deleted, or the link is wrong." action={<Link to="/orgs/all" className={btnSecondary}><ChevronLeft className="h-4 w-4" aria-hidden="true" />All organizations</Link>} /></Panel>
      </AppLayout>
    );
  }
  if (!membership.data || !ctx) {
    return (
      <AppLayout title={org.data.name}>
        <Panel><EmptyState icon={LockKeyhole} title="You are not a member of this organization" body="Ask an owner or admin for an invitation or a join code. Your access ends the moment you are removed." action={<Link to="/orgs/all" className={btnSecondary}><ChevronLeft className="h-4 w-4" aria-hidden="true" />All organizations</Link>} /></Panel>
      </AppLayout>
    );
  }

  const base = `/orgs/${orgId}`;
  const pro = orgProActive(org.data.plan, org.data.planExpiresAt ? new Date(org.data.planExpiresAt) : null, new Date());
  const visibleTabs = TABS.filter((t) => t.gate === 'all' || (t.gate === 'staff' ? ctx.staff : t.gate === 'manage' ? ctx.manage : canSeeReports(ctx.role)));
  return (
    <OrgContext.Provider value={ctx}>
      <AppLayout
        title={title}
        actions={(
          <>
            <OrgSearch pages={visibleTabs.map((t) => ({ label: t.label, href: t.to ? `${base}/${t.to}` : base }))} />
            <SeatMeter count={members.data?.length ?? 0} pro={pro} />
            <RoleBadge role={ctx.role} />
            <NotificationBell />
          </>
        )}
      >
        <div className="lg:grid lg:grid-cols-[224px_minmax(0,1fr)] lg:items-start lg:gap-8">
          <aside aria-label="Organization" className="mb-5 min-w-0 space-y-4 lg:sticky lg:top-20 lg:mb-0 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            <div className="flex items-center gap-3">
              {org.data.logoDataUrl ? (
                <img src={org.data.logoDataUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
              ) : (
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#7a54b8]/15 text-[#5b3a94] dark:text-[#c4a6ee]"><Briefcase className="h-5 w-5" /></span>
              )}
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{org.data.name}</p>
                {org.data.description && <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">{org.data.description}</p>}
              </div>
            </div>

            <OrgSwitcher currentOrgId={orgId} />

            <nav aria-label="Organization sections" className="flex gap-1 overflow-x-auto border-b border-slate-200 pb-2 dark:border-white/10 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:border-b-0 lg:pb-0">
              {visibleTabs.map((t) => (
                <NavLink
                  key={t.label}
                  to={t.to ? `${base}/${t.to}` : base}
                  end={'end' in t ? t.end : false}
                  className={({ isActive }) => cn(
                    'relative flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg px-3 text-[14px] font-medium transition-colors',
                    isActive
                      ? 'bg-[#7a54b8]/10 text-[#5f3d9c] dark:bg-[#b79cff]/10 dark:text-[#cdbbff]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100',
                  )}
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span aria-hidden="true" className="absolute bottom-2 left-0 top-2 hidden w-[3px] rounded-full bg-[#7a54b8] dark:bg-[#b79cff] lg:block" />}
                      {t.label}
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            <Link to="/orgs/all" className="flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200">
              <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />All organizations
            </Link>
          </aside>

          <div className="min-w-0 space-y-5">
            <Routes>
              <Route index element={<OrgDashboard />} />
              <Route path="projects" element={<ProjectsList />} />
              <Route path="projects/:projectId" element={<ProjectDetail />} />
              <Route path="teams" element={<TeamsTab />} />
              <Route path="teams/:teamId" element={<TeamPage />} />
              <Route path="departments/:departmentId" element={<DepartmentPage />} />
              <Route path="people" element={<PeopleTab />} />
              <Route path="chat" element={<WithProNote feature="Chat rooms"><ChatPage /></WithProNote>} />
              <Route path="directory" element={ctx.staff ? <WithProNote feature="Employee records"><DirectoryPage /></WithProNote> : <Navigate to={base} replace />} />
              <Route path="directory/:uid" element={ctx.staff ? <EmployeePage /> : <Navigate to={base} replace />} />
              <Route path="leave" element={ctx.staff ? <WithProNote feature="Leave requests"><LeavePage /></WithProNote> : <Navigate to={base} replace />} />
              <Route path="leave-calendar" element={ctx.staff ? <LeaveCalendarPage /> : <Navigate to={base} replace />} />
              <Route path="attendance" element={ctx.staff ? <WithProNote feature="Attendance"><TodayPage /></WithProNote> : <Navigate to={base} replace />} />
              <Route path="timesheet" element={ctx.staff ? <TimesheetPage /> : <Navigate to={base} replace />} />
              <Route path="plan" element={ctx.staff ? <PlanPage /> : <Navigate to={base} replace />} />
              <Route path="reports" element={canSeeReports(ctx.role) ? <ReportsPage /> : <Navigate to={base} replace />} />
              <Route path="settings" element={ctx.manage ? <SettingsTab /> : <Navigate to={base} replace />} />
              <Route path="*" element={<Navigate to={base} replace />} />
            </Routes>
          </div>
        </div>
      </AppLayout>
    </OrgContext.Provider>
  );
}
