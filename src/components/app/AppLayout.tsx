import { ReactNode, useEffect, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CheckSquare,
  ChevronsLeft,
  ChevronsRight,
  FileText,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  ListChecks,
  Moon,
  Building2,
  Settings as SettingsIcon,
  Sun,
  CalendarDays,
  Target,
  Timer,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { useFocus } from '@/contexts/FocusContext';
import { ProductivityButton } from '@/components/activation/ProductivityPopup';
import { formatClock } from '@/lib/focusTimer';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import logo from '@/assets/logo.png';
import { cn } from '@/lib/utils';
import { rememberedOrgId } from '@/lib/orgScope';

/** Only routes that exist and work in the web app. Organizations are reached with the Personal / Organization switch. */
const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/groups', label: 'Teams', icon: Users },
  { to: '/my-work', label: 'My work', icon: ListChecks },
  { to: '/notes', label: 'Notes', icon: FileText },
  { to: '/milestones', label: 'Milestones', icon: Target },
  { to: '/clock', label: 'Focus', icon: Timer },
  { to: '/analytics', label: 'Insights', icon: LineChart },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
] as const;

const COLLAPSE_KEY = 'taskmate_sidebar_collapsed';

const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
};

/** Personal or Organization: one app, switched between your own pages and an organization's pages. */
const ScopeSwitch = ({ orgMode }: { orgMode: boolean }) => {
  const lastOrg = rememberedOrgId();
  const segment = (active: boolean) =>
    cn(
      'flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors',
      active ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
    );
  return (
    <nav aria-label="Workspace" className="flex shrink-0 items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-white/5">
      <Link to="/dashboard" aria-label="Personal" aria-current={orgMode ? undefined : 'page'} className={segment(!orgMode)}>
        <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Personal</span>
      </Link>
      <Link to={lastOrg ? `/orgs/${lastOrg}` : '/orgs'} aria-label="Organization" aria-current={orgMode ? 'page' : undefined} className={segment(orgMode)}>
        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Organization</span>
      </Link>
    </nav>
  );
};

/* ----------------------------------------------------------------- pieces */

