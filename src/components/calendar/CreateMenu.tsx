import { useRef } from 'react';
import { CalendarClock, CalendarDays, ListChecks, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { PopupAnchor } from './DayPopup';

interface CreateMenuProps {
  onEvent: () => void;
  /** Gets the Create button's position, so the task popup opens beside the button that was used. */
  onTask: (anchor: PopupAnchor | null) => void;
  onSchedule: () => void;
  /** icon: round button in the calendar top bar. block: full width in the side panel. pill: labelled, for page headers. */
  variant?: 'icon' | 'block' | 'pill';
  disabled?: boolean;
}

const SIZE = {
  icon: 'h-10 w-10 p-0',
  block: 'h-11 w-full justify-start gap-2 px-4',
  pill: 'h-10 gap-2 px-4',
} as const;

/** The Create button and its menu: Event, Task, Appointment schedule. */
export default function CreateMenu({ onEvent, onTask, onSchedule, variant = 'icon', disabled = false }: CreateMenuProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const openTask = () => {
    const r = trigger.current?.getBoundingClientRect();
    onTask(r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          ref={trigger}
          aria-label="Create"
          title="Create"
          disabled={disabled}
          className={`rounded-full bg-[#ff3cac] text-white shadow-md hover:bg-[#ff3cac]/90 ${SIZE[variant]}`}
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          {variant !== 'icon' && <span>Create</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={6} className="w-56 rounded-xl">
        <DropdownMenuItem onSelect={onEvent}>
          <CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" /> Event
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={openTask}>
          <ListChecks className="mr-2 h-4 w-4" aria-hidden="true" /> Task
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSchedule}>
          <CalendarClock className="mr-2 h-4 w-4" aria-hidden="true" /> Appointment schedule
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
