/**
 * Calendar import and export. Files (iCalendar, vCalendar, Google CSV) go in and out of the owner's
 * documents through the same repo calls the editor uses, so Trash, versions and the free/busy
 * projection stay correct.
 */
import { calendarToIcs, exceptionsForMaster, parseGoogleCsv, parseIcs, type ImportedEvent } from '@/lib/calendarIcs';
import type { EventInput, Reminder } from '@/lib/calendarEvents';
import { makeZip } from '@/lib/zip';
import { createEvent, fetchCalendarEvents, setException } from './calendarRepo';
import { guestEmailProblem } from '@/lib/calendarEvents';

export interface ImportSummary {
  created: number;
  failed: number;
  warnings: string[];
}

interface ImportArgs {
  /** Owner of the target calendar: whose documents receive the events. */
  ownerUid: string;
  /** The signed-in person doing the import. */
  actorUid: string;
  /** Raw id of the target calendar. */
  calendarId: string;
  filename: string;
  text: string;
  fallbackZone: string;
}

/** Imports one file into a calendar. Repeating series keep their overrides and cancelled dates. */
export async function importCalendarFile(args: ImportArgs): Promise<ImportSummary> {
  const parsed = /\.csv$/i.test(args.filename)
    ? parseGoogleCsv(args.text, args.fallbackZone)
    : parseIcs(args.text, args.fallbackZone);
  const summary: ImportSummary = { created: 0, failed: 0, warnings: [...parsed.warnings] };

  const save = async (input: EventInput, reminders: Reminder[]): Promise<string | null> => {
    try {
      // An attendee address that is not valid is left out (the event still imports), and the summary says so.
      const guests = input.guests.filter((g) => guestEmailProblem(g.email) === null);
      if (guests.length !== input.guests.length) summary.warnings.push(`${input.title || 'An event'}: some guest addresses were not valid and were left out.`);
      const id = await createEvent(args.ownerUid, { ...input, guests, calendarId: args.calendarId, reminders }, args.actorUid);
      summary.created += 1;
      return id;
    } catch (err) {
      summary.failed += 1;
      summary.warnings.push(err instanceof Error ? err.message : 'An event could not be saved.');
      return null;
    }
  };

  const byUid = new Map<string, ImportedEvent[]>();
  for (const ev of parsed.events) {
    const list = byUid.get(ev.uid) ?? [];
    list.push(ev);
    byUid.set(ev.uid, list);
  }

  for (const group of byUid.values()) {
    const master = group.find((e) => e.kind === 'master');
    if (!master) {
      // Overrides whose series is not in the file: keep them as single events.
      for (const o of group) if (!o.cancelled) await save(o.input, o.reminders);
      continue;
    }
    if (master.cancelled) continue;
    const id = await save(master.input, master.reminders);
    if (!id) continue;
    for (const ex of exceptionsForMaster(master, group)) {
      if (!ex.cancelled && !ex.startDate) continue;
      const { originalDate, ...rest } = ex;
      try {
        await setException(args.ownerUid, id, originalDate, rest);
      } catch (err) {
        summary.failed += 1;
        summary.warnings.push(err instanceof Error ? err.message : 'An exception could not be saved.');
      }
    }
  }
  return summary;
}

/** A file name safe on Windows, macOS and Linux. */
export function safeFileName(name: string): string {
  const printable = Array.from(name, (ch) => (ch.charCodeAt(0) < 32 ? ' ' : ch)).join('');
  return printable.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'calendar';
}

/** One calendar as iCalendar text. Needs read access to its events (details or better). */
export async function exportCalendarIcs(ownerUid: string, calendarId: string, name: string): Promise<string> {
  const events = await fetchCalendarEvents(ownerUid, calendarId);
  return calendarToIcs(name, events);
}

export function downloadFile(name: string, data: string | Uint8Array, type: string): void {
  const part: BlobPart = typeof data === 'string' ? data : (data.slice().buffer as ArrayBuffer);
  const url = URL.createObjectURL(new Blob([part], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadCalendar(ownerUid: string, calendarId: string, name: string): Promise<void> {
  const ics = await exportCalendarIcs(ownerUid, calendarId, name);
  downloadFile(`${safeFileName(name)}.ics`, ics, 'text/calendar;charset=utf-8');
}

/** Every calendar the user can read, as one zip with an .ics file each. */
export async function downloadAllCalendars(list: Array<{ ownerUid: string; calendarId: string; name: string }>): Promise<void> {
  const used = new Set<string>();
  const files: Array<{ name: string; text: string }> = [];
  for (const c of list) {
    const base = safeFileName(c.name);
    let name = `${base}.ics`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n}).ics`;
    used.add(name.toLowerCase());
    files.push({ name, text: await exportCalendarIcs(c.ownerUid, c.calendarId, c.name) });
  }
  downloadFile('TaskMate calendars.zip', makeZip(files), 'application/zip');
}
