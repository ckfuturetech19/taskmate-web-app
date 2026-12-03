import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search as SearchIcon, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fetchGuests, subscribeEvents, type SharedRead } from '@/data/calendarRepo';
import type { CalendarEvent, Guest } from '@/lib/calendarEvents';
import { timeLabel } from '@/lib/calendarItems';
import { useCalendarDisplay } from '@/lib/calendarPrefs';
import { toDateInput } from '@/lib/calendarUtils';
import { EMPTY_FILTERS, groupByDay, matchesSearch, sortResults, type SearchFilters, type SearchScope } from '@/lib/calendarSearch';

/** Search looks this many years either side of today. */
const SPAN_YEARS = 2;

const SCOPES: Array<{ value: SearchScope; label: string }> = [
  { value: 'active', label: 'Active calendars' },
  { value: 'all', label: 'All calendars' },
  { value: 'mine', label: 'All mine' },
  { value: 'others', label: 'All others' },
  { value: 'one', label: 'One calendar' },
];

interface SearchScreenProps {
  uid: string;
  sharedList: SharedRead[];
  /** Events the viewer was invited to (another person owns them). They are searched with the viewer's own events. */
  invited: CalendarEvent[];
  /** Every calendar the user can see: the key (id) and the name. Feeds the "One calendar" picker. */
  calendars: Array<{ id: string; name: string }>;
  isOn: (ownerUid: string, calendarId: string) => boolean;
  onBack: () => void;
  /** Opens the calendar on the day of a result. */
  onOpenDay: (day: Date) => void;
}

const hasFilter = (f: SearchFilters) =>
  f.scope !== 'all' || !!(f.what.trim() || f.who.trim() || f.where.trim() || f.without.trim() || f.from || f.to);

