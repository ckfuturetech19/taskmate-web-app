import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/sonner';
import { createCalendar } from '@/data/calendarRepo';
import { importCalendarFile, type ImportSummary } from '@/data/calendarTransfer';
import { defaultTimeZone } from '@/lib/calendarEvents';
import { zoneChoices } from '@/lib/timeZones';
import { EVENT_COLORS } from './colors';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Try again.');

interface CreateCalendarDialogProps {
  open: boolean;
  uid: string;
  email: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}

/** New calendar: name, description, time zone and colour. The owner is the signed-in user. */
export function CreateCalendarDialog({ open, uid, email, onClose, onCreated }: CreateCalendarDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [timeZone, setTimeZone] = useState(() => defaultTimeZone());
  const [color, setColor] = useState(EVENT_COLORS[0].hex);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Give the calendar a name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = await createCalendar(uid, { name: name.trim(), description: description.trim(), timeZone, color, ownerEmail: email });
      toast('Calendar created');
      setName('');
      setDescription('');
      onCreated(id);
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-3xl">
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Create new calendar</DialogTitle>
            <DialogDescription>Shows as its own calendar in your list. You can share it with people later.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="new-cal-name">Name</Label>
            <Input id="new-cal-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-cal-desc">Description</Label>
            <Input id="new-cal-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-cal-zone">Time zone</Label>
            <select id="new-cal-zone" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-2 text-sm">
              {zoneChoices(timeZone).map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Colour</legend>
            <div className="flex flex-wrap gap-2">
              {EVENT_COLORS.map((col) => (
                <button
                  key={col.hex}
                  type="button"
                  aria-label={`Colour ${col.name}`}
                  aria-pressed={color === col.hex}
                  onClick={() => setColor(col.hex)}
                  className={`h-7 w-7 rounded-full border-2 ${color === col.hex ? 'border-[var(--text-primary)]' : 'border-transparent'}`}
                  style={{ background: col.hex }}
                />
              ))}
            </div>
          </fieldset>
          <p className="text-sm text-[var(--text-secondary)]">Owner: {email || 'you'}</p>
          {error && (
            <p role="alert" className="text-sm text-red-500">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating…' : 'Create calendar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface ImportTarget {
  key: string;
  ownerUid: string;
  calendarId: string;
  name: string;
}

interface ImportCalendarDialogProps {
  open: boolean;
  uid: string;
  targets: ImportTarget[];
  defaultKey: string;
  onClose: () => void;
}

/** Import an .ics, .vcs or Google .csv file into one of the calendars the user can change. */
export function ImportCalendarDialog({ open, uid, targets, defaultKey, onClose }: ImportCalendarDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [targetKey, setTargetKey] = useState(defaultKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportSummary | null>(null);
  const target = targets.find((t) => t.key === targetKey) ?? targets[0];

  const reset = () => {
    setFile(null);
    setError(null);
    setResult(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !target) {
      setError('Choose a file to import.');
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      setError('That file is larger than 5 MB. Split it and import the parts.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      const summary = await importCalendarFile({
        ownerUid: target.ownerUid,
        actorUid: uid,
        calendarId: target.calendarId,
        filename: file.name,
        text,
        fallbackZone: defaultTimeZone(),
      });
      setResult(summary);
      if (summary.failed === 0 && summary.warnings.length === 0) {
        toast(`Imported ${summary.created} ${summary.created === 1 ? 'event' : 'events'} into ${target.name}`);
        close();
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-md rounded-3xl">
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Import</DialogTitle>
            <DialogDescription>Brings events in from an .ics, .vcs or Google Calendar .csv file.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="import-file">File</Label>
            <input
              id="import-file"
              type="file"
              accept=".ics,.ifb,.icalendar,.vcs,.csv,text/calendar,text/csv"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setResult(null);
              }}
              className="block w-full text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="import-target">Import into</Label>
            <select id="import-target" value={target?.key ?? ''} onChange={(e) => setTargetKey(e.target.value)} className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-2 py-2 text-sm">
              {targets.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-500">
              {error}
            </p>
          )}
          {result && (
            <div role="status" className="space-y-1 text-sm">
              <p>
                Imported {result.created} {result.created === 1 ? 'event' : 'events'}
                {result.failed > 0 ? `, ${result.failed} could not be saved` : ''}.
              </p>
              {result.warnings.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-5 text-[var(--text-secondary)]">
                  {result.warnings.slice(0, 8).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              {result ? 'Close' : 'Cancel'}
            </Button>
            <Button type="submit" disabled={busy || !file}>
              {busy ? 'Importing…' : 'Import'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
