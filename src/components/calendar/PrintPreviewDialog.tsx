import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { subscribeEvents, type SharedRead } from '@/data/calendarRepo';
import { expandEvent, exceptionMap, type CalendarEvent } from '@/lib/calendarEvents';
import { DEFAULT_EVENT_COLOR, timeLabel } from '@/lib/calendarItems';
import { addDays, startOfDay, startOfMonth, startOfWeek, visibleRange, type CalendarView } from '@/lib/calendarUtils';
import { useCalendarDisplay } from '@/lib/calendarPrefs';
import { buildPrintHtml, PRINT_FONT_SIZES, type PrintRow } from '@/lib/calendarPrint';

type RangeId = 'view' | 'week' | 'fortnight' | 'month';

interface PrintPreviewProps {
  open: boolean;
  onClose: () => void;
  uid: string;
  sharedList: SharedRead[];
  isOn: (ownerUid: string, calendarId: string) => boolean;
  view: CalendarView;
  anchor: Date;
  customDays: number;
  showWeekends: boolean;
  showDeclined: boolean;
}

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/** The date span a print range covers, and a label for the preview. */
function rangeOf(id: RangeId, view: CalendarView, anchor: Date, customDays: number, weekStart: number): { start: Date; end: Date; label: string } {
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  let start: Date;
  let end: Date;
  if (id === 'view') {
    const r = visibleRange(view, anchor, customDays, undefined, weekStart);
    start = r.start;
    end = r.end;
  } else if (id === 'week') {
    start = startOfWeek(anchor, weekStart);
    end = addDays(start, 7);
  } else if (id === 'fortnight') {
    start = startOfDay(anchor);
    end = addDays(start, 14);
  } else {
    start = startOfMonth(anchor);
    end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  }
  const last = addDays(end, -1);
  return { start, end, label: `${fmt(start)} – ${fmt(last)}` };
}

const RANGE_OPTIONS: Array<{ value: RangeId; label: string }> = [
  { value: 'view', label: 'Current view' },
  { value: 'week', label: 'Week' },
  { value: 'fortnight', label: 'Next 14 days' },
  { value: 'month', label: 'Month' },
];

/** Print preview: pick the range and layout, see it live, then print. The preview is the document that prints. */
export default function PrintPreviewDialog(props: PrintPreviewProps) {
  const { open, onClose, uid, sharedList, isOn, view, anchor, customDays } = props;
  const { weekStart, hour12 } = useCalendarDisplay();
  const [range, setRange] = useState<RangeId>('view');
  const [fontPt, setFontPt] = useState(PRINT_FONT_SIZES[1].pt);
  const [landscape, setLandscape] = useState(false);
  const [colour, setColour] = useState(true);
  const [weekends, setWeekends] = useState(props.showWeekends);
  const [declined, setDeclined] = useState(props.showDeclined);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (open) {
      setWeekends(props.showWeekends);
      setDeclined(props.showDeclined);
    }
    // Only when the dialog opens: the toggles here are then free to change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { start, end, label } = useMemo(() => rangeOf(range, view, anchor, customDays, weekStart), [range, view, anchor, customDays, weekStart]);
  const fromMs = start.getTime();
  const toMs = end.getTime();

  useEffect(() => {
    if (!open) return;
    setEvents(null);
    return subscribeEvents(uid, new Date(fromMs), new Date(toMs), sharedList, setEvents, (e) => setError(e.message));
  }, [open, uid, fromMs, toMs, sharedList]);

  const rows = useMemo<PrintRow[]>(() => {
    if (!events) return [];
    const found: Array<{ ms: number; row: PrintRow }> = [];
    for (const ev of events) {
      if (!isOn(ev.ownerUid ?? uid, ev.calendarId)) continue;
      if (!declined && ev.myResponse === 'no') continue;
      const occurrences = expandEvent(ev, start, end, exceptionMap(Object.values(ev.exceptions)));
      for (const occ of occurrences) {
        if (!weekends && isWeekend(occ.start)) continue;
        found.push({
          ms: occ.start.getTime(),
          row: {
            day: occ.startDate,
            time: occ.allDay ? 'All day' : `${timeLabel(occ.start, hour12)} – ${timeLabel(occ.end, hour12)}`,
            title: occ.title || 'Untitled event',
            location: occ.event.location ?? '',
            color: occ.event.color ?? DEFAULT_EVENT_COLOR,
          },
        });
      }
    }
    return found.sort((a, b) => a.ms - b.ms).map((f) => f.row);
  }, [events, isOn, uid, declined, weekends, start, end, hour12]);

  const html = useMemo(
    () =>
      buildPrintHtml({
        heading: 'TaskMate calendar',
        rangeLabel: label,
        rows,
        landscape,
        fontPt,
        colour,
      }),
    [label, rows, landscape, fontPt, colour],
  );

  const print = () => {
    const w = frame.current?.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl rounded-3xl">
        <DialogHeader>
          <DialogTitle>Print</DialogTitle>
          <DialogDescription>Check the layout in the preview, then print.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
          <div className="space-y-3 text-sm">
            <label className="block space-y-1">
              <span className="text-[var(--text-secondary)]">Date range</span>
              <select className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-2" value={range} onChange={(e) => setRange(e.target.value as RangeId)}>
                {RANGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-[var(--text-muted)]">Layout: agenda, one section per day.</p>
            <label className="block space-y-1">
              <span className="text-[var(--text-secondary)]">Font size</span>
              <select className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-2" value={fontPt} onChange={(e) => setFontPt(Number(e.target.value))}>
                {PRINT_FONT_SIZES.map((s) => (
                  <option key={s.pt} value={s.pt}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[var(--text-secondary)]">Orientation</span>
              <select className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-2" value={landscape ? 'landscape' : 'portrait'} onChange={(e) => setLandscape(e.target.value === 'landscape')}>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[var(--text-secondary)]">Colour</span>
              <select className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-2" value={colour ? 'colour' : 'bw'} onChange={(e) => setColour(e.target.value === 'colour')}>
                <option value="colour">Colour</option>
                <option value="bw">Black and white</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={weekends} onChange={(e) => setWeekends(e.target.checked)} className="accent-[var(--brand-purple)]" /> Show weekends
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={declined} onChange={(e) => setDeclined(e.target.checked)} className="accent-[var(--brand-purple)]" /> Show declined events
            </label>
            {error && (
              <p role="alert" className="text-xs text-red-500">
                {error}
              </p>
            )}
          </div>

          <div className="min-w-0">
            <p className="mb-1 text-xs text-[var(--text-muted)]" aria-live="polite">
              {events === null ? 'Loading events…' : `${rows.length} ${rows.length === 1 ? 'item' : 'items'}`}
            </p>
            <iframe ref={frame} title="Print preview" srcDoc={html} className="h-[55vh] w-full rounded-xl border border-[var(--border-default)] bg-white" />
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={print} disabled={events === null}>
            Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
