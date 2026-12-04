import { useMemo } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Briefcase, ChevronLeft, Building2, LockKeyhole } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { EmptyState, Panel, btnSecondary } from '@/components/app/kit';
import { useAuth } from '@/contexts/AuthContext';
import { useMyMembership, useOrgDoc, useOrgMembers } from '@/hooks/useOrgs';
import { cn } from '@/lib/utils';
import { buildOrgCtx, OrgContext } from './orgContext';
import { Avatar, Failed, LoadingRows, RoleBadge } from './shared';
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
import AttendancePage from './AttendancePage';
import ChatPage from './ChatPage';
import TimesheetPage from './TimesheetPage';
import PlanPage from './PlanPage';
import PeopleTab from './PeopleTab';
import SettingsTab from './SettingsTab';
import { canSeeReports } from '@/lib/orgLogic';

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
  { to: 'attendance', label: 'Attendance', gate: 'staff' },
  { to: 'timesheet', label: 'Timesheet', gate: 'staff' },
  { to: 'plan', label: 'Plan', gate: 'staff' },
  { to: 'reports', label: 'Reports', gate: 'reports' },
  { to: 'settings', label: 'Settings', gate: 'manage' },
] as const;

/**
 * One organization: loads the organization, your membership and the member list, refuses people who are not
 * members, and renders the organization's pages with that context.
 */
export default function OrgShell() {
  const { orgId = '' } = useParams();
  const { user } = useAuth();
  const uid = user?.id ?? '';
  const org = useOrgDoc(orgId);
  const membership = useMyMembership(orgId);
  const members = useOrgMembers(orgId, !!membership.data);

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
        <Panel><EmptyState icon={Building2} title="Organization not found" body="It may have been deleted, or the link is wrong." action={<Link to="/orgs" className={btnSecondary}><ChevronLeft className="h-4 w-4" aria-hidden="true" />All organizations</Link>} /></Panel>
      </AppLayout>
    );
  }
  if (!membership.data || !ctx) {
    return (
      <AppLayout title={org.data.name}>
        <Panel><EmptyState icon={LockKeyhole} title="You are not a member of this organization" body="Ask an owner or admin for an invitation or a join code. Your access ends the moment you are removed." action={<Link to="/orgs" className={btnSecondary}><ChevronLeft className="h-4 w-4" aria-hidden="true" />All organizations</Link>} /></Panel>
      </AppLayout>
    );
  }

  const base = `/orgs/${orgId}`;
  const visibleTabs = TABS.filter((t) => t.gate === 'all' || (t.gate === 'staff' ? ctx.staff : t.gate === 'manage' ? ctx.manage : canSeeReports(ctx.role)));
  return (
    <OrgContext.Provider value={ctx}>
      <AppLayout
        title={title}
        actions={<RoleBadge role={ctx.role} />}
      >
        <div className="space-y-5">
          <header className="flex flex-wrap items-center gap-3">
            {org.data.logoDataUrl ? (
              <img src={org.data.logoDataUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
            ) : (
              <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#7a54b8]/15 text-[#5b3a94] dark:text-[#c4a6ee]"><Briefcase className="h-5 w-5" /></span>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-semibold text-slate-900 dark:text-white">{org.data.name}</h1>
              {org.data.description && <p className="truncate text-sm text-slate-500 dark:text-slate-400">{org.data.description}</p>}
            </div>
            <OrgSearch pages={visibleTabs.map((t) => ({ label: t.label, href: t.to ? `${base}/${t.to}` : base }))} />
            <OrgSwitcher currentOrgId={orgId} />
            <NotificationBell />
            <Avatar name={ctx.memberName(uid)} className="h-8 w-8" />
          </header>

          <nav aria-label="Organization sections" className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-white/10">
            {visibleTabs.map((t) => (
              <NavLink
                key={t.label}
                to={t.to ? `${base}/${t.to}` : base}
                end={'end' in t ? t.end : false}
                className={({ isActive }) => cn(
                  '-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive ? 'border-[#7a54b8] text-slate-900 dark:text-white' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200',
                )}
              >
                {t.label}
              </NavLink>
            ))}
          </nav>

          <Routes>
            <Route index element={<OrgDashboard />} />
            <Route path="projects" element={<ProjectsList />} />
            <Route path="projects/:projectId" element={<ProjectDetail />} />
            <Route path="teams" element={<TeamsTab />} />
            <Route path="teams/:teamId" element={<TeamPage />} />
            <Route path="departments/:departmentId" element={<DepartmentPage />} />
            <Route path="people" element={<PeopleTab />} />
            <Route path="chat" element={<ChatPage />} />
            <Route path="directory" element={ctx.staff ? <DirectoryPage /> : <Navigate to={base} replace />} />
            <Route path="directory/:uid" element={ctx.staff ? <EmployeePage /> : <Navigate to={base} replace />} />
            <Route path="leave" element={ctx.staff ? <LeavePage /> : <Navigate to={base} replace />} />
            <Route path="leave-calendar" element={ctx.staff ? <LeaveCalendarPage /> : <Navigate to={base} replace />} />
            <Route path="attendance" element={ctx.staff ? <AttendancePage /> : <Navigate to={base} replace />} />
            <Route path="timesheet" element={ctx.staff ? <TimesheetPage /> : <Navigate to={base} replace />} />
            <Route path="plan" element={ctx.staff ? <PlanPage /> : <Navigate to={base} replace />} />
            <Route path="reports" element={canSeeReports(ctx.role) ? <ReportsPage /> : <Navigate to={base} replace />} />
            <Route path="settings" element={ctx.manage ? <SettingsTab /> : <Navigate to={base} replace />} />
            <Route path="*" element={<Navigate to={base} replace />} />
          </Routes>
        </div>
      </AppLayout>
    </OrgContext.Provider>
  );
}
