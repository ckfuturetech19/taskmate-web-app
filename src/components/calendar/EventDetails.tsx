import { useEffect, useRef } from 'react';
import { Copy, MapPin, Pencil, Repeat, Trash2, Users, Video, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { defaultTimeZone, guestResponse, type CalendarEvent, type GuestResponse, type Occurrence } from '@/lib/calendarEvents';
import { repeatSummary } from '@/lib/calendarRecurrence';
import { timeLabel } from '@/lib/calendarItems';
import { plainText } from '@/lib/htmlText';
import type { PopupAnchor } from './DayPopup';

const WIDTH = 340;

interface EventDetailsProps {
  ev: CalendarEvent;
  occ: Occurrence;
  calendarName: string;
  color: string;
  anchor: PopupAnchor | null;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  /** Someone else's calendar, shared with details or free/busy access: show the event, offer no changes. */
  readOnly?: boolean;
  /** The signed-in person, to find their own reply. */
  viewerEmail?: string;
  /** For an invitation: records the guest's reply. */
  onRespond?: (response: GuestResponse) => void;
  /** For an invitation: removes it from the guest's calendar. */
  onHideInvite?: () => void;
}

const RESPONSE: Record<string, string> = { yes: 'Going', no: 'Declined', maybe: 'Maybe', waiting: 'Awaiting reply' };
const REPLY_OPTIONS: Array<{ value: GuestResponse; label: string }> = [
  { value: 'yes', label: 'Yes' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'No' },
];

/** Human text for the occurrence's dates, e.g. "Mon, Dec 7 · 9:00 AM – 10:30 AM". */
function whenLabel(ev: CalendarEvent, occ: Occurrence): string {
  if (occ.allDay) {
    const first = occ.start;
    const last = new Date(occ.end.getTime() - 1);
    const day = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    return first.toDateString() === last.toDateString() ? `${day(first)} · All day` : `${day(first)} – ${day(last)}`;
  }
  const date = occ.start.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const zone = ev.timeZone !== defaultTimeZone() ? ` (${ev.timeZone.replace(/_/g, ' ')})` : '';
  return `${date} · ${timeLabel(occ.start)} – ${timeLabel(occ.end)}${zone}`;
}

/** Summary card for one of your own events. Edit, duplicate and delete live here and in the editor. */
export default function EventDetails({
  ev,
  occ,
  calendarName,
  color,
  anchor,
  onClose,
  onEdit,
  onDelete,
  onDuplicate,
  readOnly = false,
  viewerEmail = '',
  onRespond,
  onHideInvite,
}: EventDetailsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const isInvitation = ev.access === 'guest';
  /** Guests see the list only when the organiser allowed it; the owner always does. */
  const showGuests = !isInvitation || ev.guestPermissions.seeList;
  const myReply = viewerEmail ? guestResponse(ev, viewerEmail) : 'waiting';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  const left = anchor ? (anchor.right + 8 + WIDTH < window.innerWidth ? anchor.right + 8 : Math.max(16, anchor.left - WIDTH - 8)) : Math.max(16, window.innerWidth / 2 - WIDTH / 2);
  const top = anchor ? Math.min(Math.max(16, anchor.top), window.innerHeight - 420) : 96;
  const description = plainText(ev.description);
  const guests = ev.guests;
  const repeat = ev.recurrence ? repeatSummary(ev.startDate, ev.recurrence) : null;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Event details: ${ev.title || '(No title)'}`}
      style={{ top, left, width: WIDTH }}
      className="fixed z-50 max-h-[calc(100vh-32px)] overflow-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] shadow-[var(--shadow-modal)]"
    >
      <div className="h-2 rounded-t-2xl" style={{ background: color }} aria-hidden="true" />
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 break-words text-lg font-medium text-[var(--text-primary)]">{ev.title || '(No title)'}</h2>
          <div className="flex shrink-0 items-center gap-1">
            {!readOnly && (
              <>
                <button type="button" aria-label="Edit event" onClick={onEdit} className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]">
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" aria-label="Delete event" onClick={onDelete} className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]">
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
            <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)]">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="text-sm text-[var(--text-primary)]">{whenLabel(ev, occ)}</p>
        {repeat && (
          <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <Repeat className="h-4 w-4 shrink-0" aria-hidden="true" />
            {repeat}
          </p>
        )}
        {ev.videoLink && (
          <p className="flex items-center gap-2 text-sm">
            <Video className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
            <a href={ev.videoLink} target="_blank" rel="noopener noreferrer" className="truncate text-[var(--brand-purple)] underline-offset-2 hover:underline">
              Join video meeting
            </a>
          </p>
        )}
        {ev.location && (
          <p className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <MapPin className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
            <span className="break-words">{ev.location}</span>
          </p>
        )}
        <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: color }} aria-hidden="true" />
          {calendarName}
        </p>
        {description && <p className="whitespace-pre-line break-words border-t border-[var(--border-default)] pt-3 text-sm text-[var(--text-secondary)]">{description}</p>}

        {onRespond && (
          <div className="space-y-2 border-t border-[var(--border-default)] pt-3">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">Are you going?</p>
            <div role="group" aria-label="Your reply" className="flex flex-wrap gap-2">
              {REPLY_OPTIONS.map((o) => (
                <Button
                  key={o.value}
                  type="button"
                  size="sm"
                  variant={myReply === o.value ? 'default' : 'outline'}
                  aria-pressed={myReply === o.value}
                  className="rounded-full"
                  onClick={() => onRespond(o.value)}
                >
                  {o.label}
                </Button>
              ))}
            </div>
          </div>
        )}

        {showGuests && guests.length > 0 && (
          <div className="space-y-2 border-t border-[var(--border-default)] pt-3">
            <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-[var(--text-secondary)]">
              <Users className="h-3.5 w-3.5" aria-hidden="true" /> {guests.length} guest{guests.length === 1 ? '' : 's'}
            </p>
            <ul className="space-y-1 text-sm">
              {guests.map((g) => {
                const response = guestResponse(ev, g.email);
                return (
                  <li key={g.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{g.email}</span>
                    <span className="shrink-0 text-xs text-[var(--text-secondary)]">
                      {g.optional ? 'Optional · ' : ''}
                      {RESPONSE[response] ?? response}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {readOnly ? (
          <div className="space-y-2 border-t border-[var(--border-default)] pt-3">
            <p className="text-xs text-[var(--text-muted)]">
              {isInvitation
                ? `You are invited by ${ev.ownerEmail || 'the organiser'}. Only people with edit access can change the event.`
                : `You can see this event. Only people with edit access to ${calendarName} can change it.`}
            </p>
            {onHideInvite && (
              <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={onHideInvite}>
                Remove from my calendar
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 border-t border-[var(--border-default)] pt-3">
            {!isInvitation && (
              <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={onDuplicate}>
                <Copy className="mr-1.5 h-3.5 w-3.5" /> Duplicate
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={onEdit}>
              More options
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
