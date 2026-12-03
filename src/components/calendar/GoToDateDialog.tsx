import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { combineLocal, toDateInput } from '@/lib/calendarUtils';

interface GoToDateDialogProps {
  open: boolean;
  initial: Date;
  onClose: () => void;
  onGo: (d: Date) => void;
}

/** "Go to date": pick any date and the main view moves there. */
export default function GoToDateDialog({ open, initial, onClose, onGo }: GoToDateDialogProps) {
  const [value, setValue] = useState(toDateInput(initial));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValue(toDateInput(initial));
      setError(null);
    }
  }, [open, initial]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const d = combineLocal(value, '00:00');
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setError('Enter a full date.');
      return;
    }
    onGo(d);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader>
          <DialogTitle>Go to date</DialogTitle>
          <DialogDescription>Choose a date to open in the calendar.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-2">
          <Label htmlFor="go-to-date">Date</Label>
          <Input id="go-to-date" type="date" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
          {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Go</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
