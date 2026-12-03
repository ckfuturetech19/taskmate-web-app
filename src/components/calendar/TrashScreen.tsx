import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import { isPastTrashWindow, purgeEvent, restoreEvent, subscribeTrash, TRASH_DAYS, type CalendarRecord } from '@/data/calendarRepo';
import type { CalendarEvent } from '@/lib/calendarEvents';

const ALL = 'all';

interface TrashScreenProps {
  uid: string;
  /** The user's own calendars, for names. */
  calendars: CalendarRecord[];
  onBack: () => void;
}

type Confirm = { kind: 'one'; ev: CalendarEvent } | { kind: 'empty' } | null;

/** Trash: deleted events, grouped by calendar, with restore, delete forever and Empty trash. */
export default function TrashScreen({ uid, calendars, onBack }: TrashScreenProps) {
  const [items, setItems] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<string>(ALL);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const purging = useRef(new Set<string>());

  useEffect(() => subscribeTrash(uid, setItems, (e) => setError(e.message)), [uid]);

  // Events older than the trash window are removed when this page opens, as the spec describes.
  useEffect(() => {
    if (!items) return;
    for (const ev of items) {
      if (isPastTrashWindow(ev.deletedAt) && !purging.current.has(ev.id)) {
        purging.current.add(ev.id);
        void purgeEvent(uid, ev.id).catch(() => purging.current.delete(ev.id));
      }
    }
  }, [items, uid]);

  const names = useMemo(() => new Map(calendars.filter((c) => c.ownerUid === uid).map((c) => [c.id, c.name])), [calendars, uid]);
  const calendarIds = useMemo(() => [...new Set((items ?? []).map((ev) => ev.calendarId))], [items]);
  const shown = useMemo(() => (items ?? []).filter((ev) => pick === ALL || ev.calendarId === pick), [items, pick]);
  const nameOf = (id: string) => names.get(id) ?? id;

  const restore = async (ev: CalendarEvent) => {
    setBusy(true);
    try {
      await restoreEvent(uid, ev.id);
      toast('Event restored');
    } catch {
      toast('Could not restore this event. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const purgeMany = async (list: CalendarEvent[]) => {
    setBusy(true);
    let failed = 0;
    for (const ev of list) {
      try {
        await purgeEvent(uid, ev.id);
      } catch {
        failed += 1;
      }
    }
    setBusy(false);
    toast(failed === 0 ? `Deleted ${list.length === 1 ? 'the event' : `${list.length} events`} forever` : `${failed} could not be deleted. Try again.`);
  };

  const runConfirm = async () => {
    const c = confirm;
    setConfirm(null);
    if (!c) return;
    if (c.kind === 'one') await purgeMany([c.ev]);
    else await purgeMany(shown);
  };

  return (
    <section aria-label="Trash" className="flex min-w-0 flex-1 flex-col gap-4 p-3 sm:p-4">
      <header className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Back to calendar" title="Back to calendar" onClick={onBack} className="rounded-full">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h2 className="text-[20px] font-medium text-[var(--text-primary)]">Trash</h2>
        <div className="ml-auto">
          <Button variant="outline" size="sm" className="rounded-full px-4" disabled={busy || shown.length === 0} onClick={() => setConfirm({ kind: 'empty' })}>
            Empty trash
          </Button>
        </div>
      </header>

      <p className="text-sm text-[var(--text-secondary)]">
        Items are removed after {TRASH_DAYS} days. Restore an event to put it back on its calendar.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row">
        <nav aria-label="Calendars in trash" className="w-full shrink-0 space-y-1 md:w-60">
          <button
            type="button"
            aria-pressed={pick === ALL}
            onClick={() => setPick(ALL)}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${pick === ALL ? 'bg-[var(--bg-card-hover)] font-medium' : 'hover:bg-[var(--bg-card-hover)]'}`}
          >
            <span>All calendars</span>
            <span className="text-xs text-[var(--text-muted)]">{items?.length ?? 0}</span>
          </button>
          {calendarIds.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={pick === id}
              onClick={() => setPick(id)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${pick === id ? 'bg-[var(--bg-card-hover)] font-medium' : 'hover:bg-[var(--bg-card-hover)]'}`}
            >
              <span className="truncate">{nameOf(id)}</span>
              <span className="text-xs text-[var(--text-muted)]">{(items ?? []).filter((ev) => ev.calendarId === id).length}</span>
            </button>
          ))}
        </nav>

        <div className="min-w-0 flex-1">
          {items === null ? (
            <p className="text-sm text-[var(--text-secondary)]">Loading…</p>
          ) : shown.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-default)] p-8 text-center">
              <p className="font-medium">Trash is empty</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">Deleted events show up here for {TRASH_DAYS} days.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-default)] rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)]">
              {shown.map((ev) => (
                <li key={ev.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{ev.title || 'Untitled event'}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {nameOf(ev.calendarId)} · Date {new Date(ev.startMs).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                      {ev.deletedAt && ` · Deleted ${new Date(ev.deletedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" className="rounded-full" disabled={busy} onClick={() => void restore(ev)}>
                    Restore
                  </Button>
                  <Button variant="ghost" size="sm" className="rounded-full text-red-500" disabled={busy} aria-label={`Delete forever: ${ev.title || 'Untitled event'}`} onClick={() => setConfirm({ kind: 'one', ev })}>
                    Delete forever
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle>{confirm?.kind === 'empty' ? 'Empty trash?' : 'Delete forever?'}</DialogTitle>
            <DialogDescription>
              {confirm?.kind === 'empty'
                ? `${shown.length === 1 ? 'This event' : `These ${shown.length} events`} will be deleted forever. This cannot be undone.`
                : 'This event will be deleted forever. This cannot be undone.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void runConfirm()}>
              {confirm?.kind === 'empty' ? 'Empty trash' : 'Delete forever'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
