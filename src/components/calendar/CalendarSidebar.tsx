import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, EyeOff, MoreVertical, Plus, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { BookingSchedule } from '@/types/booking';
import CreateMenu from './CreateMenu';
import { SHARE_ROLES, type CalendarRecord } from '@/data/calendarRepo';
import { calendarKey } from '@/lib/calendarEvents';
import { GOOGLE_COLOR, TASK_COLOR } from '@/lib/calendarItems';
import { EVENT_COLORS } from './colors';
import MiniMonth from './MiniMonth';
import type { PopupAnchor } from './DayPopup';

interface CalendarSidebarProps {
  anchor: Date;
  onPick: (d: Date) => void;
  onCreate: () => void;
  /** The Create menu's Task item: opens the task popup beside the button. */
  onCreateTask: (anchor: PopupAnchor | null) => void;
  /** Appointment schedules the user owns, shown under Booking pages. */
  bookingPages: BookingSchedule[];
  onNewBookingPage: () => void;
  onEditBookingPage: (page: BookingSchedule) => void;
  /** Every calendar on the user's list: their own and those shared with them (hidden ones included, flagged). */
  calendars: CalendarRecord[];
  isOn: (key: string) => boolean;
  colorOf: (c: CalendarRecord) => string;
  onToggle: (key: string, on: boolean) => void;
  onOnlyThis: (key: string) => void;
  onColor: (c: CalendarRecord, hex: string) => void;
  onHide: (c: CalendarRecord, hidden: boolean) => void;
  onOpenSettings: (c: CalendarRecord) => void;
  onExport: (c: CalendarRecord) => void;
  onNewCalendar: () => void;
  onImport: () => void;
  onExportAll: () => void;
  tasksVisible: boolean;
  onToggleTasks: (v: boolean) => void;
  googleVisible: boolean;
  onToggleGoogle: (v: boolean) => void;
  googleConnected: boolean;
}

interface CalendarRowProps {
  label: string;
  hint?: string;
  color: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  menu?: ReactNode;
}

/** A calendar row: a checkbox in the calendar's colour. Unchecking hides its events at once. */
function CalendarRow({ label, hint, color, checked, disabled, onChange, menu }: CalendarRowProps) {
  return (
    <div className="group flex items-center gap-1 rounded-lg pr-1 hover:bg-[var(--bg-card-hover)]">
      <label className={`flex min-w-0 flex-1 items-center gap-2.5 px-1 py-1.5 text-sm text-[var(--text-primary)] ${disabled ? 'cursor-default opacity-60' : 'cursor-pointer'}`}>
        <input
          type="checkbox"
          aria-label={`Show ${label}`}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 cursor-pointer rounded disabled:cursor-default"
          style={{ accentColor: color }}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{label}</span>
          {hint && <span className="block truncate text-xs text-[var(--text-muted)]">{hint}</span>}
        </span>
      </label>
      {menu}
    </div>
  );
}

interface CalendarMenuProps {
  calendar: CalendarRecord;
  onOnlyThis: () => void;
  onColor: (hex: string) => void;
  onHide: (hidden: boolean) => void;
  onOpenSettings: () => void;
  onExport: () => void;
}

