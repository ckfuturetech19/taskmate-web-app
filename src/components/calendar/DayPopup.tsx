import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { itemColor, itemsOnDay, timeLabel, type CalendarItem } from '@/lib/calendarItems';
import { useCalendarDisplay } from '@/lib/calendarPrefs';
import { isSameDay } from '@/lib/calendarUtils';

export interface PopupAnchor {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

interface DayPopupProps {
  day: Date;
  items: CalendarItem[];
  anchor: PopupAnchor | null;
  today?: Date;
  onOpenItem: (it: CalendarItem) => void;
  onClose: () => void;
  onOpenDay?: (day: Date) => void;
}

const WIDTH = 300;

/** Small day popup: lists the day's events. Used by "+N more" in Month view and by Year view. */
export default function DayPopup({ day, items, anchor, today = new Date(), onOpenItem, onClose, onOpenDay }: DayPopupProps) {
  const { hour12 } = useCalendarDisplay();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 80, left: 80 });
  const dayItems = itemsOnDay(items, day);

  // Place next to the anchor, kept inside the viewport.
  useLayoutEffect(() => {
    const height = ref.current?.offsetHeight ?? 240;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!anchor) {
      setPos({ top: Math.max(16, (vh - height) / 2), left: Math.max(16, (vw - WIDTH) / 2) });
      return;
    }
    let left = anchor.left;
    if (left + WIDTH > vw - 16) left = Math.max(16, anchor.right - WIDTH);
    let top = anchor.bottom + 8;
    if (top + height > vh - 16) top = Math.max(16, anchor.top - height - 8);
    setPos({ top, left });
  }, [anchor, dayItems.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  const isToday = isSameDay(day, today);
  const heading = day.toLocaleDateString(undefined, { weekday: 'long' });
  const dateLine = day.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="false"
      aria-label={`Events on ${dateLine}`}
      style={{ top: pos.top, left: pos.left, width: WIDTH }}
      className="fixed z-50 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-4 shadow-[var(--shadow-modal)]"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">{heading}</p>
          {onOpenDay ? (
            <button
              type="button"
              onClick={() => onOpenDay(day)}
              className={`mt-0.5 text-left text-lg font-semibold hover:underline ${isToday ? 'text-[var(--brand-purple)]' : 'text-[var(--text-primary)]'}`}
            >
              {dateLine}
            </button>
          ) : (
            <p className="mt-0.5 text-lg font-semibold text-[var(--text-primary)]">{dateLine}</p>
          )}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-purple)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {dayItems.length === 0 ? (
        <p className="py-2 text-sm text-[var(--text-secondary)]">No events scheduled.</p>
      ) : (
        <ul className="max-h-72 space-y-1 overflow-auto">
          {dayItems.map((it) => (
            <li key={it.key}>
              <button
                type="button"
                onClick={() => onOpenItem(it)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-[var(--bg-card-hover)]"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: itemColor(it) }} />
                <span className="w-20 shrink-0 text-xs text-[var(--text-secondary)]">{it.allDay ? 'All day' : timeLabel(it.start, hour12)}</span>
                <span className={`min-w-0 truncate text-[var(--text-primary)] ${(it.completed || it.declined) ? 'line-through opacity-60' : ''}`}>{it.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
