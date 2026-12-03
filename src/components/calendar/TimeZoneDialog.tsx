import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { defaultTimeZone } from '@/lib/calendarEvents';

interface TimeZoneDialogProps {
  open: boolean;
  timeZone: string;
  endTimeZone: string;
  onClose: () => void;
  onApply: (zones: { timeZone: string; endTimeZone: string }) => void;
}

const FALLBACK_ZONES = ['UTC', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];

function allZones(current: string[]): string[] {
  let list: string[] = FALLBACK_ZONES;
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone');
    if (supported && supported.length) list = supported;
  } catch {
    /* older browsers keep the fallback list */
  }
  return Array.from(new Set([...current, ...list]));
}

/** Time zone dialog from the master prompt: separate start and end zones, swap, and use the current zone. */
export default function TimeZoneDialog({ open, timeZone, endTimeZone, onClose, onApply }: TimeZoneDialogProps) {
  const [separate, setSeparate] = useState(endTimeZone !== timeZone);
  const [start, setStart] = useState(timeZone);
  const [end, setEnd] = useState(endTimeZone);

  useEffect(() => {
    if (!open) return;
    setSeparate(endTimeZone !== timeZone);
    setStart(timeZone);
    setEnd(endTimeZone);
  }, [open, timeZone, endTimeZone]);

  const zones = useMemo(() => allZones([timeZone, endTimeZone, defaultTimeZone()]), [timeZone, endTimeZone]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-3xl">
        <DialogHeader>
          <DialogTitle>Time zone</DialogTitle>
          <DialogDescription>Times are stored in UTC with this zone and shown in yours.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} className="h-4 w-4 accent-[#7B2FBE]" />
            Use a different time zone for the end
          </label>
          <div className="space-y-1">
            <label htmlFor="tz-start" className="text-sm font-medium">
              {separate ? 'Start time zone' : 'Time zone'}
            </label>
            <select id="tz-start" value={start} onChange={(e) => setStart(e.target.value)} className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-sm">
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1">
              <label htmlFor="tz-end" className="text-sm font-medium">
                End time zone
              </label>
              <select
                id="tz-end"
                value={separate ? end : start}
                disabled={!separate}
                onChange={(e) => setEnd(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-card)] px-3 py-2 text-sm disabled:opacity-50"
              >
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Swap start and end time zones"
              disabled={!separate}
              onClick={() => {
                setStart(end);
                setEnd(start);
              }}
            >
              <ArrowUpDown className="h-4 w-4" />
            </Button>
          </div>
          <Button type="button" variant="ghost" className="px-0 text-[var(--brand-purple)]" onClick={() => {
            const here = defaultTimeZone();
            setStart(here);
            setEnd(here);
          }}>
            Use current time zone
          </Button>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => {
              onApply({ timeZone: start, endTimeZone: separate ? end : start });
              onClose();
            }}
          >
            OK
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