/** The row menu: display only, settings, colour, export, and hide from the list (shared calendars). */
function CalendarMenu({ calendar: c, onOnlyThis, onColor, onHide, onOpenSettings, onExport }: CalendarMenuProps) {
  const owned = c.role === 'owner';
  const canExport = owned || c.role === 'details' || c.role === 'edit' || c.role === 'manage';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Options for ${c.name}`}
          className="rounded-full p-1 text-[var(--text-muted)] opacity-0 hover:bg-[var(--bg-card)] group-hover:opacity-100 focus-visible:opacity-100"
        >
          <MoreVertical className="h-4 w-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuItem onSelect={onOnlyThis}>Display only this calendar</DropdownMenuItem>
        <DropdownMenuItem onSelect={onOpenSettings}>
          <Settings className="mr-2 h-4 w-4" aria-hidden="true" /> Settings and sharing
        </DropdownMenuItem>
        {canExport && (
          <DropdownMenuItem onSelect={onExport}>
            <Download className="mr-2 h-4 w-4" aria-hidden="true" /> Export calendar
          </DropdownMenuItem>
        )}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Colour</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="p-2">
            <div className="grid grid-cols-6 gap-1.5">
              {EVENT_COLORS.map((col) => (
                <button
                  key={col.hex}
                  type="button"
                  aria-label={`Colour ${col.name}`}
                  title={col.name}
                  onClick={() => onColor(col.hex)}
                  className="h-6 w-6 rounded-full border border-[var(--border-default)]"
                  style={{ background: col.hex }}
                />
              ))}
            </div>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {!owned && (
          <>
            <DropdownMenuSeparator />
            {c.hidden ? (
              <DropdownMenuItem onSelect={() => onHide(false)}>
                <Eye className="mr-2 h-4 w-4" aria-hidden="true" /> Show in list
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => onHide(true)}>
                <EyeOff className="mr-2 h-4 w-4" aria-hidden="true" /> Hide from list
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Left panel of the calendar: Create, mini month, the user's calendars, calendars shared with them, and tasks/Google. */
export default function CalendarSidebar(props: CalendarSidebarProps) {
  const { anchor, onPick, onCreate, onCreateTask, calendars, isOn, colorOf, onToggle, onOnlyThis, onColor, onHide, onOpenSettings, onExport } = props;
  const owned = calendars.filter((c) => c.role === 'owner');
  const shared = calendars.filter((c) => c.role !== 'owner');

  return (
    <div className="flex h-full flex-col gap-5 p-4">
      <CreateMenu onEvent={onCreate} onTask={onCreateTask} onSchedule={props.onNewBookingPage} variant="block" />

      <MiniMonth anchor={anchor} onPick={onPick} />

      <section aria-labelledby="booking-pages-heading" className="space-y-1">
        <div className="flex items-center justify-between pb-1">
          <h3 id="booking-pages-heading" className="text-sm font-medium text-[var(--text-primary)]">
            Booking pages
          </h3>
          <button
            type="button"
            aria-label="New booking page"
            title="New booking page"
            onClick={props.onNewBookingPage}
            className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        {props.bookingPages.length === 0 ? (
          <p className="px-2 text-xs text-[var(--text-muted)]">Create an appointment schedule to share a booking link.</p>
        ) : (
          <ul className="space-y-0.5">
            {props.bookingPages.map((page) => (
              <li key={page.id}>
                <button
                  type="button"
                  onClick={() => props.onEditBookingPage(page)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]"
                >
                  <span className={`h-2 w-2 shrink-0 rounded-full ${page.active ? 'bg-emerald-500' : 'bg-[var(--text-muted)]'}`} aria-hidden="true" />
                  <span className="min-w-0 truncate">{page.title}</span>
                  {!page.active && <span className="ml-auto text-[10px] uppercase text-[var(--text-muted)]">Off</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="my-calendars-heading" className="space-y-1">
        <div className="flex items-center justify-between pb-1">
          <h3 id="my-calendars-heading" className="px-1 text-sm font-semibold text-[var(--text-primary)]">
            My calendars
          </h3>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="Add calendar" title="Add calendar" className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onSelect={props.onNewCalendar}>Create new calendar</DropdownMenuItem>
              <DropdownMenuItem onSelect={props.onImport}>Import</DropdownMenuItem>
              <DropdownMenuItem onSelect={props.onExportAll}>Export all calendars</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {owned.map((c) => {
          const key = calendarKey(c.ownerUid, c.id);
          return (
            <CalendarRow
              key={key}
              label={c.name}
              hint={c.isDefault ? 'Default calendar' : undefined}
              color={colorOf(c)}
              checked={isOn(key)}
              onChange={(v) => onToggle(key, v)}
              menu={
                <CalendarMenu
                  calendar={c}
                  onOnlyThis={() => onOnlyThis(key)}
                  onColor={(hex) => onColor(c, hex)}
                  onHide={() => undefined}
                  onOpenSettings={() => onOpenSettings(c)}
                  onExport={() => onExport(c)}
                />
              }
            />
          );
        })}
      </section>

      {shared.length > 0 && (
        <section aria-labelledby="other-calendars-heading" className="space-y-1">
          <h3 id="other-calendars-heading" className="px-1 pb-1 text-sm font-semibold text-[var(--text-primary)]">
            Other calendars
          </h3>
          {shared.map((c) => {
            const key = calendarKey(c.ownerUid, c.id);
            const roleLabel = SHARE_ROLES.find((r) => r.value === c.role)?.label;
            return (
              <CalendarRow
                key={key}
                label={c.name}
                hint={c.hidden ? 'Hidden from your list' : roleLabel ? `${roleLabel}${c.ownerEmail ? ` · ${c.ownerEmail}` : ''}` : c.ownerEmail}
                color={colorOf(c)}
                checked={!c.hidden && isOn(key)}
                disabled={c.hidden}
                onChange={(v) => onToggle(key, v)}
                menu={
                  <CalendarMenu
                    calendar={c}
                    onOnlyThis={() => onOnlyThis(key)}
                    onColor={(hex) => onColor(c, hex)}
                    onHide={(hidden) => onHide(c, hidden)}
                    onOpenSettings={() => onOpenSettings(c)}
                    onExport={() => onExport(c)}
                  />
                }
              />
            );
          })}
        </section>
      )}

      <section aria-labelledby="integrations-heading" className="space-y-1">
        <h3 id="integrations-heading" className="px-1 pb-1 text-sm font-semibold text-[var(--text-primary)]">
          Tasks and Google
        </h3>
        <CalendarRow label="TaskMate tasks" color={TASK_COLOR} checked={props.tasksVisible} onChange={props.onToggleTasks} />
        <CalendarRow
          label="Google Calendar"
          color={GOOGLE_COLOR}
          checked={props.googleVisible}
          onChange={props.onToggleGoogle}
          hint={props.googleConnected ? undefined : 'Not connected'}
        />
        {!props.googleConnected && (
          <Link to="/settings" className="block px-1 text-xs font-medium text-[var(--brand-purple)] hover:underline">
            Connect Google Calendar
          </Link>
        )}
      </section>

      <footer className="mt-auto flex gap-3 px-1 text-xs text-[var(--text-muted)]">
        <Link to="/terms" className="hover:underline">
          Terms
        </Link>
        <Link to="/privacy" className="hover:underline">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
