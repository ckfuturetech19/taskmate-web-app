import { useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DEFAULT_LENGTHS, MAX_WORLD_CLOCK_ZONES, REMINDER_OFFSETS, type CalendarPrefs, type TimeFormat } from '@/lib/calendarPrefs';

const SECTIONS = [
  { id: 'general', label: 'General' },
  { id: 'view', label: 'View options' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'shortcuts', label: 'Shortcuts and appearance' },
] as const;

interface SettingsScreenProps {
  prefs: CalendarPrefs;
  onPref: (patch: Partial<CalendarPrefs>) => void;
  onBack: () => void;
  onAppearance: () => void;
  onShortcutList: () => void;
  /** Browser notification support and permission, read by the page. */
  notifications: { supported: boolean; permission: NotificationPermission | null };
  onAskNotifications: () => void;
}

function Toggle({ id, label, hint, checked, onChange }: { id: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-[var(--text-secondary)]">{hint}</span>}
      </span>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand-purple)]" />
    </label>
  );
}

const permissionText = (n: SettingsScreenProps['notifications']) => {
  if (!n.supported || n.permission === null) return 'This browser does not support notifications.';
  if (n.permission === 'granted') return 'On. TaskMate can show a notification before your events start.';
  if (n.permission === 'denied') return 'Blocked in this browser. Allow notifications for this site in the browser settings to turn them on.';
  return 'Off. Turn on to get a notification before your events start.';
};

/** Every IANA time zone the browser knows, for the pickers; a short list where the browser cannot list them. */
function zoneNames(): string[] {
  const list = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone');
  return list && list.length > 0 ? list : ['UTC', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];
}
const ZONES = zoneNames();
const prettyZone = (z: string) => z.replace(/_/g, ' ');

function lengthLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const text = hours === 1 ? '1 hour' : `${hours} hours`;
  return rest === 0 ? text : `${text} ${rest} minutes`;
}

function reminderLabel(minutes: number | null): string {
  if (minutes === null) return 'None';
  if (minutes === 0) return 'At the time of the event';
  if (minutes === 60) return '1 hour before';
  if (minutes === 120) return '2 hours before';
  if (minutes === 1440) return '1 day before';
  return `${minutes} minutes before`;
}

