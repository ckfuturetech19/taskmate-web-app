import { CalendarDays, ListChecks } from 'lucide-react';
import type { CalendarSurface } from '@/lib/calendarPrefs';

/** Switches the whole screen between the calendar and Tasks mode. */
export default function SurfaceToggle({ surface, onChange }: { surface: CalendarSurface; onChange: (s: CalendarSurface) => void }) {
  const options: Array<{ id: CalendarSurface; label: string; Icon: typeof CalendarDays }> = [
    { id: 'calendar', label: 'Calendar', Icon: CalendarDays },
    { id: 'tasks', label: 'Tasks', Icon: ListChecks },
  ];
  return (
    <div role="group" aria-label="Calendar or Tasks" className="inline-flex rounded-full border border-[var(--border-default)] p-0.5">
      {options.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={surface === id}
          onClick={() => onChange(id)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ${
            surface === id ? 'bg-[var(--brand-purple)] text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]'
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
