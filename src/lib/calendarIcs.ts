/**
 * iCalendar (RFC 5545 / vCalendar 1.0 .vcs) and Google-style CSV import and export for TaskMate calendars.
 * Pure functions: no Firestore, no DOM. The data layer decides where imported events are written.
 *
 * Export writes one master VEVENT per series (RRULE, EXDATE for cancelled occurrences) and one
 * RECURRENCE-ID override per moved or edited occurrence, so a re-import restores the same series.
 */
import { formatPlainDate, fromDayNumber, dayNumber, parsePlainDate, weekdayOf, type PlainDate, type Weekday } from './calendarEngine';
import {
  exceptionMap,
  expandEvent,
  instantOf,
  plainOf,
  utcMidnight,
  zonedParts,
  type CalendarEvent,
  type EventException,
  type EventInput,
  type Guest,
  type Reminder,
  type StoredRecurrence,
} from './calendarEvents';

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;
const DAY_INDEX: Record<string, Weekday> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

export function isValidZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');
const ymd = (d: PlainDate) => `${pad(d.year, 4)}${pad(d.month)}${pad(d.day)}`;
const hms = (minutes: number) => `${pad(Math.floor(minutes / 60))}${pad(minutes % 60)}00`;
const localStamp = (d: PlainDate, minutes: number) => `${ymd(d)}T${hms(minutes)}`;

function utcStamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/** Escapes a TEXT value (RFC 5545 section 3.3.11). */
export function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

