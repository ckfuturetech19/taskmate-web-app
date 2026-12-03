import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Scope } from '@/lib/calendarSeries';

export type ScopeAction = 'edit' | 'move' | 'resize' | 'delete';

const OPTIONS: { value: Scope; label: string }[] = [
  { value: 'this', label: 'This event' },
  { value: 'following', label: 'This and following events' },
  { value: 'all', label: 'All events' },
];

interface ScopeDialogProps {
  open: boolean;
  action: ScopeAction;
  onCancel: () => void;
  onConfirm: (scope: Scope) => void;
}

/** Asked before a change to one occurrence of a repeating event (master prompt, section 4 "Recurrence"). */
export default function ScopeDialog({ open, action, onCancel, onConfirm }: ScopeDialogProps) {
  const [scope, setScope] = useState<Scope>('this');

  useEffect(() => {
    if (open) setScope('this');
  }, [open]);

  const title = action === 'delete' ? 'Delete recurring event' : 'Edit recurring event';
  const verb = action === 'delete' ? 'Delete' : 'Save';

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Which events should this change apply to?</DialogDescription>
        </DialogHeader>
        <fieldset className="space-y-2">
          <legend className="sr-only">Scope</legend>
          {OPTIONS.map((o) => (
            <label key={o.value} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-[var(--bg-card-hover)]">
              <input type="radio" name="scope" value={o.value} checked={scope === o.value} onChange={() => setScope(o.value)} className="accent-[#7B2FBE]" />
              {o.label}
            </label>
          ))}
        </fieldset>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" onClick={() => onConfirm(scope)} className={action === 'delete' ? 'bg-red-600 hover:bg-red-700' : undefined}>
            {verb}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