const NavList = ({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) => (
  <nav aria-label="Main" className="flex flex-col gap-0.5 px-3">
    {NAV.map(({ to, label, icon: Icon }) => (
      <NavLink
        key={to}
        to={to}
        onClick={onNavigate}
        title={collapsed ? label : undefined}
        aria-label={collapsed ? label : undefined}
        className={({ isActive }) =>
          cn(
            'group relative flex h-10 items-center gap-3 rounded-lg px-3 text-[14px] font-medium transition-colors',
            collapsed && 'justify-center px-0',
            isActive
              ? 'bg-[#7a54b8]/10 text-[#5f3d9c] dark:bg-[#b79cff]/10 dark:text-[#cdbbff]'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100',
          )
        }
      >
        {({ isActive }) => (
          <>
            {isActive && <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[#7a54b8] dark:bg-[#b79cff]" />}
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">{label}</span>}
          </>
        )}
      </NavLink>
    ))}
  </nav>
);

const PlanBadge = ({ compact = false }: { compact?: boolean }) => {
  const { entitlement, loading } = useEntitlement();
  const { openGate } = useUpgradeGate();
  if (loading) return <span className="h-6 w-14 animate-pulse rounded-full bg-slate-200 dark:bg-white/10" aria-hidden="true" />;
  if (entitlement.isUnverified)
    return (
      <span className="rounded-full border border-amber-300/60 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300" title="We could not verify your plan. Changes are paused.">
        Plan unverified
      </span>
    );
  if (entitlement.isPro)
    return (
      <span className="rounded-full bg-[#7a54b8] px-2.5 py-0.5 text-xs font-semibold text-white" title={entitlement.endsAt ? `Pro until ${entitlement.endsAt.toLocaleDateString()}` : 'TaskMate Pro'}>
        Pro
      </span>
    );
  return (
    <button
      type="button"
      onClick={() => openGate({ kind: 'feature', name: 'TaskMate Pro', description: 'Free accounts can create and manage tasks and teams on the web, with 2 notes and 1 milestone. Pro adds deadlines, extra reminders and location reminders, and removes the limits.' })}
      className="rounded-full border border-slate-300 px-2.5 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/5"
    >
      {compact ? 'Free' : 'Free · Upgrade'}
    </button>
  );
};

const UserMenu = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const initial = (user?.displayName || user?.email || '?').trim().charAt(0).toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-slate-200 text-sm font-semibold text-slate-700 outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-[#7a54b8] dark:bg-white/10 dark:text-slate-200"
      >
        {user?.photoURL ? <img src={user.photoURL} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : initial}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium">{user?.displayName}</p>
          <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/dashboard?guide=1')}>
          <BookOpen className="mr-2 h-4 w-4" /> Setup guide
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate('/settings')}>
          <SettingsIcon className="mr-2 h-4 w-4" /> Settings
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** Shows a running timer on every page so it is never forgotten; links back to Focus. */
const FocusPill = () => {
  const f = useFocus();
  if (!f.anyRunning) return null;
  const pomo = f.pomo.status === 'running';
  return (
    <Link to="/clock" aria-label={`${pomo ? 'Pomodoro' : 'Stopwatch'} running, ${formatClock(pomo ? f.pomo.secondsLeft : f.sw.seconds)}. Open Focus`} className="hidden items-center gap-1.5 rounded-full border border-[#7a54b8]/30 bg-[#7a54b8]/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-[#5f3d9c] dark:text-[#cdbbff] sm:flex">
      <Timer className="h-3.5 w-3.5" aria-hidden="true" /> {formatClock(pomo ? f.pomo.secondsLeft : f.sw.seconds)}
    </Link>
  );
};

/* ----------------------------------------------------------------- layout */

interface AppLayoutProps {
  children: ReactNode;
  /** Becomes the page <h1> in the top bar (each page has exactly one). */
  title: string;
  /** Contextual page actions shown in the top bar. */
  actions?: ReactNode;
  isZenMode?: boolean;
  /** Remove the content max-width/padding (editor style pages). */
  fullBleed?: boolean;
}

const AppLayout = ({ children, title, actions, isZenMode, fullBleed }: AppLayoutProps) => {
  const { theme, toggleTheme } = useTheme();
  // Organization pages take the whole width: no personal sidebar, and their own tabs run across the top.
  const orgMode = useLocation().pathname.startsWith('/orgs');
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    document.title = `${title} | TaskMate`;
  }, [title]);

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
        /* storage unavailable */
      }
      return !c;
    });

  const sidebarW = collapsed ? 'lg:w-[72px]' : 'lg:w-[248px]';
  const contentPad = collapsed ? 'lg:pl-[72px]' : 'lg:pl-[248px]';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0c0c11] dark:text-slate-100">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow dark:focus:bg-slate-900">
        Skip to content
      </a>

      {!isZenMode && !orgMode && (
        <aside className={cn('fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-slate-200 bg-white transition-[width] duration-200 dark:border-white/10 dark:bg-[#101016] lg:flex', sidebarW)}>
          <Link to="/dashboard" className={cn('flex h-14 shrink-0 items-center gap-2.5 px-5', collapsed && 'justify-center px-0')} aria-label="TaskMate dashboard">
            <img src={logo} alt="" width={28} height={28} className="h-7 w-7 rounded-lg" />
            {!collapsed && <span className="font-display text-[17px] font-semibold tracking-tight">TaskMate</span>}
          </Link>
          <div className="flex-1 overflow-y-auto py-3">
            <NavList collapsed={collapsed} />
          </div>
          <div className="border-t border-slate-200 p-3 dark:border-white/10">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-pressed={collapsed}
              className={cn('flex h-9 w-full items-center gap-2 rounded-lg px-3 text-[13px] text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5', collapsed && 'justify-center px-0')}
            >
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
            </button>
          </div>
        </aside>
      )}

      <div className={cn(!isZenMode && !orgMode && contentPad, 'transition-[padding] duration-200')}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-white/10 dark:bg-[#0c0c11]/90 sm:px-6">
          {!isZenMode && !orgMode && (
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open navigation"
              className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          {!isZenMode && orgMode && (
            <Link to="/dashboard" aria-label="TaskMate dashboard" className="flex shrink-0 items-center">
              <img src={logo} alt="" width={28} height={28} className="h-7 w-7 rounded-lg" />
            </Link>
          )}
          {!isZenMode && <ScopeSwitch orgMode={orgMode} />}
          <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight">{title}</h1>
          <div className="flex items-center gap-2 sm:gap-3">
            <FocusPill />
            {actions}
            <PlanBadge compact />
            <ProductivityButton />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
            >
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <UserMenu />
          </div>
        </header>

        <main id="main" className={cn(fullBleed ? '' : orgMode ? 'mx-auto w-full max-w-[1360px] px-4 py-6 sm:px-6 sm:py-8' : 'mx-auto w-full max-w-[1120px] px-4 py-6 sm:px-6 sm:py-8')}>{children}</main>
      </div>

      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent side="left" className="w-[280px] border-slate-200 bg-white p-0 dark:border-white/10 dark:bg-[#101016]">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">Go to another section of TaskMate</SheetDescription>
          <div className="flex h-14 items-center gap-2.5 px-5">
            <img src={logo} alt="" width={28} height={28} className="h-7 w-7 rounded-lg" />
            <span className="font-display text-[17px] font-semibold tracking-tight">TaskMate</span>
          </div>
          <div className="py-3">
            <NavList collapsed={false} onNavigate={() => setDrawer(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default AppLayout;
