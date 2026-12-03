import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { bookSlot, cancelBooking, getBookingPage, getBookingRequest, SlotTakenError, subscribeBookedSpans, type PublicPage } from '@/data/bookingRepo';
import { db } from '@/lib/firebase';
import { openSlots, type OpenSlot } from '@/lib/bookingSlots';
import type { BookedSpan, BookingRequest } from '@/types/booking';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function zoneName(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ');
  } catch {
    return 'your time zone';
  }
}

function longWhen(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function timeOnly(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function dayLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Shell for the public pages: no sign-in, just the TaskMate name. */
function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)]">
      <header className="flex items-center gap-2 px-6 py-4">
        <span className="text-base font-semibold">TaskMate</span>
      </header>
      <main className="mx-auto w-full max-w-3xl px-4 pb-16">{children}</main>
    </div>
  );
}

/** The public booking page: pick a day and a free time, then give a name and email. */
export default function BookingPage() {
  const { slug = '' } = useParams();
  const [page, setPage] = useState<PublicPage | null | undefined>(undefined);
  const [spans, setSpans] = useState<BookedSpan[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [dayChoice, setDayChoice] = useState<string | null>(null);
  const [picked, setPicked] = useState<OpenSlot | null>(null);
  const [visitor, setVisitor] = useState({ name: '', email: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [done, setDone] = useState<{ requestId: string; slot: OpenSlot } | null>(null);

  useEffect(() => {
    let alive = true;
    getBookingPage(db, slug)
      .then((p) => alive && setPage(p))
      .catch(() => alive && setPage(null));
    return () => {
      alive = false;
    };
  }, [slug]);

  useEffect(() => subscribeBookedSpans(db, slug, setSpans, () => setSpans([])), [slug]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const slots = useMemo(() => (page ? openSlots(page, now, spans) : []), [page, now, spans]);
  const days = useMemo(() => {
    const map = new Map<string, OpenSlot[]>();
    for (const s of slots) map.set(s.dayKey, [...(map.get(s.dayKey) ?? []), s]);
    return [...map.entries()].map(([key, list]) => ({ key, list }));
  }, [slots]);
  const activeDay = days.find((d) => d.key === dayChoice) ?? days[0];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!page || !picked) return;
    if (!visitor.name.trim()) {
      setFormError('Enter your name.');
      return;
    }
    if (!EMAIL.test(visitor.email.trim())) {
      setFormError('Enter a valid email address.');
      return;
    }
    setFormError(null);
    setBooking(true);
    try {
      const requestId = await bookSlot(db, page, picked.startMs, picked.endMs, visitor);
      setDone({ requestId, slot: picked });
    } catch (err) {
      if (err instanceof SlotTakenError) {
        toast(err.message);
        setPicked(null);
      } else {
        toast('Could not book this time. Try again.');
      }
    } finally {
      setBooking(false);
    }
  };

  if (page === undefined) {
    return (
      <PublicShell>
        <p className="py-10 text-sm text-[var(--text-secondary)]">Loading…</p>
      </PublicShell>
    );
  }

  if (page === null) {
    return (
      <PublicShell>
        <section className="mt-10 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-8 text-center">
          <h1 className="text-xl font-medium">This booking page is not available</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">The link may be out of date, or the page is closed for bookings.</p>
        </section>
      </PublicShell>
    );
  }

  if (done) {
    return (
      <PublicShell>
        <section className="mt-10 space-y-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-8">
          <h1 className="text-xl font-medium">You are booked</h1>
          <p className="text-[var(--text-primary)]">
            {page.title} · {longWhen(done.slot.startMs)} – {timeOnly(done.slot.endMs)}
          </p>
          <p className="text-sm text-[var(--text-secondary)]">
            Times are shown in {zoneName()}. Keep this link to cancel or pick another time:
          </p>
          <p className="break-all rounded-lg bg-[var(--bg-base)] p-3 text-xs">{`${window.location.origin}/book/cancel/${done.requestId}`}</p>
          <Link to={`/book/cancel/${done.requestId}`} className="inline-block text-sm font-medium text-[var(--brand-purple)] underline-offset-2 hover:underline">
            Open the cancel and change page
          </Link>
        </section>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <section className="mt-6 space-y-1 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-6">
        <h1 className="text-2xl font-medium">{page.title}</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {page.durationMinutes} min · Times are shown in {zoneName()}
        </p>
      </section>

      {days.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-6 text-sm text-[var(--text-secondary)]">
          No times are free right now. Check back later.
        </p>
      ) : (
        <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-label="Pick a day" className="space-y-2">
            <h2 className="text-sm font-medium text-[var(--text-secondary)]">Pick a day</h2>
            <ul className="grid max-h-96 grid-cols-2 gap-2 overflow-y-auto pr-1">
              {days.map((d) => (
                <li key={d.key}>
                  <button
                    type="button"
                    aria-pressed={activeDay?.key === d.key}
                    onClick={() => {
                      setDayChoice(d.key);
                      setPicked(null);
                    }}
                    className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                      activeDay?.key === d.key ? 'border-[var(--brand-purple)] bg-[var(--bg-card-hover)]' : 'border-[var(--border-default)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)]'
                    }`}
                  >
                    <span className="block font-medium">{dayLabel(d.key)}</span>
                    <span className="block text-xs text-[var(--text-muted)]">{d.list.length} time{d.list.length === 1 ? '' : 's'}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section aria-label="Pick a time" className="space-y-3">
            <h2 className="text-sm font-medium text-[var(--text-secondary)]">{activeDay ? dayLabel(activeDay.key) : 'Pick a time'}</h2>
            <ul className="grid grid-cols-2 gap-2">
              {(activeDay?.list ?? []).map((s) => (
                <li key={s.startMs}>
                  <button
                    type="button"
                    aria-pressed={picked?.startMs === s.startMs}
                    onClick={() => {
                      setPicked(s);
                      setFormError(null);
                    }}
                    className={`w-full rounded-full border px-3 py-2 text-sm ${
                      picked?.startMs === s.startMs ? 'border-[var(--brand-purple)] bg-[var(--brand-purple)] text-white' : 'border-[var(--border-default)] hover:bg-[var(--bg-card-hover)]'
                    }`}
                  >
                    {timeOnly(s.startMs)}
                  </button>
                </li>
              ))}
            </ul>

            {picked && (
              <form onSubmit={submit} className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4">
                <p className="text-sm">
                  {longWhen(picked.startMs)} – {timeOnly(picked.endMs)}
                </p>
                <label className="block space-y-1 text-sm">
                  <span className="text-[var(--text-secondary)]">Name</span>
                  <Input autoComplete="name" value={visitor.name} onChange={(e) => setVisitor((v) => ({ ...v, name: e.target.value }))} maxLength={120} />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="text-[var(--text-secondary)]">Email</span>
                  <Input type="email" autoComplete="email" value={visitor.email} onChange={(e) => setVisitor((v) => ({ ...v, email: e.target.value }))} maxLength={200} />
                </label>
                {formError && (
                  <p role="alert" className="text-sm text-red-500">
                    {formError}
                  </p>
                )}
                <Button type="submit" className="w-full rounded-full" disabled={booking}>
                  {booking ? 'Booking…' : 'Confirm booking'}
                </Button>
              </form>
            )}
          </section>
        </div>
      )}
    </PublicShell>
  );
}

/** Cancel page for one booking. The request id in the link is the only key needed. */
export function BookingCancelPage() {
  const { requestId = '' } = useParams();
  const [req, setReq] = useState<BookingRequest | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getBookingRequest(db, requestId)
      .then((r) => alive && setReq(r))
      .catch(() => alive && setReq(null));
    return () => {
      alive = false;
    };
  }, [requestId]);

  const cancel = async () => {
    if (!req) return;
    setBusy(true);
    try {
      await cancelBooking(db, req);
      setReq({ ...req, status: 'cancelled' });
      toast('Your booking is cancelled');
    } catch {
      toast('Could not cancel. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (req === undefined) {
    return (
      <PublicShell>
        <p className="py-10 text-sm text-[var(--text-secondary)]">Loading…</p>
      </PublicShell>
    );
  }

  if (req === null) {
    return (
      <PublicShell>
        <section className="mt-10 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-8 text-center">
          <h1 className="text-xl font-medium">This link is no longer valid</h1>
        </section>
      </PublicShell>
    );
  }

  const cancelled = req.status === 'cancelled';
  return (
    <PublicShell>
      <section className="mt-10 space-y-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-8">
        <h1 className="text-xl font-medium">{cancelled ? 'Booking cancelled' : 'Your booking'}</h1>
        <p>
          {req.scheduleTitle} · {longWhen(req.startMs)} – {timeOnly(req.endMs)}
        </p>
        {!cancelled && (
          <Button variant="outline" className="rounded-full" onClick={() => void cancel()} disabled={busy}>
            Cancel this booking
          </Button>
        )}
        <p className="text-sm text-[var(--text-secondary)]">
          {cancelled ? 'The time is free again. ' : 'To change the time, cancel and pick another one. '}
          <Link to={`/book/${req.slug}`} className="font-medium text-[var(--brand-purple)] underline-offset-2 hover:underline">
            Pick another time
          </Link>
        </p>
      </section>
    </PublicShell>
  );
}
