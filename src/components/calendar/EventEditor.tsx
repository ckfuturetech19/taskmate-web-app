import { useMemo, useState } from 'react';
import { Bell, ChevronLeft, ChevronRight, Globe, Lock, MoreHorizontal, Palette, Trash2, Copy, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { lengthLabel, minutesLabel, moveDraft, draftSpan, type EventDraft } from '@/lib/calendarDraft';
import { defaultCustomRule, repeatOptions, repeatSummary } from '@/lib/calendarRecurrence';
import { addDays, isSameDay, startOfWeek, toDateInput } from '@/lib/calendarUtils';
import { useCalendarDisplay } from '@/lib/calendarPrefs';
import type { Guest, GuestPermissions, Reminder } from '@/lib/calendarEvents';
import { recentGuestEmails, rememberGuestEmail } from '@/lib/calendarContacts';
import { EVENT_COLORS } from './colors';
import RichDescription from './RichDescription';
import RepeatCustom from './RepeatCustom';
import type { CalendarOption } from './QuickCreate';

export interface BusyBlock {
  start: Date;
  end: Date;
  title: string;
}

interface EventEditorProps {
  draft: EventDraft | null;
  calendars: CalendarOption[];
  busyBlocks: BusyBlock[];
  saving: boolean;
  error: string | null;
  isNew: boolean;
  onChange: (patch: Partial<EventDraft>) => void;
  onSave: () => void;
  onClose: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onTimeZone: () => void;
}

type Tab = 'details' | 'find';

const RESPONSE_LABEL: Record<Guest['response'], string> = { waiting: 'Waiting', yes: 'Yes', no: 'No', maybe: 'Maybe' };

function isoDate(d: Date): string {
  return toDateInput(d);
}

/** The full event editor (master prompt, section 4): details on the left, guests on the right. */
export default function EventEditor(props: EventEditorProps) {
  const { draft, calendars, busyBlocks, saving, error, isNew, onChange, onSave, onClose, onDelete, onDuplicate, onTimeZone } = props;
  const [tab, setTab] = useState<Tab>('details');
  const [guestEmail, setGuestEmail] = useState('');
  // "Custom…" keeps its own editor open, even while the rule still matches a preset such as Weekly.
  const [customRepeat, setCustomRepeat] = useState(false);
  const isTask = draft?.kind === 'task';

  if (!draft) return null;

  const repeat = repeatOptions(draft.startDate, draft.recurrence);
  const customShown = customRepeat || repeat.value === 'custom';
  const addGuest = () => {
    const email = guestEmail.trim();
    if (!/.+@.+\..+/.test(email)) return;
    if (draft.guests.some((g) => g.email.toLowerCase() === email.toLowerCase())) return setGuestEmail('');
    const guest: Guest = { id: `${Date.now()}-${email}`, name: email.split('@')[0], email, optional: false, response: 'waiting' };
    onChange({ guests: [...draft.guests, guest] });
    rememberGuestEmail(email);
    setGuestEmail('');
  };
  // Suggestions: addresses invited before on this device, minus the ones already on the list.
  const suggestions = recentGuestEmails().filter((e) => !draft.guests.some((g) => g.email.toLowerCase() === e));
  const updateGuest = (id: string, patch: Partial<Guest>) => onChange({ guests: draft.guests.map((g) => (g.id === id ? { ...g, ...patch } : g)) });
  const setPermission = (key: keyof GuestPermissions, value: boolean) => onChange({ guestPermissions: { ...draft.guestPermissions, [key]: value } });
  const setReminder = (i: number, patch: Partial<Reminder>) => onChange({ reminders: draft.reminders.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const lengthMinutes = draft.allDay ? 0 : Math.max(15, (new Date(`${draft.endDate}T${pad(Math.floor(draft.endMinutes / 60))}:${pad(draft.endMinutes % 60)}`).getTime() - new Date(`${draft.startDate}T${pad(Math.floor(draft.startMinutes / 60))}:${pad(draft.startMinutes % 60)}`).getTime()) / 60_000);

  const setLength = (minutes: number) => {
    const total = draft.startMinutes + minutes;
    const d = new Date(`${draft.startDate}T00:00:00`);
    d.setDate(d.getDate() + Math.floor(total / 1440));
    onChange({ endMinutes: total % 1440, endDate: isoDate(d) });
  };

  const colorValue = draft.color ?? '';
  const cal = calendars.find((c) => c.id === draft.calendarId);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[92vh] max-w-5xl flex-col gap-0 overflow-hidden rounded-3xl p-0 [&>button]:hidden">
        <DialogTitle className="sr-only">{isNew ? (isTask ? 'New task' : 'New event') : 'Edit event'}</DialogTitle>
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-default)] px-5 py-3">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]">
              <X className="h-5 w-5" />
            </button>
            <span className="text-base font-medium text-[var(--text-primary)]">{isNew ? (isTask ? 'New task' : 'New event') : isTask ? 'Edit task' : 'Edit event'}</span>
          </div>
          <div className="flex items-center gap-2">
            {error && (
              <span role="alert" className="max-w-[260px] truncate text-xs text-red-500" title={error}>
                {error}
              </span>
            )}
            {!isNew && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="More actions" className="rounded-full">
                    <MoreHorizontal className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="rounded-xl">
                  <DropdownMenuItem onSelect={onDuplicate}>
                    <Copy className="mr-2 h-4 w-4" /> Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onDelete} className="text-red-500">
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button type="button" onClick={onSave} disabled={saving} className="rounded-full px-6">
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 gap-0 overflow-hidden lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="min-h-0 overflow-auto px-5 py-4">
            <input
              aria-label="Title"
              autoFocus
              value={draft.title}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder={isTask ? 'Add task title' : 'Add title'}
              className="w-full border-b border-[var(--border-default)] bg-transparent pb-2 text-2xl text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-purple)] focus:outline-none"
            />

            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                Start date
                <input type="date" aria-label="Start date" value={draft.startDate} onChange={(e) => onChange({ startDate: e.target.value, endDate: draft.allDay ? e.target.value : draft.endDate })} className="block w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm text-[var(--text-primary)]" />
              </label>
              {!draft.allDay && (
                <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                  Start time
                  <select aria-label="Start time" value={draft.startMinutes} onChange={(e) => {
                    const next = Number(e.target.value);
                    const total = next + lengthMinutes;
                    const d = new Date(`${draft.startDate}T00:00:00`);
                    d.setDate(d.getDate() + Math.floor(total / 1440));
                    onChange({ startMinutes: next, endMinutes: total % 1440, endDate: isoDate(d) });
                  }} className="block w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm text-[var(--text-primary)]">
                    {Array.from({ length: 96 }, (_, i) => i * 15).map((m) => (
                      <option key={m} value={m}>{minutesLabel(m)}</option>
                    ))}
                  </select>
                </label>
              )}
              {!draft.allDay && (
                <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                  End time
                  <select aria-label="End time" value={Math.min(1440, lengthMinutes)} onChange={(e) => setLength(Number(e.target.value))} className="block w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm text-[var(--text-primary)]">
                    {Array.from({ length: 96 }, (_, i) => (i + 1) * 15).map((len) => (
                      <option key={len} value={len}>{minutesLabel((draft.startMinutes + len) % 1440)} {lengthLabel(len)}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                {draft.allDay ? 'End date (last day)' : 'End date'}
                <input type="date" aria-label="End date" value={draft.endDate} min={draft.startDate} onChange={(e) => onChange({ endDate: e.target.value })} className="block w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm text-[var(--text-primary)]" />
              </label>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={draft.allDay} onChange={(e) => onChange(e.target.checked ? { allDay: true, endDate: draft.endDate < draft.startDate ? draft.startDate : draft.endDate } : { allDay: false, startMinutes: draft.startMinutes || 540, endMinutes: draft.endMinutes > draft.startMinutes ? draft.endMinutes : Math.min(1439, (draft.startMinutes || 540) + 60) })} className="h-4 w-4 accent-[#7B2FBE]" />
                All day
              </label>
              <button type="button" onClick={onTimeZone} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] px-3 py-1 text-xs hover:bg-[var(--bg-card-hover)]">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                {draft.timeZone.replace(/_/g, ' ')}
                {draft.endTimeZone !== draft.timeZone && <span>→ {draft.endTimeZone.replace(/_/g, ' ')}</span>}
              </button>
              <label className="flex items-center gap-2">
                <span className="sr-only">Repeat</span>
                <select aria-label="Repeat" value={customShown ? 'custom' : repeat.value} onChange={(e) => {
                  if (e.target.value === 'custom') {
                    setCustomRepeat(true);
                    onChange({ recurrence: draft.recurrence ?? defaultCustomRule(draft.startDate) });
                    return;
                  }
                  setCustomRepeat(false);
                  const opt = repeat.options.find((o) => o.value === e.target.value);
                  if (opt) onChange({ recurrence: opt.recurrence });
                }} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm">
                  {repeat.options.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </label>
            </div>
            {draft.recurrence && <p className="mt-1 text-xs text-[var(--text-secondary)]">{repeatSummary(draft.startDate, draft.recurrence)}</p>}
            {customShown && draft.recurrence && (
              <div className="mt-2">
                <RepeatCustom startDate={draft.startDate} rule={draft.recurrence} onChange={(rule) => onChange({ recurrence: rule })} />
              </div>
            )}

            <div role="tablist" aria-label="Editor sections" className="mt-5 flex gap-1 border-b border-[var(--border-default)]">
              {(['details', 'find'] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn('-mb-px border-b-2 px-3 py-2 text-sm', tab === t ? 'border-[var(--brand-purple)] font-medium text-[var(--brand-purple)]' : 'border-transparent text-[var(--text-secondary)]')}>
                  {t === 'details' ? 'Event details' : 'Find a time'}
                </button>
              ))}
            </div>

            {tab === 'details' ? (
              <div className="mt-4 space-y-5">
                {!isTask && (
                  <label className="block space-y-1 text-sm">
                    <span className="text-xs text-[var(--text-secondary)]">Video meeting</span>
                    <input aria-label="Video meeting link" value={draft.videoLink} onChange={(e) => onChange({ videoLink: e.target.value })} placeholder="Paste a meeting link" className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2" />
                  </label>
                )}
                <label className="block space-y-1 text-sm">
                  <span className="text-xs text-[var(--text-secondary)]">Location</span>
                  <input aria-label="Location" value={draft.location} onChange={(e) => onChange({ location: e.target.value })} placeholder="Add a place" className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2" />
                </label>

                {!isTask && (
                  <section aria-labelledby="reminders-h" className="space-y-2">
                    <h3 id="reminders-h" className="flex items-center gap-2 text-sm font-medium"><Bell className="h-4 w-4" aria-hidden="true" /> Reminders</h3>
                    {draft.reminders.map((r, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
                        <select aria-label={`Reminder ${i + 1} type`} value={r.method} onChange={(e) => setReminder(i, { method: e.target.value as Reminder['method'] })} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5">
                          <option value="notification">Notification</option>
                          <option value="email">Email</option>
                        </select>
                        <input aria-label={`Reminder ${i + 1} amount`} type="number" min={0} value={reminderAmount(r.minutes).amount} onChange={(e) => setReminder(i, { minutes: Number(e.target.value) * reminderAmount(r.minutes).unit })} className="w-20 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5" />
                        <select aria-label={`Reminder ${i + 1} unit`} value={reminderAmount(r.minutes).unit} onChange={(e) => setReminder(i, { minutes: reminderAmount(r.minutes).amount * Number(e.target.value) })} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5">
                          <option value={1}>minutes</option>
                          <option value={60}>hours</option>
                          <option value={1440}>days</option>
                          <option value={10080}>weeks</option>
                        </select>
                        <button type="button" onClick={() => onChange({ reminders: draft.reminders.filter((_, j) => j !== i) })} className="text-xs text-[var(--text-secondary)] underline">Remove</button>
                      </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => onChange({ reminders: [...draft.reminders, { method: 'notification', minutes: 30 }] })}>
                      Add notification
                    </Button>
                  </section>
                )}

                <section aria-labelledby="cal-h" className="space-y-2">
                  <h3 id="cal-h" className="text-sm font-medium">Calendar and colour</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="h-3 w-3 rounded-sm" style={{ background: draft.color ?? cal?.color ?? '#7B2FBE' }} aria-hidden="true" />
                    <select aria-label="Calendar" value={draft.calendarId} onChange={(e) => onChange({ calendarId: e.target.value })} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm">
                      {calendars.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div role="listbox" aria-label="Event colour" className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button type="button" role="option" aria-selected={draft.color === null} aria-label="Default colour" onClick={() => onChange({ color: null })} className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-default)] text-[10px]">
                      <Palette className="h-3 w-3" aria-hidden="true" />
                    </button>
                    {EVENT_COLORS.map((c) => (
                      <button key={c.hex} type="button" role="option" aria-selected={draft.color === c.hex} aria-label={c.name} title={c.name} onClick={() => onChange({ color: c.hex })} className={cn('h-6 w-6 rounded-full', draft.color === c.hex && 'ring-2 ring-[var(--brand-purple)] ring-offset-2 ring-offset-[var(--bg-card)]')} style={{ background: c.hex }} />
                    ))}
                    <label className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                      Custom
                      <input type="color" aria-label="Custom colour" value={colorValue || '#7b2fbe'} onChange={(e) => onChange({ color: e.target.value })} className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
                    </label>
                  </div>
                </section>

                <section aria-labelledby="show-h" className="grid gap-4 sm:grid-cols-2">
                  <fieldset className="space-y-1 text-sm">
                    <legend id="show-h" className="mb-1 text-sm font-medium">Show me as</legend>
                    {(['busy', 'free'] as const).map((b) => (
                      <label key={b} className="flex items-center gap-2">
                        <input type="radio" name="show-as" checked={draft.busy === b} onChange={() => onChange({ busy: b })} className="accent-[#7B2FBE]" />
                        {b === 'busy' ? 'Busy' : 'Free'}
                      </label>
                    ))}
                  </fieldset>
                  <label className="block space-y-1 text-sm">
                    <span className="flex items-center gap-1 text-sm font-medium"><Lock className="h-3.5 w-3.5" aria-hidden="true" /> Visibility</span>
                    <select aria-label="Visibility" value={draft.visibility} onChange={(e) => onChange({ visibility: e.target.value as EventDraft['visibility'] })} className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5">
                      <option value="default">Default visibility</option>
                      <option value="public">Public</option>
                      <option value="private">Private</option>
                    </select>
                    <span className="block text-xs text-[var(--text-secondary)]">
                      {draft.visibility === 'private' ? 'Only people you share with in full see the details.' : draft.visibility === 'public' ? 'Anyone who can see the calendar sees the details.' : 'Uses the calendar’s own visibility.'}
                    </span>
                  </label>
                </section>

                <section aria-labelledby="desc-h" className="space-y-2">
                  <h3 id="desc-h" className="text-sm font-medium">Description</h3>
                  <RichDescription value={draft.description} onChange={(html) => onChange({ description: html })} />
                </section>
              </div>
            ) : (
              <FindATime draft={draft} busyBlocks={busyBlocks} onPick={(start) => {
                const span = draftSpan(draft);
                const len = span.end.getTime() - span.start.getTime();
                onChange(moveDraft(draft, start, new Date(start.getTime() + len)));
              }} />
            )}
          </div>

          {/* Guests panel: add guests, see replies, set the three guest permissions. */}
          <aside aria-label="Guests" className="min-h-0 overflow-auto border-t border-[var(--border-default)] bg-[var(--bg-card-hover)]/40 px-5 py-4 lg:border-l lg:border-t-0">
            {!isTask ? (
              <div className="space-y-4">
                <h3 className="text-sm font-medium">Guests</h3>
                <div className="flex gap-2">
                  <input aria-label="Add guest email" list="guest-suggestions" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGuest(); } }} placeholder="Add guests by email" className="min-w-0 flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm" />
                  <datalist id="guest-suggestions">
                    {suggestions.map((e) => (
                      <option key={e} value={e} />
                    ))}
                  </datalist>
                  <Button type="button" variant="outline" size="sm" onClick={addGuest} className="rounded-full">Add</Button>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Guests with a TaskMate account see the invitation in their calendar and can reply there. Email invitations are not sent yet.
                </p>
                <ul className="space-y-2">
                  {draft.guests.map((g) => (
                    <li key={g.id} className="rounded-lg bg-[var(--bg-card)] p-2 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate" title={g.email}>{g.email}</span>
                        <button type="button" aria-label={`Remove ${g.email}`} onClick={() => onChange({ guests: draft.guests.filter((x) => x.id !== g.id) })} className="text-[var(--text-secondary)]"><X className="h-3.5 w-3.5" /></button>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <label className="flex items-center gap-1">
                          <input type="checkbox" checked={g.optional} onChange={(e) => updateGuest(g.id, { optional: e.target.checked })} className="accent-[#7B2FBE]" /> Optional
                        </label>
                        <span>{RESPONSE_LABEL[g.response]}</span>
                      </div>
                    </li>
                  ))}
                  {draft.guests.length === 0 && <li className="text-xs text-[var(--text-secondary)]">No guests yet.</li>}
                </ul>
                <fieldset className="space-y-2 text-sm">
                  <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Guest permissions</legend>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={draft.guestPermissions.modify} onChange={(e) => setPermission('modify', e.target.checked)} className="accent-[#7B2FBE]" /> Modify event</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={draft.guestPermissions.invite} onChange={(e) => setPermission('invite', e.target.checked)} className="accent-[#7B2FBE]" /> Invite others</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={draft.guestPermissions.seeList} onChange={(e) => setPermission('seeList', e.target.checked)} className="accent-[#7B2FBE]" /> See guest list</label>
                </fieldset>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">Tasks have no guests.</p>
            )}
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Splits minutes into a count and a unit (weeks, days, hours or minutes), the largest unit that divides evenly. */
function reminderAmount(minutes: number): { amount: number; unit: number } {
  for (const unit of [10080, 1440, 60]) {
    if (minutes >= unit && minutes % unit === 0) return { amount: minutes / unit, unit };
  }
  return { amount: minutes, unit: 1 };
}

/** Day or week of availability with the proposed slot. Clicking an hour moves the event there. */
function FindATime({ draft, busyBlocks, onPick }: { draft: EventDraft; busyBlocks: BusyBlock[]; onPick: (start: Date) => void }) {
  const { weekStart } = useCalendarDisplay();
  const [mode, setMode] = useState<'day' | 'week'>('day');
  const [anchor, setAnchor] = useState(() => new Date(`${draft.startDate}T00:00:00`));
  const days = useMemo(() => (mode === 'day' ? [anchor] : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(anchor, weekStart), i))), [mode, anchor, weekStart]);
  const span = draftSpan(draft);
  const today = new Date();
  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => setAnchor(new Date(today.getFullYear(), today.getMonth(), today.getDate()))}>Today</Button>
        <Button type="button" variant="ghost" size="icon" aria-label="Previous" onClick={() => setAnchor(addDays(anchor, mode === 'day' ? -1 : -7))}><ChevronLeft className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label="Next" onClick={() => setAnchor(addDays(anchor, mode === 'day' ? 1 : 7))}><ChevronRight className="h-4 w-4" /></Button>
        <span className="text-sm font-medium">{anchor.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</span>
        <div role="group" aria-label="Availability range" className="ml-auto inline-flex rounded-full border border-[var(--border-default)] p-0.5 text-xs">
          {(['day', 'week'] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cn('rounded-full px-3 py-1 capitalize', mode === m ? 'bg-[var(--brand-purple)] text-white' : 'text-[var(--text-secondary)]')}>{m}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-px overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--border-default)]" style={{ gridTemplateColumns: `56px repeat(${days.length}, minmax(0,1fr))` }}>
        <div className="bg-[var(--bg-card)]" />
        {days.map((d) => (
          <div key={d.toISOString()} className="bg-[var(--bg-card)] py-1 text-center text-xs font-medium">{d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}</div>
        ))}
        {Array.from({ length: 24 }, (_, h) => (
          <div key={`row-${h}`} className="contents">
            <div className="bg-[var(--bg-card)] pr-2 pt-0.5 text-right text-[10px] text-[var(--text-muted)]">{h === 0 ? '' : minutesLabel(h * 60)}</div>
            {days.map((d) => {
              const cellStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h);
              const cellEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h + 1);
              const busy = busyBlocks.filter((b) => b.start < cellEnd && b.end > cellStart);
              const proposed = !draft.allDay && span.start < cellEnd && span.end > cellStart && isSameDay(span.start, d);
              return (
                <button
                  key={`${h}-${d.toISOString()}`}
                  type="button"
                  aria-label={`${d.toDateString()} ${minutesLabel(h * 60)}${busy.length ? ', busy' : ''}${proposed ? ', proposed' : ''}`}
                  onClick={() => onPick(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 0))}
                  className={cn('relative h-8 bg-[var(--bg-card)] text-left hover:bg-[var(--bg-card-hover)]', proposed && 'bg-[var(--brand-purple)]/25')}
                >
                  {busy.length > 0 && <span className="absolute inset-x-0.5 top-0.5 truncate rounded bg-[var(--brand-purple)]/30 px-1 text-[10px]">{busy[0].title || 'Busy'}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p className="text-xs text-[var(--text-secondary)]">Click an hour to move the event there. Shaded blocks are your busy times.</p>
    </div>
  );
}
