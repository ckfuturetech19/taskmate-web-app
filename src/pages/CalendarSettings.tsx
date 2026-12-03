import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { EVENT_COLORS } from '@/components/calendar/colors';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  SHARE_ROLES,
  deleteCalendar,
  removeShare,
  setShareRole,
  shareCalendar,
  subscribeCalendars,
  updateCalendar,
  type CalendarRecord,
  type ShareRole,
} from '@/data/calendarRepo';
import { downloadCalendar } from '@/data/calendarTransfer';
import { defaultTimeZone } from '@/lib/calendarEvents';
import { zoneChoices } from '@/lib/timeZones';

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Try again.');
const SECTION = 'space-y-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5';
const INPUT = 'w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-sm disabled:opacity-60';

function minutesField(value: number, max: number): number {
  return Math.min(max, Math.max(0, Math.round(value)));
}

interface SectionProps {
  cal: CalendarRecord;
  uid: string;
}

/** Name, description, time zone and colour. Only the owner changes these. */
function GeneralSection({ cal, uid }: SectionProps) {
  const isOwner = cal.role === 'owner';
  const [name, setName] = useState(cal.name);
  const [description, setDescription] = useState(cal.description);
  const [timeZone, setTimeZone] = useState(cal.timeZone);
  const [color, setColor] = useState(cal.color);
  const [saving, setSaving] = useState(false);

  // Keep the form in step when the stored calendar changes (another tab, or a save that came back).
  useEffect(() => {
    setName(cal.name);
    setDescription(cal.description);
    setTimeZone(cal.timeZone);
    setColor(cal.color);
  }, [cal.name, cal.description, cal.timeZone, cal.color]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Give the calendar a name.');
      return;
    }
    setSaving(true);
    try {
      await updateCalendar(uid, cal.id, { name: name.trim(), description: description.trim(), timeZone, color });
      toast('Calendar saved');
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="general-heading" className={SECTION}>
      <h2 id="general-heading" className="text-base font-semibold">
        General
      </h2>
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="cal-name">Name</Label>
          <Input id="cal-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!isOwner} maxLength={120} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cal-desc">Description</Label>
          <textarea id="cal-desc" value={description} onChange={(e) => setDescription(e.target.value)} disabled={!isOwner} maxLength={500} rows={3} className={INPUT} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cal-zone">Time zone</Label>
          <select id="cal-zone" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} disabled={!isOwner} className={INPUT}>
            {zoneChoices(timeZone).map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
          <button type="button" className="text-xs font-medium text-[var(--brand-purple)] hover:underline disabled:opacity-50" disabled={!isOwner} onClick={() => setTimeZone(defaultTimeZone())}>
            Use my primary time zone ({defaultTimeZone()})
          </button>
        </div>
        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {EVENT_COLORS.map((col) => (
              <button
                key={col.hex}
                type="button"
                aria-label={`Colour ${col.name}`}
                aria-pressed={color === col.hex}
                disabled={!isOwner}
                onClick={() => setColor(col.hex)}
                className={`h-7 w-7 rounded-full border-2 disabled:opacity-60 ${color === col.hex ? 'border-[var(--text-primary)]' : 'border-transparent'}`}
                style={{ background: col.hex }}
              />
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-[var(--text-secondary)]">Owner: {cal.ownerEmail || 'you'}</p>
        {isOwner && (
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        )}
        {!isOwner && <p className="text-sm text-[var(--text-muted)]">Only the owner can change these settings.</p>}
      </form>
    </section>
  );
}

/** Who else can see or change this calendar. The owner adds people and changes roles. */
function SharingSection({ cal }: { cal: CalendarRecord }) {
  const isOwner = cal.role === 'owner';
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ShareRole>('details');
  const [busy, setBusy] = useState(false);
  const entries = Object.entries(cal.sharing);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      await shareCalendar(cal.ownerUid, cal.id, email, role);
      toast(`Shared with ${email.trim()}`);
      setEmail('');
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const change = async (uid: string, next: ShareRole) => {
    try {
      await setShareRole(cal.ownerUid, cal.id, uid, next);
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const remove = async (uid: string, who: string) => {
    try {
      await removeShare(cal.ownerUid, cal.id, uid);
      toast(`Removed ${who}`);
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  return (
    <section aria-labelledby="sharing-heading" className={SECTION}>
      <h2 id="sharing-heading" className="text-base font-semibold">
        Shared with
      </h2>
      {entries.length === 0 && <p className="text-sm text-[var(--text-secondary)]">Not shared with anyone yet.</p>}
      <ul className="space-y-2">
        {entries.map(([uid, entry]) => (
          <li key={uid} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">{entry.email}</span>
            <select
              aria-label={`Role for ${entry.email}`}
              value={entry.role}
              disabled={!isOwner}
              onChange={(e) => void change(uid, e.target.value as ShareRole)}
              className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-1.5 text-sm disabled:opacity-60"
            >
              {SHARE_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            {isOwner && (
              <Button type="button" variant="outline" size="sm" onClick={() => void remove(uid, entry.email)}>
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {isOwner && (
        <form onSubmit={(e) => void add(e)} className="flex flex-wrap items-end gap-2 border-t border-[var(--border-default)] pt-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="share-email">Add person</Label>
            <Input id="share-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="share-role">Permission</Label>
            <select id="share-role" value={role} onChange={(e) => setRole(e.target.value as ShareRole)} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-2 text-sm">
              {SHARE_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={busy || !email.trim()}>
            {busy ? 'Sharing…' : 'Share'}
          </Button>
          <p className="w-full text-xs text-[var(--text-muted)]">The person must already have a TaskMate account with this email.</p>
        </form>
      )}
      {!isOwner && <p className="text-sm text-[var(--text-muted)]">Only the owner can change who has access.</p>}
    </section>
  );
}

/** Public access. Saving records the setting; the public page and its link are not built yet. */
function PublicSection({ cal, uid }: SectionProps) {
  const isOwner = cal.role === 'owner';
  const [enabled, setEnabled] = useState(cal.publicAccess.enabled);
  const [detail, setDetail] = useState(cal.publicAccess.detail);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await updateCalendar(uid, cal.id, { publicAccess: { enabled, detail } });
      toast('Public access saved');
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="public-heading" className={SECTION}>
      <h2 id="public-heading" className="text-base font-semibold">
        Public access
      </h2>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={enabled} disabled={!isOwner} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 accent-[#7B2FBE]" />
        Make this calendar public
      </label>
      <div className="space-y-1.5">
        <Label htmlFor="public-detail">What people can see</Label>
        <select id="public-detail" value={detail} disabled={!isOwner || !enabled} onChange={(e) => setDetail(e.target.value as 'free_busy' | 'details')} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-2 text-sm disabled:opacity-60">
          <option value="free_busy">Only when I am busy</option>
          <option value="details">Event titles and details</option>
        </select>
      </div>
      <p className="text-xs text-[var(--text-muted)]">The public calendar page is not live yet, so no link is shown.</p>
      {isOwner && (
        <Button type="button" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving…' : 'Save public access'}
        </Button>
      )}
    </section>
  );
}

/** Default event length, task length and buffer used when creating events on this calendar. */
function DefaultsSection({ cal, uid }: SectionProps) {
  const isOwner = cal.role === 'owner';
  const [duration, setDuration] = useState(cal.durationMinutes);
  const [taskDuration, setTaskDuration] = useState(cal.taskDurationMinutes);
  const [buffer, setBuffer] = useState(cal.bufferMinutes);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await updateCalendar(uid, cal.id, {
        durationMinutes: minutesField(duration, 1440),
        taskDurationMinutes: minutesField(taskDuration, 1440),
        bufferMinutes: minutesField(buffer, 240),
      });
      toast('Defaults saved');
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="defaults-heading" className={SECTION}>
      <h2 id="defaults-heading" className="text-base font-semibold">
        Event defaults
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="def-duration">Event length (minutes)</Label>
          <Input id="def-duration" type="number" min={0} max={1440} value={duration} disabled={!isOwner} onChange={(e) => setDuration(Number(e.target.value))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="def-task">Task length (minutes)</Label>
          <Input id="def-task" type="number" min={0} max={1440} value={taskDuration} disabled={!isOwner} onChange={(e) => setTaskDuration(Number(e.target.value))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="def-buffer">Buffer between events (minutes)</Label>
          <Input id="def-buffer" type="number" min={0} max={240} value={buffer} disabled={!isOwner} onChange={(e) => setBuffer(Number(e.target.value))} />
        </div>
      </div>
      {isOwner && (
        <Button type="button" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving…' : 'Save defaults'}
        </Button>
      )}
    </section>
  );
}

/** Calendar ID, the export, and the iCal address (not live yet). */
function IntegrationSection({ cal }: { cal: CalendarRecord }) {
  const canExport = cal.role !== 'free_busy';
  const [exporting, setExporting] = useState(false);

  const exportIt = async () => {
    setExporting(true);
    try {
      await downloadCalendar(cal.ownerUid, cal.id, cal.name);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <section aria-labelledby="integration-heading" className={SECTION}>
      <h2 id="integration-heading" className="text-base font-semibold">
        Integrate calendar
      </h2>
      <div className="space-y-1">
        <p className="text-xs text-[var(--text-muted)]">Calendar ID</p>
        <p className="break-all font-mono text-sm">{cal.id}</p>
      </div>
      <div className="space-y-1">
        <p className="text-xs text-[var(--text-muted)]">Secret iCal address</p>
        <p className="text-sm text-[var(--text-secondary)]">Not available yet. The address needs a server endpoint that is not deployed.</p>
      </div>
      <Button type="button" variant="outline" onClick={() => void exportIt()} disabled={!canExport || exporting}>
        {exporting ? 'Exporting…' : 'Export calendar (.ics)'}
      </Button>
      {!canExport && <p className="text-xs text-[var(--text-muted)]">You can see when this calendar is busy, but not its events, so you cannot export it.</p>}
    </section>
  );
}

/** Soft-deletes the calendar. Events go to Trash and sharing ends. */
function DangerSection({ cal, uid }: SectionProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await deleteCalendar(uid, cal.id);
      toast(`Deleted ${cal.name}`);
      navigate('/calendar');
    } catch (err) {
      toast.error(errorText(err));
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="danger-heading" className={`${SECTION} border-red-300`}>
      <h2 id="danger-heading" className="text-base font-semibold">
        Delete calendar
      </h2>
      <p className="text-sm text-[var(--text-secondary)]">Its events move to Trash and everyone it is shared with loses access.</p>
      <Button type="button" variant="outline" className="border-red-400 text-red-600" onClick={() => setOpen(true)}>
        Delete calendar
      </Button>
      <Dialog open={open} onOpenChange={(o) => !o && setOpen(false)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle>Delete {cal.name}?</DialogTitle>
            <DialogDescription>
              Its events go to Trash and stay there for 30 days. People it is shared with will no longer see it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void confirm()} disabled={busy} className="bg-red-600 text-white hover:bg-red-700">
              {busy ? 'Deleting…' : 'Delete calendar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

const CalendarSettingsPage = () => {
  const { ownerUid = '', calendarId = '' } = useParams();
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const email = user?.email ?? '';
  const [calendars, setCalendars] = useState<CalendarRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    return subscribeCalendars(uid, { timeZone: defaultTimeZone(), email }, setCalendars, (e) => setLoadError(e.message));
  }, [uid, email]);

  const cal = calendars?.find((c) => c.id === calendarId && c.ownerUid === ownerUid) ?? null;

  let body;
  if (loadError) {
    body = <p role="alert" className="text-sm text-red-500">{loadError}</p>;
  } else if (!uid || calendars === null) {
    body = <p className="text-sm text-[var(--text-secondary)]">Loading calendar settings…</p>;
  } else if (!cal) {
    body = (
      <p className="text-sm text-[var(--text-secondary)]">
        This calendar is not on your list. <Link to="/calendar" className="font-medium text-[var(--brand-purple)] hover:underline">Back to calendar</Link>
      </p>
    );
  } else {
    const isOwner = cal.role === 'owner';
    body = (
      <div className="space-y-6">
        <GeneralSection cal={cal} uid={uid} />
        <SharingSection cal={cal} />
        <PublicSection cal={cal} uid={uid} />
        <DefaultsSection cal={cal} uid={uid} />
        <IntegrationSection cal={cal} />
        {isOwner && <DangerSection cal={cal} uid={uid} />}
      </div>
    );
  }

  return (
    <AppLayout title="Calendar settings">
      <div className="mx-auto max-w-3xl space-y-6 p-4">
        <div className="flex items-center gap-3">
          <Link to="/calendar" aria-label="Back to calendar" className="rounded-full p-2 hover:bg-[var(--bg-card-hover)]">
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
          <h1 className="text-xl font-semibold">{cal ? `${cal.name} settings` : 'Calendar settings'}</h1>
        </div>
        {body}
      </div>
    </AppLayout>
  );
};

export default CalendarSettingsPage;
