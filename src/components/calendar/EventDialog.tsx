import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { DEFAULT_EVENT_MINUTES, combineLocal, toDateInput, toTimeInput } from '@/lib/calendarUtils';
import type { Task } from '@/types/task';
import type { GoogleMirrorEvent } from '@/data/googleCalendar';

export type DialogState =
  | { mode: 'create'; start: Date }
  | { mode: 'task'; task: Task }
  | { mode: 'google'; event: GoogleMirrorEvent };

export interface EventValues {
  title: string;
  description: string;
  start: Date;
  durationMinutes: number;
}

const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240];

interface Props {
  state: DialogState | null;
  onClose: () => void;
  onSave: (values: EventValues, existing?: Task) => Promise<void>;
  onDelete?: (task: Task) => Promise<void>;
  onToggleComplete?: (task: Task) => Promise<void>;
}

/** Create or edit a TaskMate event, or show a read-only Google event. */
const EventDialog = ({ state, onClose, onSave, onDelete, onToggleComplete }: Props) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [duration, setDuration] = useState(DEFAULT_EVENT_MINUTES);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!state) return;
    setError(null);
    setBusy(false);
    if (state.mode === 'create') {
      setTitle('');
      setDescription('');
      setDate(toDateInput(state.start));
      setTime(toTimeInput(state.start));
      setDuration(DEFAULT_EVENT_MINUTES);
    } else if (state.mode === 'task') {
      const t = state.task;
      const start = t.dueDate ? new Date(t.dueDate) : new Date();
      setTitle(t.title ?? '');
      setDescription(t.description ?? '');
      setDate(toDateInput(start));
      setTime(toTimeInput(start));
      setDuration(t.durationMinutes ?? DEFAULT_EVENT_MINUTES);
    }
  }, [state]);

  if (!state) return null;

  const isGoogle = state.mode === 'google';
  const isEdit = state.mode === 'task';

  const submit = async () => {
    const start = combineLocal(date, time);
    if (!title.trim()) return setError('Add a title.');
    if (!start) return setError('Pick a valid date and time.');
    setBusy(true);
    setError(null);
    try {
      await onSave(
        { title: title.trim(), description: description.trim(), start, durationMinutes: duration },
        state.mode === 'task' ? state.task : undefined,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this event. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (state.mode !== 'task' || !onDelete) return;
    if (!window.confirm('Delete this event? It is removed from TaskMate and from Google Calendar on the next sync.')) return;
    setBusy(true);
    try {
      await onDelete(state.task);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete. Try again.');
      setBusy(false);
    }
  };

  const toggle = async () => {
    if (state.mode !== 'task' || !onToggleComplete) return;
    setBusy(true);
    try {
      await onToggleComplete(state.task);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update. Try again.');
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isGoogle ? 'Google Calendar event' : isEdit ? 'Edit event' : 'New event'}</DialogTitle>
          <DialogDescription>
            {isGoogle
              ? 'This event lives in Google Calendar. Edit it there.'
              : 'Events with a time appear on Google Calendar after the next sync.'}
          </DialogDescription>
        </DialogHeader>

        {isGoogle ? (
          <div className="space-y-3 text-sm">
            <p className="font-semibold text-[var(--text-primary)]">{state.event.title}</p>
            <p className="text-[var(--text-secondary)]">
              {state.event.allDay
                ? new Date(state.event.startMs).toLocaleDateString(undefined, { dateStyle: 'full' })
                : new Date(state.event.startMs).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}
            </p>
            {state.event.location && <p className="text-[var(--text-secondary)]">{state.event.location}</p>}
            {state.event.description && <p className="whitespace-pre-line text-[var(--text-secondary)]">{state.event.description}</p>}
            {state.event.htmlLink && (
              <a href={state.event.htmlLink} target="_blank" rel="noopener noreferrer" className="inline-block text-[var(--accent)] underline">
                Open in Google Calendar
              </a>
            )}
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="ev-title">Title</Label>
              <Input id="ev-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Dentist, pay rent, call mum" autoFocus maxLength={200} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ev-date">Date</Label>
                <Input id="ev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ev-time">Start</Label>
                <Input id="ev-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-duration">Duration</Label>
              <select
                id="ev-duration"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="h-10 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
              >
                {DURATIONS.map((m) => (
                  <option key={m} value={m}>
                    {m < 60 ? `${m} min` : `${m / 60} h`}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-desc">Notes</Label>
              <Textarea id="ev-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={2000} />
            </div>
            {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
            <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
              <div className="flex gap-2">
                {isEdit && onToggleComplete && (
                  <Button type="button" variant="outline" onClick={toggle} disabled={busy}>
                    {state.task.isCompleted ? 'Mark not done' : 'Mark done'}
                  </Button>
                )}
                {isEdit && onDelete && (
                  <Button type="button" variant="outline" onClick={remove} disabled={busy} className="text-red-500">
                    Delete
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
                <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
              </div>
            </DialogFooter>
          </form>
        )}
        {isGoogle && error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      </DialogContent>
    </Dialog>
  );
};

export default EventDialog;
