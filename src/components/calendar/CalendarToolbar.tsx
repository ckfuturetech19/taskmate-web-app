import type { ReactNode } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, PanelLeft, Search, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { CALENDAR_VIEWS, type CalendarView } from '@/lib/calendarUtils';
import type { CalendarPrefs, CalendarSurface } from '@/lib/calendarPrefs';
import CreateMenu from './CreateMenu';
import type { PopupAnchor } from './DayPopup';
import MiniMonth from './MiniMonth';
import SurfaceToggle from './SurfaceToggle';

interface CalendarToolbarProps {
  title: string;
  anchor: Date;
  view: CalendarView;
  prefs: CalendarPrefs;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onView: (view: CalendarView) => void;
  onToday: () => void;
  onPrev: () => void;
  onNext: () => void;
  onPickDate: (d: Date) => void;
  onGoToDate: () => void;
  onCreate: () => void;
  /** The Create menu's Task item: opens the task popup beside the button. */
  onCreateTask: (anchor: PopupAnchor | null) => void;
  onNewBookingPage: () => void;
  onPref: (patch: Partial<CalendarPrefs>) => void;
  surface: CalendarSurface;
  onSurface: (surface: CalendarSurface) => void;
  /** Opens Search, Settings or Trash in place of the calendar. */
  onScreen: (screen: 'search' | 'settings' | 'trash') => void;
  onPrint: () => void;
  onShortcuts: () => void;
  onAppearance: () => void;
  /** Google sync control, rendered at the right of the bar. */
  syncSlot?: ReactNode;
}

const viewLabel = (view: CalendarView, customDays: number) => (view === 'custom' ? `Custom (${customDays} days)` : CALENDAR_VIEWS.find((v) => v.id === view)?.label ?? '');

/** Top bar of the calendar surface: sidebar toggle, Today, arrows, title, view switcher and settings. */
export default function CalendarToolbar(props: CalendarToolbarProps) {
  const { title, anchor, view, prefs, sidebarOpen, onToggleSidebar, onView, onToday, onPrev, onNext, onPickDate, onGoToDate, onCreate, onCreateTask, onNewBookingPage, onPref, surface, onSurface, onScreen, onPrint, onShortcuts, onAppearance, syncSlot } = props;
  const weekendsDisabled = view === 'day';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="ghost"
        size="icon"
        aria-label={sidebarOpen ? 'Hide side panel' : 'Show side panel'}
        title={sidebarOpen ? 'Hide side panel' : 'Show side panel'}
        aria-expanded={sidebarOpen}
        onClick={onToggleSidebar}
        className="rounded-full"
      >
        <PanelLeft className="h-5 w-5" />
      </Button>

      {!sidebarOpen && <CreateMenu onEvent={onCreate} onTask={onCreateTask} onSchedule={onNewBookingPage} />}

      <Button variant="outline" size="sm" onClick={onToday} title="Go to today (T)" className="rounded-full px-4">
        Today
      </Button>
      <Button variant="ghost" size="icon" aria-label="Previous" title="Previous (P)" onClick={onPrev} className="rounded-full">
        <ChevronLeft className="h-5 w-5" />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Next" title="Next (N)" onClick={onNext} className="rounded-full">
        <ChevronRight className="h-5 w-5" />
      </Button>

      {sidebarOpen ? (
        <h2 className="min-w-0 truncate text-[20px] font-medium text-[var(--text-primary)]">{title}</h2>
      ) : (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`${title}. Choose a date`}
              title="Choose a date"
              className="inline-flex min-w-0 items-center gap-1 rounded-lg px-2 py-1 text-[20px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)]"
            >
              <span className="truncate">{title}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 rounded-2xl p-4">
            <MiniMonth anchor={anchor} onPick={(d) => onPickDate(d)} />
          </PopoverContent>
        </Popover>
      )}

      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Search events" title="Search (/)" onClick={() => onScreen('search')} className="rounded-full">
          <Search className="h-5 w-5" />
        </Button>
        <SurfaceToggle surface={surface} onChange={onSurface} />
        {syncSlot}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="rounded-full px-4" aria-label={`View: ${viewLabel(view, prefs.customDays)}`}>
              {viewLabel(view, prefs.customDays)}
              <ChevronDown className="ml-1 h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 rounded-xl">
            <DropdownMenuRadioGroup value={view} onValueChange={(v) => onView(v as CalendarView)}>
              {CALENDAR_VIEWS.map((v) => (
                <DropdownMenuRadioItem key={v.id} value={v.id} className="justify-between">
                  <span>{v.id === 'custom' ? `Custom (${prefs.customDays} days)` : v.label}</span>
                  <span className="ml-6 text-xs text-[var(--text-muted)]">{v.shortcut}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem checked={prefs.showWeekends} disabled={weekendsDisabled} onCheckedChange={(c) => onPref({ showWeekends: c === true })}>
              Show weekends
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={prefs.showDeclined} onCheckedChange={(c) => onPref({ showDeclined: c === true })}>
              Show declined events
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={prefs.showCompleted} onCheckedChange={(c) => onPref({ showCompleted: c === true })}>
              Show completed tasks
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Calendar settings" title="Calendar settings" className="rounded-full">
              <Settings className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 rounded-xl">
            <DropdownMenuLabel>Calendar</DropdownMenuLabel>
            <DropdownMenuItem onSelect={onGoToDate}>
              <CalendarDays className="mr-2 h-4 w-4" /> Go to date
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onScreen('settings')}>Settings</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onScreen('trash')}>Trash</DropdownMenuItem>
            <DropdownMenuItem onSelect={onAppearance}>Appearance</DropdownMenuItem>
            <DropdownMenuItem onSelect={onPrint}>Print… (Ctrl+P)</DropdownMenuItem>
            <DropdownMenuItem onSelect={onShortcuts}>Keyboard shortcuts (?)</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
