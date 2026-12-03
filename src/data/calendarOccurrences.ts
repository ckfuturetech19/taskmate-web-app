/**
 * Scoped changes to events: save, move, resize, delete, duplicate. Each returns an Undo that puts
 * the data back the way it was (Undo toast, master prompt section 5).
 */
import type { CalendarEvent, EventException, EventInput, Occurrence } from '@/lib/calendarEvents';
import { eventToInput } from '@/lib/calendarEvents';
import { addPlainDays, dayCountBetween, followOnRecurrence, type Scope } from '@/lib/calendarSeries';
import { fetchGuests, createEvent, restoreEventSnapshot, saveEvent, setException, splitSeries, trashEvent, type GuestEdit } from './calendarRepo';

export type Undo = () => Promise<void>;
export type { Scope, GuestEdit };

/**
 * Saves the whole event (non-repeating, or a repeating event with "All events"). `guests` is the
 * editor's guest list change; drags and resizes pass nothing, so the guest rows stay as they are.
 */
export async function saveSeries(uid: string, ev: CalendarEvent, input: EventInput, guests: GuestEdit | null = null): Promise<Undo> {
  await saveEvent(uid, ev.id, input, ev.version, guests);
  return () => restoreEventSnapshot(uid, ev.id, ev);
}

/** Changes one occurrence (time, title, place, colour) with the chosen scope. */
export async function changeOccurrence(
  uid: string,
  ev: CalendarEvent,
  occ: Occurrence,
  next: EventInput,
  scope: Scope,
  guests: GuestEdit | null = null,
): Promise<Undo> {
  if (!ev.isRecurring) return saveSeries(uid, ev, next, guests);
  if (scope === 'all' || occ.originalDate === ev.startDate) {
    // Shift the series by however far this occurrence moved, keeping its span in days.
    const delta = dayCountBetween(occ.originalDate, next.startDate);
    const seriesStart = addPlainDays(ev.startDate, delta);
    const span = dayCountBetween(next.startDate, next.endDate);
    return saveSeries(uid, ev, { ...next, startDate: seriesStart, endDate: addPlainDays(seriesStart, span) }, guests);
  }
  if (scope === 'this') {
    const prev = ev.exceptions[occ.originalDate];
    const exception: Omit<EventException, 'originalDate'> = {
      cancelled: false,
      startDate: next.startDate,
      endDate: next.endDate,
      startMinutes: next.startMinutes,
      endMinutes: next.endMinutes,
      title: next.title,
      location: next.location,
      description: next.description,
      videoLink: next.videoLink,
      color: next.color,
    };
    await setException(uid, ev.id, occ.originalDate, exception);
    return async () => {
      await setException(uid, ev.id, occ.originalDate, prev ? withoutDate(prev) : null);
    };
  }
  // This and following: the old series stops before this day; the edited day starts a new series
  // with the guest list (the editor's, or the current rows when this was a drag).
  const newGuests = guests ? guests.next : (await fetchGuests(uid, ev.id)) ?? [];
  const { newId, before } = await splitSeries(uid, ev.id, occ.originalDate, (current) => ({
    ...next,
    guests: newGuests,
    recurrence: followOnRecurrence(current, occ.originalDate),
  }));
  return async () => {
    if (newId) await trashEvent(uid, newId);
    await restoreEventSnapshot(uid, ev.id, before);
  };
}

/** Deletes a whole event (moves it to Trash). */
export async function removeSeries(uid: string, ev: CalendarEvent): Promise<Undo> {
  await trashEvent(uid, ev.id);
  return () => restoreEventSnapshot(uid, ev.id, ev);
}

/** Deletes one occurrence with the chosen scope. */
export async function removeOccurrence(uid: string, ev: CalendarEvent, occ: Occurrence, scope: Scope): Promise<Undo> {
  if (!ev.isRecurring || scope === 'all' || occ.originalDate === ev.startDate) return removeSeries(uid, ev);
  if (scope === 'this') {
    const prev = ev.exceptions[occ.originalDate];
    await setException(uid, ev.id, occ.originalDate, { cancelled: true });
    return async () => {
      await setException(uid, ev.id, occ.originalDate, prev ? withoutDate(prev) : null);
    };
  }
  const { before } = await splitSeries(uid, ev.id, occ.originalDate, () => null);
  return () => restoreEventSnapshot(uid, ev.id, before);
}

/** A copy of an event as a new event. */
export async function duplicateEvent(uid: string, ev: CalendarEvent): Promise<Undo> {
  const guests = ev.guestsLoaded ? ev.guests : (await fetchGuests(uid, ev.id)) ?? [];
  const id = await createEvent(uid, { ...eventToInput(ev), guests, recurrence: null });
  return () => trashEvent(uid, id).then(() => undefined);
}

/** A brand-new event from the editor. */
/** `uid` is the calendar's owner (whose documents hold the event); `actorUid` is the signed-in person. */
export async function createFromDraft(uid: string, input: EventInput, actorUid?: string): Promise<{ id: string; undo: Undo }> {
  const id = await createEvent(uid, input, actorUid);
  return { id, undo: () => trashEvent(uid, id).then(() => undefined) };
}

/** An exception without its map key, ready to write back under the same date. */
function withoutDate(ex: EventException): Omit<EventException, 'originalDate'> {
  return {
    cancelled: ex.cancelled,
    startDate: ex.startDate,
    endDate: ex.endDate,
    startMinutes: ex.startMinutes,
    endMinutes: ex.endMinutes,
    title: ex.title,
    location: ex.location,
    description: ex.description,
    videoLink: ex.videoLink,
    color: ex.color,
  };
}
