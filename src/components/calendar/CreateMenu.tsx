import { CalendarClock, CalendarDays, ListChecks, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface CreateMenuProps {
  onEvent: () => void;
  onTask: () => void;
  onSchedule: () => void;
  /** Full width in the side panel, compact in the top bar. */
  fullWidth?: boolean;
}

/** The Create button and its menu: Event, Task, Appointment schedule. */
export default function CreateMenu({ onEvent, onTask, onSchedule, fullWidth = false }: CreateMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Create"
          title="Create"
          className={`rounded-full bg-[#ff3cac] text-white shadow-md hover:bg-[#ff3cac]/90 ${fullWidth ? 'h-11 w-full justify-start gap-2' : 'h-10 w-10 p-0'}`}
        >
          <Plus className="h-5 w-5" />
          {fullWidth && 'Create'}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56 rounded-xl">
        <DropdownMenuItem onSelect={onEvent}>
          <CalendarDays className="mr-2 h-4 w-4" /> Event
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onTask}>
          <ListChecks className="mr-2 h-4 w-4" /> Task
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSchedule}>
          <CalendarClock className="mr-2 h-4 w-4" /> Appointment schedule
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
