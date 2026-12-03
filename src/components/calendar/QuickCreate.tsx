import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { AlignLeft, ChevronDown, ChevronUp, Clock, GripVertical, MapPin, Palette, Repeat, Users, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { lengthLabel, minutesLabel, type EventDraft } from '@/lib/calendarDraft';
import { repeatOptions, repeatSummary } from '@/lib/calendarRecurrence';
import { colorName, EVENT_COLORS } from './colors';
import type { PopupAnchor } from './DayPopup';
import type { Guest } from '@/lib/calendarEvents';
import { recentGuestEmails, rememberGuestEmail } from '@/lib/calendarContacts';

export interface CalendarOption {
  id: string;
  name: string;
  color: string;
}

export type QuickCreateEntry = 'timed' | 'allDay' | 'month';

interface QuickCreateProps {
  draft: EventDraft;
  entry: QuickCreateEntry;
  calendars: CalendarOption[];
  anchor: PopupAnchor | null;
  saving: boolean;
  error: string | null;
  onChange: (patch: Partial<EventDraft>) => void;
  onSave: () => void;
  onMore: () => void;
  onClose: () => void;
  onTimeZone: () => void;
}

const WIDTH = 380;
const START_OPTIONS = Array.from({ length: 96 }, (_, i) => i * 15);
const LENGTH_OPTIONS = Array.from({ length: 96 }, (_, i) => (i + 1) * 15);
const REMINDERS = [
  { label: 'None', minutes: -1 },
  { label: '10 minutes before', minutes: 10 },
  { label: '30 minutes before', minutes: 30 },
  { label: '1 hour before', minutes: 60 },
  { label: '1 day before (9 AM)', minutes: 24 * 60 },
];

function clampLeft(left: number): number {
  return Math.min(Math.max(16, left), window.innerWidth - WIDTH - 16);
}

/** The small create popup from the master prompt, section 4: title, time row, rows and footer. */
export default function QuickCreate({ draft, entry, calendars, anchor, saving, error, onChange, onSave, onMore, onClose, onTimeZone }: QuickCreateProps) {
  const [pos, setPos] = useState<{ top: number; left: number }>(() => {
    if (!anchor) return { top: Math.max(16, window.innerHeight / 2 - 220), left: clampLeft(window.innerWidth / 2 - WIDTH / 2) };
    const top = anchor.bottom + 8 + 480 > window.innerHeight ? Math.max(16, anchor.top - 480) : anchor.bottom + 8;
    const left = anchor.right + 8 + WIDTH < window.innerWidth ? anchor.right + 8 : clampLeft(anchor.left - WIDTH - 8);
    return { top, left };
  });
  const drag = useRef<{ x: number; y: number; top: number; left: number } | null>(null);
  const [timeOpen, setTimeOpen] = useState(entry !== 'month');
  const [calOpen, setCalOpen] = useState(false);
  const [openRow, setOpenRow] = useState<'guests' | 'video' | 'location' | 'description' | null>(null);
  const [guestInput, setGuestInput] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const isTask = draft.kind === 'task';
  const cal = calendars.find((c) => c.id === draft.calendarId) ?? calendars[0];
  const repeat = repeatOptions(draft.startDate, draft.recurrence);
  const dateLabel = new Date(`${draft.startDate}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const timeSummary = draft.allDay ? 'All day' : `${minutesLabel(draft.startMinutes)} – ${minutesLabel(draft.endMinutes)}`;

  const onHeaderDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, top: pos.top, left: pos.left };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onHeaderMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setPos({
      top: Math.max(8, drag.current.top + e.clientY - drag.current.y),
      left: clampLeft(drag.current.left + e.clientX - drag.current.x),
    });
  };
  const onHeaderUp = () => {
    drag.current = null;
  };

  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.key.toLowerCase() === 's')) {
      e.preventDefault();
      onSave();
    }
  };

  const setKind = (kind: 'event' | 'task') => {
    if (kind === 'task') onChange({ kind, busy: 'free', visibility: 'private' });
    else onChange({ kind, busy: 'busy', visibility: 'default' });
  };

  const setAllDay = (on: boolean) => {
    if (on) {
      onChange({ allDay: true, endDate: draft.startDate });
      return;
    }
    // Back to timed: restore a sensible slot if the draft came from an all-day entry.
    const start = draft.startMinutes > 0 ? draft.startMinutes : 9 * 60;
    const end = draft.endMinutes > start ? draft.endMinutes : Math.min(1439, start + 60);
    onChange({ allDay: false, startMinutes: start, endMinutes: end, endDate: draft.startDate });
  };

  const setLength = (minutes: number) => {
    const total = draft.startMinutes + minutes;
    const days = Math.floor(total / (24 * 60));
    const endMinutes = total % (24 * 60);
    const end = new Date(`${draft.startDate}T00:00:00`);
    end.setDate(end.getDate() + days);
    const endDate = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
    onChange({ endDate, endMinutes });
  };

  const lengthMinutes = draft.allDay ? 0 : (new Date(`${draft.endDate}T00:00:00`).getTime() - new Date(`${draft.startDate}T00:00:00`).getTime()) / 60_000 + draft.endMinutes - draft.startMinutes;

  const addGuest = () => {
    const parts = guestInput.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) return;
    const existing = new Set(draft.guests.map((g) => g.email.toLowerCase()));
    const next: Guest[] = parts
      .filter((p) => /.+@.+\..+/.test(p) && !existing.has(p.toLowerCase()))
      .map((p) => ({ id: `${Date.now()}-${p}`, name: p.split('@')[0], email: p, optional: false, response: 'waiting' as const }));
    onChange({ guests: [...draft.guests, ...next] });
    next.forEach((g) => rememberGuestEmail(g.email));
    setGuestInput('');
  };

  return (
    <div
      role="dialog"
      aria-label={isTask ? 'New task' : 'New event'}
      onKeyDown={onKey}
      style={{ top: pos.top, left: pos.left, width: WIDTH }}
      className="fixed z-50 flex max-h-[calc(100vh-24px)] flex-col overflow-hidden rounded-3xl border border-[var(--border-default)] bg-[var(--bg-card)] shadow-[var(--shadow-modal)]"
    >
      <div
        onPointerDown={onHeaderDown}
        onPointerMove={onHeaderMove}
        onPointerUp={onHeaderUp}
        onPointerCancel={onHeaderUp}
        className="flex cursor-move touch-none items-center justify-between px-3 pt-2"
      >
        <span className="flex items-center gap-1 text-[var(--text-muted)]" aria-hidden="true">
          <GripVertical className="h-4 w-4" />
        </span>
        <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-auto px-4 pb-3">
        <div role="tablist" aria-label="Create" className="inline-flex rounded-full border border-[var(--border-default)] p-0.5 text-sm">
          {(['event', 'task'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={draft.kind === k}
              onClick={() => setKind(k)}
              className={cn('rounded-full px-4 py-1 capitalize', draft.kind === k ? 'bg-[var(--brand-purple)] text-white' : 'text-[var(--text-secondary)]')}
            >
              {k === 'event' ? 'Event' : 'Task'}
            </button>
          ))}
        </div>

        <input
          aria-label="Title"
          autoFocus
          value={draft.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder={entry === 'month' ? 'Add title and time' : 'Add title'}
          className="w-full border-b border-[var(--border-default)] bg-transparent pb-1 text-xl text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-purple)] focus:outline-none"
        />

        {/* Time row: collapsed summary, expands to the editable fields. */}
        <div className="space-y-2">
          <button type="button" aria-expanded={timeOpen} onClick={() => setTimeOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-lg px-1 py-1.5 text-left text-sm hover:bg-[var(--bg-card-hover)]">
            <Clock className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
            <span className="flex-1 text-[var(--text-primary)]">
              {dateLabel} · {timeSummary}
            </span>
            {timeOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {timeOpen && (
            <div className="space-y-2 pl-7 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-xs text-[var(--text-secondary)]">Date</span>
                  <input
                    type="date"
                    aria-label="Start date"
                    value={draft.startDate}
                    onChange={(e) => onChange({ startDate: e.target.value, endDate: draft.allDay ? e.target.value : draft.endDate })}
                    className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5"
                  />
                </label>
                <label className="flex items-end gap-2 pb-1.5">
                  <input type="checkbox" checked={draft.allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-4 w-4 accent-[#7B2FBE]" />
                  <span>All day</span>
                </label>
              </div>
              {!draft.allDay && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-xs text-[var(--text-secondary)]">Start time</span>
                    <select
                      aria-label="Start time"
                      value={draft.startMinutes}
                      onChange={(e) => {
                        // Keep the length: the end moves with the start.
                        const next = Number(e.target.value);
                        const len = Math.max(15, lengthMinutes);
                        const total = next + len;
                        const d = new Date(`${draft.startDate}T00:00:00`);
                        d.setDate(d.getDate() + Math.floor(total / 1440));
                        onChange({
                          startMinutes: next,
                          endMinutes: total % 1440,
                          endDate: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
                        });
                      }}
                      className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5"
                    >
                      {START_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {minutesLabel(m)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs text-[var(--text-secondary)]">End</span>
                    <select aria-label="End time" value={Math.min(1440, Math.max(15, lengthMinutes))} onChange={(e) => setLength(Number(e.target.value))} className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5">
                      {LENGTH_OPTIONS.map((len) => {
                        const t = (draft.startMinutes + len) % 1440;
                        return (
                          <option key={len} value={len}>
                            {minutesLabel(t)} {lengthLabel(len)}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={onTimeZone} className="rounded-full border border-[var(--border-default)] px-3 py-1 text-xs hover:bg-[var(--bg-card-hover)]">
                  {draft.timeZone.replace(/_/g, ' ')}
                </button>
                <label className="flex items-center gap-1.5 text-xs">
                  <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sr-only">Repeat</span>
                  <select
                    aria-label="Repeat"
                    value={repeat.value}
                    onChange={(e) => {
                      const opt = repeat.options.find((o) => o.value === e.target.value);
                      if (opt) onChange({ recurrence: opt.recurrence });
                    }}
                    className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1"
                  >
                    {repeat.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {draft.recurrence && <p className="text-xs text-[var(--text-secondary)]">{repeatSummary(draft.startDate, draft.recurrence)}</p>}
            </div>
          )}
        </div>

        {/* Rows: each opens its own field. */}
        <div className="space-y-1">
          {!isTask && (
            <>
              <RowButton icon={Users} label="Add guests" active={openRow === 'guests'} onClick={() => setOpenRow(openRow === 'guests' ? null : 'guests')} />
              {openRow === 'guests' && (
                <div className="space-y-2 pl-7">
                  <datalist id="quick-guest-suggestions">
                    {recentGuestEmails()
                      .filter((e) => !draft.guests.some((g) => g.email.toLowerCase() === e))
                      .map((e) => (
                        <option key={e} value={e} />
                      ))}
                  </datalist>
                  <input
                    aria-label="Guest email"
                    list="quick-guest-suggestions"
                    value={guestInput}
                    onChange={(e) => setGuestInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addGuest();
                      }
                    }}
                    onBlur={addGuest}
                    placeholder="Add people by email"
                    className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm"
                  />
                  {draft.guests.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5">
                      {draft.guests.map((g) => (
                        <li key={g.id} className="flex items-center gap-1 rounded-full bg-[var(--bg-card-hover)] px-2 py-0.5 text-xs">
                          {g.email}
                          <button type="button" aria-label={`Remove ${g.email}`} onClick={() => onChange({ guests: draft.guests.filter((x) => x.id !== g.id) })} className="text-[var(--text-secondary)]">
                            <X className="h-3 w-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <RowButton icon={Video} label={draft.videoLink ? 'Video meeting added' : 'Add video meeting'} active={openRow === 'video'} onClick={() => setOpenRow(openRow === 'video' ? null : 'video')} />
              {openRow === 'video' && (
                <input
                  aria-label="Video meeting link"
                  value={draft.videoLink}
                  onChange={(e) => onChange({ videoLink: e.target.value })}
                  placeholder="Paste a meeting link"
                  className="ml-7 w-[calc(100%-1.75rem)] rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm"
                />
              )}
            </>
          )}
          <RowButton icon={MapPin} label={draft.location ? draft.location : 'Add location'} active={openRow === 'location'} onClick={() => setOpenRow(openRow === 'location' ? null : 'location')} />
          {openRow === 'location' && (
            <input
              aria-label="Location"
              value={draft.location}
              onChange={(e) => onChange({ location: e.target.value })}
              placeholder="Add a place"
              className="ml-7 w-[calc(100%-1.75rem)] rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm"
            />
          )}
          <RowButton icon={AlignLeft} label="Add description" active={openRow === 'description'} onClick={() => setOpenRow(openRow === 'description' ? null : 'description')} />
          {openRow === 'description' && (
            <textarea
              aria-label="Description"
              value={draft.description}
              onChange={(e) => onChange({ description: e.target.value })}
              rows={3}
              className="ml-7 w-[calc(100%-1.75rem)] rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm"
            />
          )}
        </div>

        {/* Calendar row: calendar, colour, busy or free, visibility and reminder. */}
        <div className="space-y-2 border-t border-[var(--border-default)] pt-2">
          <button type="button" aria-expanded={calOpen} onClick={() => setCalOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-lg px-1 py-1.5 text-left text-sm hover:bg-[var(--bg-card-hover)]">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: draft.color ?? cal?.color ?? '#7B2FBE' }} aria-hidden="true" />
            <span className="flex-1 text-[var(--text-primary)]">{cal?.name ?? 'My calendar'}</span>
            {calOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {calOpen && (
            <div className="space-y-2 pl-7 text-sm">
              <label className="block space-y-1">
                <span className="text-xs text-[var(--text-secondary)]">Calendar</span>
                <select aria-label="Calendar" value={draft.calendarId} onChange={(e) => onChange({ calendarId: e.target.value })} className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5">
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Event colour" aria-expanded={paletteOpen} onClick={() => setPaletteOpen((v) => !v)} className="inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] px-2 py-1 text-xs">
                  <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="h-3 w-3 rounded-full" style={{ background: draft.color ?? cal?.color ?? '#7B2FBE' }} />
                  {colorName(draft.color)}
                </button>
              </div>
              {paletteOpen && (
                <div role="listbox" aria-label="Colours" className="grid grid-cols-8 gap-1.5">
                  <button type="button" role="option" aria-selected={draft.color === null} aria-label="Default colour" onClick={() => onChange({ color: null })} className="h-6 w-6 rounded-full border border-[var(--border-default)] text-[10px]">
                    ∅
                  </button>
                  {EVENT_COLORS.map((c) => (
                    <button key={c.hex} type="button" role="option" aria-selected={draft.color === c.hex} aria-label={c.name} title={c.name} onClick={() => onChange({ color: c.hex })} className="h-6 w-6 rounded-full" style={{ background: c.hex }} />
                  ))}
                </div>
              )}
              <div className="flex gap-4" role="radiogroup" aria-label="Show as">
                {(['busy', 'free'] as const).map((b) => (
                  <label key={b} className="flex items-center gap-1.5">
                    <input type="radio" name="busy" checked={draft.busy === b} onChange={() => onChange({ busy: b })} className="accent-[#7B2FBE]" />
                    {b === 'busy' ? 'Busy' : 'Free'}
                  </label>
                ))}
              </div>
              <label className="block space-y-1">
                <span className="text-xs text-[var(--text-secondary)]">Visibility</span>
                <select aria-label="Visibility" value={draft.visibility} onChange={(e) => onChange({ visibility: e.target.value as EventDraft['visibility'] })} className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5">
                  <option value="default">Default visibility</option>
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </label>
              {!isTask && (
                <label className="block space-y-1">
                  <span className="text-xs text-[var(--text-secondary)]">Reminder</span>
                  <select
                    aria-label="Reminder"
                    value={draft.reminders[0]?.minutes ?? -1}
                    onChange={(e) => {
                      const m = Number(e.target.value);
                      onChange({ reminders: m < 0 ? [] : [{ method: 'notification', minutes: m }] });
                    }}
                    className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5"
                  >
                    {REMINDERS.map((r) => (
                      <option key={r.label} value={r.minutes}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--border-default)] px-4 py-3">
        <Button type="button" variant="ghost" className="px-2 text-[var(--brand-purple)]" onClick={onMore}>
          More options
        </Button>
        <div className="flex items-center gap-2">
          {error && (
            <span role="alert" className="max-w-[180px] truncate text-xs text-red-500" title={error}>
              {error}
            </span>
          )}
          <Button type="button" onClick={onSave} disabled={saving} className="rounded-full px-5">
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function RowButton({ icon: Icon, label, active, onClick }: { icon: typeof Users; label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={active} className="flex w-full items-center gap-3 rounded-lg px-1 py-1.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]">
      <Icon className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}