/** Search across past and future events. Results form an agenda grouped by date. */
export default function SearchScreen({ uid, sharedList, invited, calendars, isOn, onBack, onOpenDay }: SearchScreenProps) {
  const { hour12 } = useCalendarDisplay();
  const [filters, setFilters] = useState<SearchFilters>(EMPTY_FILTERS);
  const [panelOpen, setPanelOpen] = useState(false);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const span = useMemo(() => {
    const now = new Date();
    const from = new Date(now);
    from.setFullYear(from.getFullYear() - SPAN_YEARS);
    const to = new Date(now);
    to.setFullYear(to.getFullYear() + SPAN_YEARS);
    return { from, to };
  }, []);

  useEffect(
    () => subscribeEvents(uid, span.from, span.to, sharedList, setEvents, (e) => setError(e.message)),
    [uid, span, sharedList],
  );

  const set = (patch: Partial<SearchFilters>) => setFilters((f) => ({ ...f, ...patch }));

  // The viewer's own events and the events they were invited to, one entry per event.
  const everything = useMemo(() => {
    if (!events) return null;
    const byKey = new Map<string, CalendarEvent>();
    for (const ev of [...events, ...invited]) byKey.set(`${ev.ownerUid ?? uid}/${ev.id}`, ev);
    return [...byKey.values()];
  }, [events, invited, uid]);

  // "Who" matches guest names, which live in each event's guest rows. The rows are read only for the
  // events that pass the other filters, once per event version, and a list the viewer may not read matches nothing.
  /** Guest lists by event version (null when the viewer may not read the list). */
  const [guestRows, setGuestRows] = useState<Record<string, Guest[] | null>>({});
  const requested = useRef(new Set<string>());
  const who = filters.who.trim();
  useEffect(() => {
    if (!everything || !who) return;
    const ctx = { uid, isOn };
    const todo = everything
      .filter((ev) => matchesSearch(ev, { ...filters, who: '' }, ctx))
      .map((ev) => ({ key: `${ev.ownerUid ?? uid}/${ev.id}/${ev.version}`, owner: ev.ownerUid ?? uid, eventId: ev.id }))
      .filter((t) => !requested.current.has(t.key));
    if (todo.length === 0) return;
    todo.forEach((t) => requested.current.add(t.key));
    void Promise.all(todo.map(async (t) => [t.key, await fetchGuests(t.owner, t.eventId)] as const)).then((pairs) =>
      setGuestRows((prev) => ({ ...prev, ...Object.fromEntries(pairs) })),
    );
  }, [everything, who, filters, uid, isOn]);

  const days = useMemo(() => {
    if (!everything) return [];
    const ctx = { uid, isOn };
    const withGuests = everything.map((ev) => {
      const guests = guestRows[`${ev.ownerUid ?? uid}/${ev.id}/${ev.version}`];
      return guests ? { ...ev, guests, guestsLoaded: true } : ev;
    });
    return groupByDay(sortResults(withGuests.filter((ev) => matchesSearch(ev, filters, ctx))));
  }, [everything, filters, uid, isOn, guestRows]);

  // Scroll to the first day that is today or later, so the next upcoming match is in view.
  const today = toDateInput(new Date());
  const nextIndex = days.findIndex((d) => d.day >= today);
  const nextRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    nextRef.current?.scrollIntoView({ block: 'start' });
  }, [days]);

  const openResult = (ev: CalendarEvent) => {
    const [y, m, d] = ev.startDate.split('-').map(Number);
    onOpenDay(new Date(y, m - 1, d));
  };

  const total = days.reduce((n, d) => n + d.events.length, 0);

  return (
    <section aria-label="Search" className="flex min-w-0 flex-1 flex-col gap-4 p-3 sm:p-4">
      <header className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Back to calendar" title="Back to calendar" onClick={onBack} className="rounded-full">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="relative min-w-0 flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            type="search"
            aria-label="Search events"
            placeholder="Search events"
            value={filters.what}
            onChange={(e) => set({ what: e.target.value })}
            className="rounded-full pl-9"
            autoFocus
          />
        </div>
        <Button variant="outline" size="sm" className="rounded-full px-4" aria-expanded={panelOpen} aria-controls="search-filters" onClick={() => setPanelOpen((o) => !o)}>
          <SlidersHorizontal className="mr-1.5 h-4 w-4" /> Filters
        </Button>
      </header>

      {panelOpen && (
        <form
          id="search-filters"
          aria-label="Search filters"
          className="grid gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            setPanelOpen(false);
          }}
        >
          <label className="space-y-1 text-sm">
            <span className="text-[var(--text-secondary)]">Search in</span>
            <select
              className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-2"
              value={filters.scope}
              onChange={(e) => {
                const scope = e.target.value as SearchScope;
                set({ scope, calendar: scope === 'one' ? filters.calendar || calendars[0]?.id || '' : filters.calendar });
              }}
            >
              {SCOPES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {filters.scope === 'one' && (
            <label className="space-y-1 text-sm">
              <span className="text-[var(--text-secondary)]">Calendar</span>
              <select className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-2" value={filters.calendar ?? ''} onChange={(e) => set({ calendar: e.target.value })}>
                {calendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="space-y-1 text-sm">
            <span className="text-[var(--text-secondary)]">What</span>
            <Input value={filters.what} onChange={(e) => set({ what: e.target.value })} placeholder="Title or details" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-[var(--text-secondary)]">Who</span>
            <Input value={filters.who} onChange={(e) => set({ who: e.target.value })} placeholder="Name or email" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-[var(--text-secondary)]">Where</span>
            <Input value={filters.where} onChange={(e) => set({ where: e.target.value })} placeholder="Location" />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-[var(--text-secondary)]">Doesn&apos;t have</span>
            <Input value={filters.without} onChange={(e) => set({ without: e.target.value })} placeholder="Words to leave out" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-sm">
              <span className="text-[var(--text-secondary)]">From date</span>
              <Input type="date" aria-label="From date" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-[var(--text-secondary)]">To date</span>
              <Input type="date" aria-label="To date" value={filters.to} onChange={(e) => set({ to: e.target.value })} />
            </label>
          </div>
          <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <Button type="button" variant="ghost" className="rounded-full" onClick={() => setFilters(EMPTY_FILTERS)}>
              Reset
            </Button>
            <Button type="submit" className="rounded-full">
              Search
            </Button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}

      {events === null ? (
        <p className="text-sm text-[var(--text-secondary)]">Loading events…</p>
      ) : !hasFilter(filters) ? (
        <p className="text-sm text-[var(--text-secondary)]">Type to search your events, or open Filters to narrow the search.</p>
      ) : total === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">No events match this search.</p>
      ) : (
        <p className="text-xs text-[var(--text-muted)]" aria-live="polite">
          {total} {total === 1 ? 'result' : 'results'}
        </p>
      )}

      <div className="space-y-4">
        {days.map((d, i) => {
          const [y, m, dd] = d.day.split('-').map(Number);
          const heading = new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
          return (
            <section key={d.day} aria-label={heading} ref={i === nextIndex ? (el) => (nextRef.current = el) : undefined} data-next={i === nextIndex ? 'true' : undefined}>
              <h3 className="mb-1 text-sm font-medium text-[var(--text-secondary)]">{heading}</h3>
              <ul className="divide-y divide-[var(--border-default)] rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)]">
                {d.events.map((ev) => (
                  <li key={ev.id}>
                    <button type="button" onClick={() => openResult(ev)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--bg-card-hover)]">
                      <span className="w-28 shrink-0 text-xs text-[var(--text-secondary)]">{ev.allDay ? 'All day' : timeLabel(new Date(ev.startMs), hour12)}</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{ev.title || 'Untitled event'}</span>
                      {ev.location && <span className="hidden max-w-[30%] truncate text-xs text-[var(--text-muted)] md:block">{ev.location}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