function unescapeText(value: string): string {
  return value.replace(/\\(n|N|,|;|\\)/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

/** Folds a content line at 75 octets. Continuation lines start with one space. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** Rich-text description to plain text for export. */
export function htmlToText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<\/(p|li|h[1-6]|div|ul|ol)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function timeLine(name: string, date: PlainDate, minutes: number, zone: string, allDay: boolean): string {
  if (allDay) return `${name};VALUE=DATE:${ymd(date)}`;
  return `${name};TZID=${zone}:${localStamp(date, minutes)}`;
}

function ruleLine(rec: StoredRecurrence, allDay: boolean, zone: string): string {
  const parts = [`FREQ=${rec.freq}`];
  if (rec.interval > 1) parts.push(`INTERVAL=${rec.interval}`);
  if (rec.freq === 'WEEKLY' && rec.byDay && rec.byDay.length) parts.push(`BYDAY=${rec.byDay.map((d) => DAYS[d]).join(',')}`);
  if (rec.count) {
    parts.push(`COUNT=${rec.count}`);
  } else if (rec.until) {
    const until = parsePlainDate(rec.until);
    if (until) parts.push(`UNTIL=${allDay ? ymd(until) : utcStamp(instantOf(until, 23 * 60 + 59, zone))}`);
  }
  return `RRULE:${parts.join(';')}`;
}

function addMinutesTo(date: PlainDate, minutes: number, delta: number): { date: PlainDate; minutes: number } {
  const total = minutes + delta;
  const dayShift = Math.floor(total / 1440);
  const rest = ((total % 1440) + 1440) % 1440;
  return { date: fromDayNumber(dayNumber(date) + dayShift), minutes: rest };
}

/** Builds the lines of one master VEVENT (no folding yet). */
function masterLines(ev: CalendarEvent, now: string): string[] | null {
  const start = parsePlainDate(ev.startDate);
  const end = parsePlainDate(ev.endDate);
  if (!start || !end) return null;
  const zone = ev.timeZone || 'UTC';
  const endZone = ev.endTimeZone || zone;
  const lines = ['BEGIN:VEVENT', `UID:${ev.id}@taskmate`, `DTSTAMP:${now}`];
  lines.push(timeLine('DTSTART', start, ev.startMinutes, zone, ev.allDay));
  lines.push(timeLine('DTEND', end, ev.endMinutes, endZone, ev.allDay));
  lines.push(`SUMMARY:${escapeText(ev.title || '(No title)')}`);
  const description = htmlToText(ev.description);
  if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
  if (ev.location) lines.push(`LOCATION:${escapeText(ev.location)}`);
  if (ev.videoLink) lines.push(`URL:${ev.videoLink}`);
  lines.push(`TRANSP:${ev.busy === 'free' ? 'TRANSPARENT' : 'OPAQUE'}`);
  if (ev.visibility === 'private') lines.push('CLASS:PRIVATE');
  else if (ev.visibility === 'public') lines.push('CLASS:PUBLIC');
  for (const r of ev.reminders) {
    lines.push('BEGIN:VALARM', `ACTION:${r.method === 'email' ? 'EMAIL' : 'DISPLAY'}`, `TRIGGER:-PT${Math.max(0, Math.round(r.minutes))}M`, 'DESCRIPTION:Reminder', 'END:VALARM');
  }
  for (const g of ev.guests) {
    const cn = g.name ? `;CN=${escapeText(g.name)}` : '';
    const role = g.optional ? 'OPT-PARTICIPANT' : 'REQ-PARTICIPANT';
    lines.push(`ATTENDEE;ROLE=${role}${cn}:mailto:${g.email}`);
  }
  if (ev.recurrence) lines.push(ruleLine(ev.recurrence, ev.allDay, zone));
  for (const ex of Object.values(ev.exceptions)) {
    if (!ex.cancelled) continue;
    const date = parsePlainDate(ex.originalDate);
    if (date) lines.push(timeLine('EXDATE', date, ev.startMinutes, zone, ev.allDay));
  }
  lines.push('STATUS:CONFIRMED', 'SEQUENCE:0', 'END:VEVENT');
  return lines;
}

/** One override VEVENT for a moved or edited occurrence (cancelled occurrences use EXDATE instead). */
function overrideLines(ev: CalendarEvent, ex: EventException, now: string): string[] | null {
  const from = utcMidnight(parsePlainDate(ex.originalDate) ?? parsePlainDate(ev.startDate)!) - 86_400_000;
  const to = from + 4 * 86_400_000;
  const occurrence = expandEvent(ev, new Date(from), new Date(to), exceptionMap(Object.values(ev.exceptions))).find((o) => o.originalDate === ex.originalDate);
  const original = parsePlainDate(ex.originalDate);
  if (!occurrence || !original) return null;
  const zone = ev.timeZone || 'UTC';
  const lines = ['BEGIN:VEVENT', `UID:${ev.id}@taskmate`, `DTSTAMP:${now}`];
  lines.push(timeLine('RECURRENCE-ID', original, ev.startMinutes, zone, ev.allDay));
  if (ev.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${occurrence.startDate.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${occurrence.endDate.replace(/-/g, '')}`);
  } else {
    const s = zonedParts(occurrence.start.getTime(), zone);
    const e = zonedParts(occurrence.end.getTime(), zone);
    lines.push(`DTSTART;TZID=${zone}:${localStamp(plainOf(s), s.minutes)}`, `DTEND;TZID=${zone}:${localStamp(plainOf(e), e.minutes)}`);
  }
  lines.push(`SUMMARY:${escapeText(occurrence.title || '(No title)')}`);
  const location = ex.location ?? ev.location;
  if (location) lines.push(`LOCATION:${escapeText(location)}`);
  const description = htmlToText(ex.description ?? ev.description);
  if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
  lines.push('STATUS:CONFIRMED', 'SEQUENCE:1', 'END:VEVENT');
  return lines;
}

/** Writes a calendar as an iCalendar file. `events` are the owner's events for that calendar. */
export function calendarToIcs(name: string, events: CalendarEvent[], now: Date = new Date()): string {
  const stamp = utcStamp(now.getTime());
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TaskMate//Calendar 1.0//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escapeText(name)}`];
  for (const ev of events) {
    if (ev.isDeleted) continue;
    const master = masterLines(ev, stamp);
    if (!master) continue;
    out.push(...master);
    for (const ex of Object.values(ev.exceptions)) {
      if (ex.cancelled) continue;
      const override = overrideLines(ev, ex, stamp);
      if (override) out.push(...override);
    }
  }
  out.push('END:VCALENDAR');
  return out.map(foldLine).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------------------------

interface RawProp {
  name: string;
  params: Record<string, string>;
  value: string;
}

interface Component {
  name: string;
  props: RawProp[];
  children: Component[];
}

/** A value read from DTSTART-like properties. */
type DateValue = { kind: 'date'; date: PlainDate } | { kind: 'local'; date: PlainDate; minutes: number; zone: string } | { kind: 'utc'; ms: number };

export interface ImportedException {
  ms: number | null;
  date: string | null;
}

export interface ImportedEvent {
  uid: string;
  kind: 'master' | 'override';
  cancelled: boolean;
  /** Times and fields in the event's own zone. calendarId is left empty for the caller to fill. */
  input: EventInput;
  reminders: Reminder[];
  /** For overrides: the original occurrence it replaces (an instant, or a date when all-day). */
  recurrenceMs: number | null;
  recurrenceDate: string | null;
  /** For masters: cancelled occurrences listed in EXDATE. */
  exdates: ImportedException[];
}

export interface IcsParseResult {
  events: ImportedEvent[];
  warnings: string[];
}

function unfold(text: string): string[] {
  const out: string[] = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length) out[out.length - 1] += line.slice(1);
    else if (line.length) out.push(line);
  }
  return out;
}

function parseProp(line: string): RawProp | null {
  let inQuotes = false;
  let split = -1;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (c === ':' && !inQuotes) {
      split = i;
      break;
    }
  }
  if (split < 0) return null;
  const [rawName, ...paramParts] = line.slice(0, split).split(';');
  const params: Record<string, string> = {};
  for (const part of paramParts) {
    const eq = part.indexOf('=');
    if (eq > 0) params[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: rawName.toUpperCase(), params, value: line.slice(split + 1) };
}

function parseComponents(lines: string[]): Component[] {
  const root: Component = { name: 'ROOT', props: [], children: [] };
  const stack: Component[] = [root];
  for (const line of lines) {
    const prop = parseProp(line);
    if (!prop) continue;
    const top = stack[stack.length - 1];
    if (prop.name === 'BEGIN') {
      const child: Component = { name: prop.value.trim().toUpperCase(), props: [], children: [] };
      top.children.push(child);
      stack.push(child);
    } else if (prop.name === 'END') {
      if (stack.length > 1) stack.pop();
    } else {
      top.props.push(prop);
    }
  }
  return root.children;
}

function findAll(components: Component[], name: string): Component[] {
  const found: Component[] = [];
  for (const c of components) {
    if (c.name === name) found.push(c);
    found.push(...findAll(c.children, name));
  }
  return found;
}

function propsNamed(c: Component, name: string): RawProp[] {
  return c.props.filter((p) => p.name === name);
}

function firstProp(c: Component, name: string): RawProp | undefined {
  return c.props.find((p) => p.name === name);
}

function parseDateValue(prop: RawProp, fallbackZone: string): DateValue | null {
  const v = prop.value.trim();
  if (prop.params.VALUE === 'DATE' || /^\d{8}$/.test(v)) {
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
    if (!m) return null;
    return { kind: 'date', date: { year: +m[1], month: +m[2], day: +m[3] } };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(v);
  if (!m) return null;
  const date = { year: +m[1], month: +m[2], day: +m[3] };
  if (m[7] === 'Z') return { kind: 'utc', ms: Date.UTC(date.year, date.month - 1, date.day, +m[4], +m[5], +(m[6] ?? 0)) };
  const tzid = (prop.params.TZID || '').replace(/^\//, '');
  const zone = tzid && isValidZone(tzid) ? tzid : fallbackZone;
  return { kind: 'local', date, minutes: +m[4] * 60 + +m[5], zone };
}

function instantOfValue(dt: DateValue): number {
  if (dt.kind === 'utc') return dt.ms;
  if (dt.kind === 'local') return instantOf(dt.date, dt.minutes, dt.zone);
  return utcMidnight(dt.date);
}

/** Parses an ISO 8601 duration such as PT1H30M, P1D or -PT15M into minutes (sign kept). */
function durationMinutes(text: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(text.trim());
  if (!m) return null;
  const minutes = (+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 1440 + +(m[4] ?? 0) * 60 + +(m[5] ?? 0) + +(m[6] ?? 0) / 60;
  return m[1] === '-' ? -minutes : minutes;
}

function newId(): string {
  return Math.random().toString(36).slice(2, 12);
}

function parseRule(value: string, start: PlainDate, zone: string, warnings: string[], summary: string): StoredRecurrence | null {
  const parts: Record<string, string> = {};
  for (const piece of value.split(';')) {
    const eq = piece.indexOf('=');
    if (eq > 0) parts[piece.slice(0, eq).toUpperCase()] = piece.slice(eq + 1);
  }
  const freq = parts.FREQ?.toUpperCase();
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY' && freq !== 'YEARLY') {
    warnings.push(`"${summary}": repeat rule ${freq ?? 'missing FREQ'} is not supported, imported as one event.`);
    return null;
  }
  const unsupported = ['BYSETPOS', 'BYMONTH', 'BYWEEKNO', 'BYYEARDAY', 'BYHOUR', 'BYMINUTE', 'BYSECOND'].filter((k) => parts[k]);
  if (unsupported.length) warnings.push(`"${summary}": ${unsupported.join(', ')} is simplified on import.`);
  const rec: StoredRecurrence = { freq, interval: Math.max(1, parseInt(parts.INTERVAL ?? '1', 10) || 1) };
  if (freq === 'WEEKLY') {
    const days = (parts.BYDAY ?? '').split(',').map((d) => DAY_INDEX[d.replace(/^[+-]?\d+/, '').toUpperCase()]).filter((d): d is Weekday => d !== undefined);
    rec.byDay = days.length ? [...new Set(days)].sort((a, b) => a - b) : [weekdayOf(start)];
  }
  if (parts.COUNT) rec.count = Math.max(1, parseInt(parts.COUNT, 10) || 1);
  else if (parts.UNTIL) {
    const m = /^(\d{4})(\d{2})(\d{2})(T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(parts.UNTIL);
    if (m) {
      const date = { year: +m[1], month: +m[2], day: +m[3] };
      if (m[8] === 'Z') {
        const z = zonedParts(Date.UTC(date.year, date.month - 1, date.day, +(m[5] ?? 0), +(m[6] ?? 0), +(m[7] ?? 0)), zone);
        rec.until = formatPlainDate(plainOf(z));
      } else {
        rec.until = formatPlainDate(date);
      }
    }
  }
  return rec;
}

function parseAttendees(c: Component): Guest[] {
  const guests: Guest[] = [];
  for (const p of propsNamed(c, 'ATTENDEE')) {
    const email = p.value.replace(/^mailto:/i, '').trim();
    if (!email.includes('@')) continue;
    guests.push({
      id: newId(),
      name: unescapeText(p.params.CN ?? ''),
      email,
      optional: (p.params.ROLE ?? '').toUpperCase() === 'OPT-PARTICIPANT',
      response: 'waiting',
    });
  }
  return guests.slice(0, 50);
}

function parseReminders(c: Component): Reminder[] {
  const out: Reminder[] = [];
  for (const alarm of c.children.filter((x) => x.name === 'VALARM')) {
    const trigger = firstProp(alarm, 'TRIGGER');
    const minutes = trigger ? durationMinutes(trigger.value) : null;
    if (minutes === null || minutes > 0) continue;
    const method = (firstProp(alarm, 'ACTION')?.value ?? '').toUpperCase() === 'EMAIL' ? 'email' : 'notification';
    out.push({ method, minutes: Math.round(-minutes) });
  }
  return out.slice(0, 5);
}

function fromVevent(c: Component, fallbackZone: string, warnings: string[]): ImportedEvent | null {
  const title = unescapeText(firstProp(c, 'SUMMARY')?.value ?? '');
  const startProp = firstProp(c, 'DTSTART');
  const start = startProp ? parseDateValue(startProp, fallbackZone) : null;
  if (!start) {
    warnings.push(`${title || 'An event'}: no usable start time, skipped.`);
    return null;
  }
  const uid = firstProp(c, 'UID')?.value.trim() || `import-${newId()}`;
  const status = (firstProp(c, 'STATUS')?.value ?? '').trim().toUpperCase();
  const recurrenceProp = firstProp(c, 'RECURRENCE-ID');
  const recurrence = recurrenceProp ? parseDateValue(recurrenceProp, fallbackZone) : null;
  const allDay = start.kind === 'date';
  const zone = start.kind === 'local' ? start.zone : fallbackZone;

  let startDate: PlainDate;
  let startMinutes = 0;
  if (start.kind === 'date') {
    startDate = start.date;
  } else if (start.kind === 'local') {
    startDate = start.date;
    startMinutes = start.minutes;
  } else {
    const z = zonedParts(start.ms, zone);
    startDate = plainOf(z);
    startMinutes = z.minutes;
  }

  let endDate: PlainDate = startDate;
  let endMinutes = 0;
  let endZone = zone;
  const endProp = firstProp(c, 'DTEND');
  const endValue = endProp ? parseDateValue(endProp, fallbackZone) : null;
  const duration = firstProp(c, 'DURATION') ? durationMinutes(firstProp(c, 'DURATION')!.value) : null;

  if (allDay) {
    endDate = endValue && endValue.kind === 'date' ? endValue.date : fromDayNumber(dayNumber(startDate) + Math.max(1, Math.round((duration ?? 1440) / 1440)));
    if (dayNumber(endDate) <= dayNumber(startDate)) endDate = fromDayNumber(dayNumber(startDate) + 1);
  } else {
    if (endValue) {
      const endInstant = instantOfValue(endValue);
      const startInstant = instantOfValue(start);
      if (endValue.kind === 'local') {
        endZone = endValue.zone;
        endDate = endValue.date;
        endMinutes = endValue.minutes;
      } else if (endValue.kind === 'utc') {
        const z = zonedParts(endValue.ms, zone);
        endDate = plainOf(z);
        endMinutes = z.minutes;
      } else {
        endDate = endValue.date;
        endMinutes = 0;
      }
      if (endInstant <= startInstant) {
        const next = addMinutesTo(startDate, startMinutes, 60);
        endDate = next.date;
        endMinutes = next.minutes;
        endZone = zone;
      }
    } else {
      const minutes = duration && duration > 0 ? duration : 60;
      const next = addMinutesTo(startDate, startMinutes, minutes);
      endDate = next.date;
      endMinutes = next.minutes;
    }
  }

  let recurrenceRule: StoredRecurrence | null = null;
  const rrule = firstProp(c, 'RRULE');
  if (rrule && !recurrence) recurrenceRule = parseRule(rrule.value, startDate, zone, warnings, title || 'Untitled');

  const cancelled = status === 'CANCELLED';
  const exdates: ImportedException[] = [];
  for (const p of propsNamed(c, 'EXDATE')) {
    for (const piece of p.value.split(',')) {
      const dt = parseDateValue({ ...p, value: piece }, zone);
      if (!dt) continue;
      exdates.push(dt.kind === 'date' ? { ms: null, date: formatPlainDate(dt.date) } : { ms: instantOfValue(dt), date: null });
    }
  }

  const visibility = (firstProp(c, 'CLASS')?.value ?? '').toUpperCase();
  const input: EventInput = {
    calendarId: '',
    title,
    description: escapeHtml(unescapeText(firstProp(c, 'DESCRIPTION')?.value ?? '')),
    location: unescapeText(firstProp(c, 'LOCATION')?.value ?? ''),
    videoLink: (firstProp(c, 'URL')?.value ?? '').trim(),
    allDay,
    timeZone: zone,
    endTimeZone: endZone,
    startDate: formatPlainDate(startDate),
    endDate: formatPlainDate(endDate),
    startMinutes,
    endMinutes,
    recurrence: recurrenceRule,
    color: null,
    busy: (firstProp(c, 'TRANSP')?.value ?? '').toUpperCase() === 'TRANSPARENT' ? 'free' : 'busy',
    visibility: visibility === 'PRIVATE' ? 'private' : visibility === 'PUBLIC' ? 'public' : 'default',
    reminders: parseReminders(c),
    guests: parseAttendees(c),
    guestPermissions: { modify: false, invite: true, seeList: true },
  };

  return {
    uid,
    kind: recurrence ? 'override' : 'master',
    cancelled,
    input,
    reminders: input.reminders,
    recurrenceMs: recurrence ? instantOfValue(recurrence) : null,
    recurrenceDate: recurrence && recurrence.kind === 'date' ? formatPlainDate(recurrence.date) : null,
    exdates,
  };
}

/** Descriptions are stored as HTML by the editor, so plain text from a file is escaped into a paragraph. */
function escapeHtml(text: string): string {
  if (!text) return '';
  const paragraphs = text.split(/\n{2,}/).map((p) => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')}</p>`);
  return paragraphs.join('');
}

/** Reads an .ics or .vcs file. `fallbackZone` is used for floating times and the calendar's own zone. */
export function parseIcs(text: string, fallbackZone: string): IcsParseResult {
  const warnings: string[] = [];
  const components = parseComponents(unfold(text));
  const vevents = findAll(components, 'VEVENT');
  if (!vevents.length) warnings.push('No events were found in this file.');
  const events: ImportedEvent[] = [];
  for (const v of vevents) {
    const parsed = fromVevent(v, fallbackZone, warnings);
    if (!parsed) continue;
    if (parsed.kind === 'master' && parsed.cancelled) continue;
    events.push(parsed);
  }
  return { events, warnings };
}

/** Parses a CSV row set (quoted fields allowed). */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** Google Calendar's CSV export: Subject, Start Date, Start Time, End Date, End Time, All Day Event, Description, Location. */
export function parseGoogleCsv(text: string, fallbackZone: string): IcsParseResult {
  const warnings: string[] = [];
  const [header, ...body] = csvRows(text.replace(/^\uFEFF/, ''));
  if (!header) return { events: [], warnings: ['The file is empty.'] };
  const col = (names: string[]) => header.findIndex((h) => names.includes(h.trim().toLowerCase()));
  const subject = col(['subject', 'title']);
  const startDateCol = col(['start date']);
  const startTimeCol = col(['start time']);
  const endDateCol = col(['end date']);
  const endTimeCol = col(['end time']);
  const allDayCol = col(['all day event', 'all day']);
  const descCol = col(['description']);
  const locCol = col(['location']);
  if (subject < 0 || startDateCol < 0) {
    warnings.push('The CSV needs Subject and Start Date columns.');
    return { events: [], warnings };
  }
  const dateOf = (s: string): PlainDate | null => {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s.trim());
    if (!m) return null;
    const year = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    const d = { year, month: +m[1], day: +m[2] };
    return parsePlainDate(formatPlainDate(d)) ? d : null;
  };
  const timeOf = (s: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(s.trim());
    if (!m) return null;
    let h = +m[1] % 12;
    if ((m[3] ?? '').toUpperCase() === 'PM') h += 12;
    return h * 60 + +m[2];
  };
  const events: ImportedEvent[] = [];
  body.forEach((cells, index) => {
    const title = (cells[subject] ?? '').trim() || '(No title)';
    const start = dateOf(cells[startDateCol] ?? '');
    if (!start) {
      warnings.push(`Row ${index + 2}: no valid start date, skipped.`);
      return;
    }
    const allDay = allDayCol >= 0 && /^(true|yes)$/i.test((cells[allDayCol] ?? '').trim());
    const endDate = (endDateCol >= 0 && dateOf(cells[endDateCol] ?? '')) || start;
    const startMinutes = !allDay && startTimeCol >= 0 ? timeOf(cells[startTimeCol] ?? '') ?? 9 * 60 : 0;
    let endMinutes = !allDay && endTimeCol >= 0 ? timeOf(cells[endTimeCol] ?? '') ?? startMinutes + 60 : 0;
    let endExclusive: PlainDate = endDate;
    if (allDay) {
      endExclusive = fromDayNumber(dayNumber(endDate) + 1);
      if (dayNumber(endExclusive) <= dayNumber(start)) endExclusive = fromDayNumber(dayNumber(start) + 1);
    } else {
      let endD = endDate;
      if (endMinutes <= startMinutes && dayNumber(endD) <= dayNumber(start)) {
        const next = addMinutesTo(start, startMinutes, 60);
        endD = next.date;
        endMinutes = next.minutes;
      }
      endExclusive = endD;
    }
    const input: EventInput = {
      calendarId: '',
      title,
      description: escapeHtml((cells[descCol] ?? '').trim()),
      location: (cells[locCol] ?? '').trim(),
      videoLink: '',
      allDay,
      timeZone: fallbackZone,
      endTimeZone: fallbackZone,
      startDate: formatPlainDate(start),
      endDate: formatPlainDate(endExclusive),
      startMinutes,
      endMinutes,
      recurrence: null,
      color: null,
      busy: 'busy',
      visibility: 'default',
      reminders: [],
      guests: [],
      guestPermissions: { modify: false, invite: true, seeList: true },
    };
    events.push({ uid: `csv-${newId()}`, kind: 'master', cancelled: false, input, reminders: [], recurrenceMs: null, recurrenceDate: null, exdates: [] });
  });
  return { events, warnings };
}

/**
 * Turns the parsed overrides and EXDATEs of one series into the exceptions to store on its master.
 * `master` is the parsed master; the overrides and cancellations must share its UID.
 */
export function exceptionsForMaster(master: ImportedEvent, group: ImportedEvent[]): EventException[] {
  const zone = master.input.timeZone;
  const dateOfInstant = (ms: number) => formatPlainDate(plainOf(zonedParts(ms, zone)));
  const out = new Map<string, EventException>();
  const mark = (originalDate: string) => {
    if (!out.has(originalDate)) out.set(originalDate, { originalDate, cancelled: false });
    return out.get(originalDate)!;
  };
  for (const ex of master.exdates) {
    const original = ex.date ?? (ex.ms !== null ? dateOfInstant(ex.ms) : null);
    if (original) mark(original).cancelled = true;
  }
  for (const o of group) {
    if (o.kind !== 'override') continue;
    const original = o.recurrenceDate ?? (o.recurrenceMs !== null ? dateOfInstant(o.recurrenceMs) : null);
    if (!original) continue;
    const ex = mark(original);
    if (o.cancelled) {
      ex.cancelled = true;
      continue;
    }
    const inZone = o.input.timeZone === zone;
    const startInstant = instantOf(parsePlainDate(o.input.startDate)!, o.input.startMinutes, o.input.timeZone);
    const endInstant = instantOf(parsePlainDate(o.input.endDate)!, o.input.endMinutes, o.input.endTimeZone || o.input.timeZone);
    if (o.input.allDay) {
      ex.startDate = o.input.startDate;
      ex.endDate = o.input.endDate;
    } else if (inZone) {
      ex.startDate = o.input.startDate;
      ex.startMinutes = o.input.startMinutes;
      ex.endDate = o.input.endDate;
      ex.endMinutes = o.input.endMinutes;
    } else {
      const s = zonedParts(startInstant, zone);
      const e = zonedParts(endInstant, zone);
      ex.startDate = formatPlainDate(plainOf(s));
      ex.startMinutes = s.minutes;
      ex.endDate = formatPlainDate(plainOf(e));
      ex.endMinutes = e.minutes;
    }
    ex.title = o.input.title;
    ex.location = o.input.location;
    ex.description = o.input.description;
    ex.videoLink = o.input.videoLink;
  }
  return [...out.values()];
}
