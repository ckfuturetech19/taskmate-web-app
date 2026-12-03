import { useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CalendarPrefs } from '@/lib/calendarPrefs';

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
              <div className="py-3">
                <p className="text-sm font-medium">Time zone</p>
                <p className="text-xs text-[var(--text-secondary)]">Shown times follow {zone}. Each event keeps the time zone it was created in.</p>
              </div>
              <div className="py-3">
                <p className="text-sm font-medium">Language and region</p>
                <p className="text-xs text-[var(--text-secondary)]">Dates and times follow your browser’s language settings.</p>
              </div>
            </div>
          </div>

          <div id="cal-settings-view" ref={(el) => (refs.current.view = el)} className="space-y-2">
            <h3 className="text-base font-medium">View options</h3>
            <div className="divide-y divide-[var(--border-default)] rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4">
              <Toggle id="set-weekends" label="Show weekends" checked={prefs.showWeekends} onChange={(v) => onPref({ showWeekends: v })} />
              <Toggle id="set-declined" label="Show declined events" checked={prefs.showDeclined} onChange={(v) => onPref({ showDeclined: v })} />
              <Toggle id="set-completed" label="Show completed tasks" checked={prefs.showCompleted} onChange={(v) => onPref({ showCompleted: v })} />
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
