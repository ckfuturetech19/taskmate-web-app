import { useEffect, useState } from 'react';
import { Copy, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { cancelBooking, deleteSchedule, saveSchedule, subscribeOwnerRequests } from '@/data/bookingRepo';
import { db } from '@/lib/firebase';
import { BUFFER_CHOICES, DURATION_CHOICES, makeSlug, validateRules } from '@/lib/bookingSlots';
import { BOOKING_DEFAULTS, type AvailabilityBlock, type BookingRequest, type BookingRules, type BookingSchedule, type WeekdayIndex } from '@/types/booking';

const DAYS: Array<{ day: WeekdayIndex; label: string }> = [
  { day: 1, label: 'Monday' },
  { day: 2, label: 'Tuesday' },
  { day: 3, label: 'Wednesday' },
  { day: 4, label: 'Thursday' },
  { day: 5, label: 'Friday' },
  { day: 6, label: 'Saturday' },
  { day: 0, label: 'Sunday' },
];

const minutesLabel = (n: number) => (n === 0 ? 'No buffer' : n % 60 === 0 ? `${n / 60} hour${n === 60 ? '' : 's'}` : `${n} min`);

function whenText(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function bookingLink(slug: string): string {
  return `${window.location.origin}/book/${slug}`;
}

interface BookingScheduleDialogProps {
  uid: string;
  /** null creates a new booking page. */
  schedule: BookingSchedule | null;
  onClose: () => void;
}

/** Setup panel for one appointment schedule: details, weekly hours, closed dates, and its bookings. */
export default function BookingScheduleDialog({ uid, schedule, onClose }: BookingScheduleDialogProps) {
  const isNew = schedule === null;
  const [title, setTitle] = useState(schedule?.title ?? '');
  const [active, setActive] = useState(schedule?.active ?? true);
  const [rules, setRules] = useState<BookingRules>(() =>
    schedule
      ? {
          durationMinutes: schedule.durationMinutes,
          bufferMinutes: schedule.bufferMinutes,
          minNoticeHours: schedule.minNoticeHours,
          windowDays: schedule.windowDays,
          dailyMax: schedule.dailyMax,
          availability: schedule.availability,
          closedDates: schedule.closedDates,
        }
      : BOOKING_DEFAULTS,
  );
  const [newClosed, setNewClosed] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [requests, setRequests] = useState<BookingRequest[]>([]);

  const slug = schedule?.slug;
  useEffect(() => {
    if (!uid || !slug) return;
    return subscribeOwnerRequests(
      { db, uid },
      (list) => setRequests(list.filter((r) => r.slug === slug)),
      (e) => toast(`Could not load bookings: ${e.message}`),
    );
  }, [uid, slug]);

  const block = (day: WeekdayIndex): AvailabilityBlock | undefined => rules.availability.find((b) => b.day === day);

  const setDay = (day: WeekdayIndex, on: boolean, start?: string, end?: string) => {
    setRules((r) => {
      const current = r.availability.find((b) => b.day === day);
      const without = r.availability.filter((b) => b.day !== day);
      if (!on) return { ...r, availability: without };
      const next: AvailabilityBlock = { day, start: start ?? current?.start ?? '09:00', end: end ?? current?.end ?? '17:00' };
      return { ...r, availability: [...without, next].sort((a, b) => a.day - b.day) };
    });
  };

  const addClosed = () => {
    if (!newClosed) return;
    setRules((r) => ({ ...r, closedDates: r.closedDates.includes(newClosed) ? r.closedDates : [...r.closedDates, newClosed].sort() }));
    setNewClosed('');
  };

  const save = async () => {
    if (!title.trim()) {
      setError('Give the booking page a title.');
      return;
    }
    const problem = validateRules(rules);
    if (problem) {
      setError(problem);
      return;
    }
    const id = schedule?.id ?? crypto.randomUUID();
    const next: BookingSchedule = {
      ...rules,
      id,
      title: title.trim(),
      slug: schedule?.slug ?? makeSlug(title),
      active,
      createdAt: schedule?.createdAt ?? new Date().toISOString(),
    };
    setBusy(true);
    try {
      await saveSchedule({ db, uid }, next, isNew);
      toast(isNew ? 'Booking page created' : 'Booking page saved');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!schedule) return;
    setBusy(true);
    try {
      await deleteSchedule({ db, uid }, schedule);
      toast('Booking page deleted');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r: BookingRequest) => {
    try {
      await cancelBooking(db, r);
      toast('Booking cancelled');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not cancel. Try again.');
    }
  };

  const copyLink = async () => {
    if (!schedule) return;
    try {
      await navigator.clipboard.writeText(bookingLink(schedule.slug));
      toast('Link copied');
    } catch {
      toast(bookingLink(schedule.slug));
    }
  };

  const numberField = (label: string, value: number, onChange: (n: number) => void, min: number, max: number, hint?: string) => (
    <label className="space-y-1 text-sm">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <Input type="number" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-9" />
      {hint && <span className="block text-xs text-[var(--text-muted)]">{hint}</span>}
    </label>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{isNew ? 'New appointment schedule' : 'Appointment schedule'}</DialogTitle>
          <DialogDescription>Visitors pick a free time from this page. Each booking appears in the list below.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <label className="block space-y-1 text-sm">
            <span className="text-[var(--text-secondary)]">Title</span>
            <Input aria-label="Booking page title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Intro call" />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="space-y-1 text-sm">
              <span className="text-[var(--text-secondary)]">Duration</span>
              <select
                aria-label="Duration"
                value={rules.durationMinutes}
                onChange={(e) => setRules((r) => ({ ...r, durationMinutes: Number(e.target.value) }))}
                className="h-9 w-full rounded-md border border-[var(--border-default)] bg-transparent px-2 text-sm"
              >
                {DURATION_CHOICES.map((n) => (
                  <option key={n} value={n}>
                    {minutesLabel(n)}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-[var(--text-secondary)]">Buffer between bookings</span>
              <select
                aria-label="Buffer"
                value={rules.bufferMinutes}
                onChange={(e) => setRules((r) => ({ ...r, bufferMinutes: Number(e.target.value) }))}
                className="h-9 w-full rounded-md border border-[var(--border-default)] bg-transparent px-2 text-sm"
              >
                {BUFFER_CHOICES.map((n) => (
                  <option key={n} value={n}>
                    {minutesLabel(n)}
                  </option>
                ))}
              </select>
            </label>
            {numberField('Minimum notice (hours)', rules.minNoticeHours, (n) => setRules((r) => ({ ...r, minNoticeHours: n })), 0, 720)}
            {numberField('Scheduling window (days)', rules.windowDays, (n) => setRules((r) => ({ ...r, windowDays: n })), 1, 60, 'Up to 60 days ahead')}
            {numberField('Daily maximum', rules.dailyMax, (n) => setRules((r) => ({ ...r, dailyMax: n })), 1, 50, 'Bookings per day')}
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-[var(--text-primary)]">Weekly hours</legend>
            {DAYS.map(({ day, label }) => {
              const b = block(day);
              return (
                <div key={day} className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex w-36 items-center gap-2">
                    <Checkbox checked={!!b} onCheckedChange={(c) => setDay(day, c === true)} aria-label={`${label} open`} />
                    {label}
                  </label>
                  {b ? (
                    <>
                      <Input type="time" aria-label={`${label} start`} value={b.start} onChange={(e) => setDay(day, true, e.target.value, b.end)} className="h-8 w-32" />
                      <span className="text-[var(--text-muted)]">to</span>
                      <Input type="time" aria-label={`${label} end`} value={b.end} onChange={(e) => setDay(day, true, b.start, e.target.value)} className="h-8 w-32" />
                    </>
                  ) : (
                    <span className="text-[var(--text-muted)]">Unavailable</span>
                  )}
                </div>
              );
            })}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-[var(--text-primary)]">Closed dates</legend>
            <div className="flex items-center gap-2">
              <Input type="date" aria-label="Closed date" value={newClosed} onChange={(e) => setNewClosed(e.target.value)} className="h-9 w-44" />
              <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={addClosed} disabled={!newClosed}>
                Add closed date
              </Button>
            </div>
            {rules.closedDates.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {rules.closedDates.map((d) => (
                  <li key={d} className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] px-3 py-1 text-xs">
                    {d}
                    <button
                      type="button"
                      aria-label={`Remove closed date ${d}`}
                      onClick={() => setRules((r) => ({ ...r, closedDates: r.closedDates.filter((x) => x !== d) }))}
                      className="rounded-full p-0.5 hover:bg-[var(--bg-card-hover)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={active} onCheckedChange={(c) => setActive(c === true)} aria-label="Accept bookings" />
            Accept bookings on this page
          </label>

          {schedule && (
            <div className="space-y-2 rounded-xl border border-[var(--border-default)] p-3">
              <p className="text-sm font-medium text-[var(--text-primary)]">Public link</p>
              <div className="flex items-center gap-2">
                <Input readOnly aria-label="Public booking link" value={bookingLink(schedule.slug)} className="h-9 text-xs" />
                <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => void copyLink()}>
                  <Copy className="mr-1 h-3.5 w-3.5" /> Copy
                </Button>
              </div>
            </div>
          )}

          {schedule && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-[var(--text-primary)]">Upcoming bookings</p>
              {requests.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">No bookings yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)]">
                  {requests.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate text-[var(--text-primary)]">{r.visitorName || 'Visitor'}</span>
                        <span className="block truncate text-xs text-[var(--text-secondary)]">
                          {whenText(r.startMs)} · {r.visitorEmail}
                        </span>
                      </span>
                      <Button type="button" variant="outline" size="sm" className="shrink-0 rounded-full" onClick={() => void cancel(r)}>
                        Cancel booking
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-500">
              {error}
            </p>
          )}
          {confirmDelete && (
            <p className="text-sm text-[var(--text-secondary)]">
              Delete this booking page? Its public link stops working. Bookings already made stay on record.
            </p>
          )}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {schedule ? (
            confirmDelete ? (
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="rounded-full" onClick={() => setConfirmDelete(false)} disabled={busy}>
                  Keep it
                </Button>
                <Button type="button" variant="destructive" className="rounded-full" onClick={() => void remove()} disabled={busy}>
                  Delete page
                </Button>
              </div>
            ) : (
              <Button type="button" variant="ghost" className="rounded-full" onClick={() => setConfirmDelete(true)} disabled={busy}>
                Delete page
              </Button>
            )
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="rounded-full" onClick={onClose} disabled={busy}>
              Close
            </Button>
            <Button type="button" className="rounded-full" onClick={() => void save()} disabled={busy}>
              {isNew ? 'Create page' : 'Save'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
