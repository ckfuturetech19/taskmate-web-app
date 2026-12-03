import { useEffect, useState } from 'react';
import { hourCycle } from '@/lib/calendarItems';
import { useCalendarDisplay } from '@/lib/calendarPrefs';

interface WorldClockProps {
  /** The primary zone (an IANA name), or null for the device's own zone. */
  primaryZone: string | null;
  /** Extra zones, in the order they were added. */
  zones: string[];
}

const prettyZone = (z: string) => z.replace(/_/g, ' ');

/** The clock time in one zone, and whether that zone's date is tomorrow or yesterday from here. */
function zoneTime(zone: string | undefined, now: Date, hour12: boolean | undefined): { time: string; day: string } {
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hourCycle: hourCycle(hour12), timeZone: zone }).format(now);
  // en-CA formats as YYYY-MM-DD, so the dates compare as text.
  const dayIn = (tz: string | undefined) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: tz }).format(now);
  const there = dayIn(zone);
  const here = dayIn(undefined);
  return { time, day: there > here ? 'Tomorrow' : there < here ? 'Yesterday' : '' };
}

/** The world clock: the primary zone (or the device's zone) first, then each zone the user added. Refreshes every 30 seconds. */
export default function WorldClock({ primaryZone, zones }: WorldClockProps) {
  const { hour12 } = useCalendarDisplay();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const rows: Array<string | undefined> = [primaryZone ?? undefined, ...zones];
  return (
    <section aria-label="World clock" className="space-y-2 border-t border-[var(--border-default)] p-3">
      <h2 className="text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">World clock</h2>
      <ul className="space-y-1.5">
        {rows.map((zone, i) => {
          const { time, day } = zoneTime(zone, now, hour12);
          return (
            <li key={`${zone ?? 'device'}-${i}`} className="flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 truncate">{zone ? prettyZone(zone) : 'Device time zone'}</span>
              <span className="shrink-0 tabular-nums">
                {time}
                {day && <span className="ml-1 text-xs text-[var(--text-secondary)]">{day}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