/** Settings: the sections on the left, the options on the right. Only options that take effect are shown. */
export default function SettingsScreen({ prefs, onPref, onBack, onAppearance, onShortcutList, notifications, onAskNotifications }: SettingsScreenProps) {
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  const jump = (id: string) => {
    setActive(id);
    refs.current[id]?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const zone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ');
    } catch {
      return 'your device time zone';
    }
  })();

  return (
    <section aria-label="Settings" className="flex min-w-0 flex-1 flex-col gap-4 p-3 sm:p-4">
      <header className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Back to calendar" title="Back to calendar" onClick={onBack} className="rounded-full">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h2 className="text-[20px] font-medium text-[var(--text-primary)]">Settings</h2>
      </header>

      <div className="flex flex-col gap-6 md:flex-row">
        <nav aria-label="Settings sections" className="w-full shrink-0 space-y-1 md:w-56">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-current={active === s.id ? 'true' : undefined}
              onClick={() => jump(s.id)}
              className={`w-full rounded-xl px-3 py-2 text-left text-sm ${active === s.id ? 'bg-[var(--bg-card-hover)] font-medium' : 'hover:bg-[var(--bg-card-hover)]'}`}
            >
              {s.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0 max-w-2xl flex-1 space-y-8">
          <div id="cal-settings-general" ref={(el) => (refs.current.general = el)} className="space-y-2">
            <h3 className="text-base font-medium">General</h3>
            <div className="divide-y divide-[var(--border-default)] rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4">
              <label htmlFor="set-primary-zone" className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block text-sm font-medium">Primary time zone</span>
                  <span className="block text-xs text-[var(--text-secondary)]">
                    Listed first in the world clock. The calendar grid still shows times in {zone}, your device time zone. Each event keeps the zone it was created in.
                  </span>
                </span>
                <select
                  id="set-primary-zone"
                  className="max-w-[14rem] rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-1.5 text-sm"
                  value={prefs.primaryTimeZone ?? ''}
                  onChange={(e) => onPref({ primaryTimeZone: e.target.value || null })}
                >
                  <option value="">Device time zone ({zone})</option>
                  {ZONES.map((z) => (
                    <option key={z} value={z}>
                      {prettyZone(z)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="py-3">
                <p className="text-sm font-medium">Language and region</p>
                <p className="text-xs text-[var(--text-secondary)]">Dates and times follow your browser’s language settings.</p>
              </div>
              <label htmlFor="set-time-format" className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block text-sm font-medium">Time format</span>
                  <span className="block text-xs text-[var(--text-secondary)]">Clock style for every time on the calendar.</span>
                </span>
                <select
                  id="set-time-format"
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-1.5 text-sm"
                  value={prefs.timeFormat}
                  onChange={(e) => onPref({ timeFormat: e.target.value as TimeFormat })}
                >
                  <option value="auto">Device setting</option>
                  <option value="12">12-hour</option>
                  <option value="24">24-hour</option>
                </select>
              </label>
              <Toggle
                id="set-world-clock"
                label="World clock"
                hint="Shows the time in your primary zone and each zone you add, in the calendar's side panel."
                checked={prefs.showWorldClock}
                onChange={(v) => onPref({ showWorldClock: v })}
              />
              {prefs.showWorldClock && (
                <div className="space-y-2 py-3">
                  {prefs.worldClockZones.length > 0 && (
                    <ul className="space-y-1 text-sm" aria-label="World clock zones">
                      {prefs.worldClockZones.map((z) => (
                        <li key={z} className="flex items-center justify-between gap-2">
                          <span>{prettyZone(z)}</span>
                          <button
                            type="button"
                            onClick={() => onPref({ worldClockZones: prefs.worldClockZones.filter((x) => x !== z) })}
                            className="text-xs text-[var(--brand-purple)] hover:underline"
                          >
                            Remove {prettyZone(z)}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <label htmlFor="set-add-zone" className="flex items-center gap-2 text-sm">
                    <span className="text-[var(--text-secondary)]">Add a zone</span>
                    <select
                      id="set-add-zone"
                      className="max-w-[14rem] rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-1.5 text-sm"
                      value=""
                      disabled={prefs.worldClockZones.length >= MAX_WORLD_CLOCK_ZONES}
                      onChange={(e) => {
                        if (e.target.value) onPref({ worldClockZones: [...prefs.worldClockZones, e.target.value] });
                      }}
                    >
                      <option value="">Choose a zone</option>
                      {ZONES.filter((z) => z !== prefs.primaryTimeZone && !prefs.worldClockZones.includes(z)).map((z) => (
                        <option key={z} value={z}>
                          {prettyZone(z)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-xs text-[var(--text-secondary)]">Up to {MAX_WORLD_CLOCK_ZONES} extra zones.</p>
                </div>
              )}
              <label htmlFor="set-default-length" className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block text-sm font-medium">Default event length</span>
                  <span className="block text-xs text-[var(--text-secondary)]">For new timed events. Tasks keep their own 30-minute default.</span>
                </span>
                <select
                  id="set-default-length"
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-1.5 text-sm"
                  value={prefs.defaultDurationMinutes}
                  onChange={(e) => onPref({ defaultDurationMinutes: Number(e.target.value) })}
                >
                  {DEFAULT_LENGTHS.map((m) => (
                    <option key={m} value={m}>
                      {lengthLabel(m)}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor="set-default-reminder" className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block text-sm font-medium">Default reminder</span>
                  <span className="block text-xs text-[var(--text-secondary)]">For new timed events. All-day events keep their own reminder.</span>
                </span>
                <select
                  id="set-default-reminder"
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-1.5 text-sm"
                  value={prefs.defaultReminderMinutes ?? 'none'}
                  onChange={(e) => onPref({ defaultReminderMinutes: e.target.value === 'none' ? null : Number(e.target.value) })}
                >
                  {REMINDER_OFFSETS.map((m) => (
                    <option key={m ?? 'none'} value={m ?? 'none'}>
                      {reminderLabel(m)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="py-3">
                <p className="text-sm font-medium">Guest permissions for new events</p>
                <p className="text-xs text-[var(--text-secondary)]">What guests may do. You can change these for each event.</p>
                <div className="mt-1 divide-y divide-[var(--border-default)]">
                  <Toggle
                    id="set-default-modify"
                    label="Modify event"
                    checked={prefs.defaultGuestPermissions.modify}
                    onChange={(v) => onPref({ defaultGuestPermissions: { ...prefs.defaultGuestPermissions, modify: v } })}
                  />
                  <Toggle
                    id="set-default-invite"
                    label="Invite others"
                    checked={prefs.defaultGuestPermissions.invite}
                    onChange={(v) => onPref({ defaultGuestPermissions: { ...prefs.defaultGuestPermissions, invite: v } })}
                  />
                  <Toggle
                    id="set-default-list"
                    label="See guest list"
                    checked={prefs.defaultGuestPermissions.seeList}
                    onChange={(v) => onPref({ defaultGuestPermissions: { ...prefs.defaultGuestPermissions, seeList: v } })}
                  />
                </div>
              </div>
            </div>
          </div>

          <div id="cal-settings-view" ref={(el) => (refs.current.view = el)} className="space-y-2">
            <h3 className="text-base font-medium">View options</h3>
            <div className="divide-y divide-[var(--border-default)] rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4">
              <Toggle id="set-weekends" label="Show weekends" checked={prefs.showWeekends} onChange={(v) => onPref({ showWeekends: v })} />
              <Toggle id="set-declined" label="Show declined events" checked={prefs.showDeclined} onChange={(v) => onPref({ showDeclined: v })} />
              <Toggle id="set-completed" label="Show completed tasks" checked={prefs.showCompleted} onChange={(v) => onPref({ showCompleted: v })} />
              <label htmlFor="set-week-start" className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block text-sm font-medium">Week starts on</span>
                  <span className="block text-xs text-[var(--text-secondary)]">The first column in Week and Month view.</span>
                </span>
                <select
                  id="set-week-start"
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-1.5 text-sm"
                  value={prefs.weekStart}
                  onChange={(e) => onPref({ weekStart: Number(e.target.value) })}
                >
                  <option value={0}>Sunday</option>
                  <option value={1}>Monday</option>
                  <option value={6}>Saturday</option>
                </select>
              </label>
              <Toggle id="set-week-numbers" label="Week numbers" hint="Shown beside each week in Month view and the mini calendar." checked={prefs.weekNumbers} onChange={(v) => onPref({ weekNumbers: v })} />
              <Toggle id="set-dim-past" label="Dim past events" hint="Events that have already ended are drawn faded." checked={prefs.dimPast} onChange={(v) => onPref({ dimPast: v })} />
              <Toggle
                id="set-short-30"
                label="Draw short events as 30 minutes"
                hint="Only the drawn height changes. The saved end time stays the same."
                checked={prefs.shortEventsAs30}
                onChange={(v) => onPref({ shortEventsAs30: v })}
              />
              <label htmlFor="set-custom" className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block text-sm font-medium">Custom view length</span>
                  <span className="block text-xs text-[var(--text-secondary)]">Days shown in the Custom view.</span>
                </span>
                <select id="set-custom" className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-1.5 text-sm" value={prefs.customDays} onChange={(e) => onPref({ customDays: Number(e.target.value) })}>
                  {[2, 3, 4, 5, 6, 7].map((n) => (
                    <option key={n} value={n}>
                      {n} days
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div id="cal-settings-notifications" ref={(el) => (refs.current.notifications = el)} className="space-y-2">
            <h3 className="text-base font-medium">Notifications</h3>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
              <p className="min-w-0 flex-1 text-sm">{permissionText(notifications)}</p>
              {notifications.supported && notifications.permission === 'default' && (
                <Button size="sm" className="rounded-full" onClick={onAskNotifications}>
                  Turn on
                </Button>
              )}
            </div>
          </div>

          <div id="cal-settings-shortcuts" ref={(el) => (refs.current.shortcuts = el)} className="space-y-2">
            <h3 className="text-base font-medium">Shortcuts and appearance</h3>
            <div className="divide-y divide-[var(--border-default)] rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4">
              <Toggle
                id="set-shortcuts"
                label="Enable keyboard shortcuts"
                hint="Single keys such as D, W, T and C. Turn this off if they get in the way of typing elsewhere."
                checked={prefs.shortcutsOn}
                onChange={(v) => onPref({ shortcutsOn: v })}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">Shortcut list</p>
                  <p className="text-xs text-[var(--text-secondary)]">Press ? to open it from anywhere in the calendar.</p>
                </div>
                <Button variant="outline" size="sm" className="rounded-full" onClick={onShortcutList}>
                  View shortcuts
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">Appearance</p>
                  <p className="text-xs text-[var(--text-secondary)]">Light, dark, or the device setting.</p>
                </div>
                <Button variant="outline" size="sm" className="rounded-full" onClick={onAppearance}>
                  Open appearance
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
