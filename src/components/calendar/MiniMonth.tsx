import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { isSameDay, isSameMonth, startOfMonth, visibleRange, weekdayHeaders } from '@/lib/calendarUtils';

interface MiniMonthProps {
  /** The date the main view is showing. Its month opens by default. */
  anchor: Date;
  onPick: (d: Date) => void;
  today?: Date;
}

/** Month picker for the sidebar. Six week rows always; today is filled; clicking a day moves the main view. */
export default function MiniMonth({ anchor, onPick, today = new Date() }: MiniMonthProps) {
  const [shown, setShown] = useState(() => startOfMonth(anchor));
  useEffect(() => setShown(startOfMonth(anchor)), [anchor]);

  const days = visibleRange('month', shown).days;
  const headers = weekdayHeaders();

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          {shown.toLocaleString(undefined, { month: 'long', year: 'numeric' })}
        </h3>
        <div className="flex">
          <button
            type="button"
            aria-label="Previous month"
            title="Previous month"
            onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() - 1, 1))}
            className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            title="Next month"
            onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() + 1, 1))}
            className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div role="grid" aria-label={shown.toLocaleString(undefined, { month: 'long', year: 'numeric' })} className="grid grid-cols-7 text-center text-[11px] text-[var(--text-muted)]">
        {headers.map((w, i) => (
          <div key={i} role="columnheader" className="py-1">
            {w}
          </div>
        ))}
        {days.map((d) => {
          const inMonth = isSameMonth(d, shown);
          const isToday = isSameDay(d, today);
          const selected = isSameDay(d, anchor);
          const label = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
          let cls = inMonth ? 'text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]' : 'text-[var(--text-muted)] opacity-60 hover:bg-[var(--bg-card-hover)]';
          if (isToday) cls = 'bg-[var(--brand-purple)] font-semibold text-white hover:bg-[var(--brand-purple)]';
          return (
            <button
              key={d.toISOString()}
              type="button"
              aria-label={label}
              aria-pressed={selected}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => onPick(d)}
              className={`m-px h-7 rounded-full text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)] ${cls} ${selected && !isToday ? 'ring-2 ring-inset ring-[var(--brand-purple)]' : ''}`}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
