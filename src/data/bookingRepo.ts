/**
 * Appointment schedules (booking pages).
 *
 * Owner side (signed in):
 *   users/{uid}/booking_schedules/{id}   the schedule as the owner edits it
 *   booking_pages/{slug}                 public mirror: rules only, no names or emails
 *   booking_requests/{id}                one per booking, with the visitor's details (owner reads)
 *
 * Visitor side (no account):
 *   booking_slots/{slug}_{startMs}       one per booked start: the anti-double-booking lock
 *   A booking is one transaction that creates the request and claims the slot.
 *   The rules let a visitor create a confirmed slot only where none is confirmed, and cancel
 *   only a booking whose request is already cancelled.
 */
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { localDayKey, slotId } from '@/lib/bookingSlots';
import type { AvailabilityBlock, BookedSpan, BookingRequest, BookingRules, BookingSchedule, WeekdayIndex } from '@/types/booking';
import type { DataContext } from './guard';
import { toIso } from './model';

export class SlotTakenError extends Error {
  constructor() {
    super('That time was just booked. Pick another time.');
    this.name = 'SlotTakenError';
  }
}

/** The public view of a page: what a visitor needs to pick a time, and nothing about the owner. */
export interface PublicPage extends BookingRules {
  slug: string;
  title: string;
  ownerUid: string;
  active: boolean;
}

type Raw = Record<string, unknown>;

const schedulesCol = (c: DataContext) => collection(c.db, 'users', c.uid, 'booking_schedules');
const pagesCol = (db: Firestore) => collection(db, 'booking_pages');
const slotsCol = (db: Firestore) => collection(db, 'booking_slots');
const requestsCol = (db: Firestore) => collection(db, 'booking_requests');

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function availabilityFrom(v: unknown): AvailabilityBlock[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((b): b is Raw => !!b && typeof b === 'object')
    .map((b) => ({ day: num(b.day, 1) as WeekdayIndex, start: String(b.start ?? '09:00'), end: String(b.end ?? '17:00') }));
}

function rulesFrom(d: Raw): BookingRules {
  return {
    durationMinutes: num(d.durationMinutes, 60),
    bufferMinutes: num(d.bufferMinutes, 30),
    minNoticeHours: num(d.minNoticeHours, 4),
    windowDays: num(d.windowDays, 60),
    dailyMax: num(d.dailyMax, 4),
    availability: availabilityFrom(d.availability),
    closedDates: Array.isArray(d.closedDates) ? d.closedDates.filter((x): x is string => typeof x === 'string') : [],
  };
}

/** Fields shared by the owner's schedule and its public mirror. */
function sharedFields(s: BookingSchedule) {
  return {
    title: s.title.trim(),
    durationMinutes: s.durationMinutes,
    bufferMinutes: s.bufferMinutes,
    minNoticeHours: s.minNoticeHours,
    windowDays: s.windowDays,
    dailyMax: s.dailyMax,
    availability: s.availability.map((b) => ({ day: b.day, start: b.start, end: b.end })),
    closedDates: [...s.closedDates],
    active: s.active,
  };
}

/* ------------------------------------------------------------- owner side */

export function subscribeSchedules(c: DataContext, onData: (s: BookingSchedule[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    schedulesCol(c),
    (snap) =>
      onData(
        snap.docs
          .map((d) => {
            const data = d.data() as Raw;
            return {
              ...rulesFrom(data),
              id: d.id,
              title: typeof data.title === 'string' ? data.title : 'Untitled booking page',
              slug: typeof data.slug === 'string' ? data.slug : d.id,
              active: data.active !== false,
              createdAt: toIso(data.createdAt) ?? new Date(0).toISOString(),
              updatedAt: toIso(data.updatedAt),
            } satisfies BookingSchedule;
          })
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      ),
    onError,
  );
}

/** Writes the schedule and its public mirror together, so the public page never lags the owner's copy. */
export async function saveSchedule(c: DataContext, s: BookingSchedule, isNew: boolean): Promise<void> {
  const batch = writeBatch(c.db);
  batch.set(doc(schedulesCol(c), s.id), {
    ...sharedFields(s),
    slug: s.slug,
    updatedAt: serverTimestamp(),
    ...(isNew ? { createdAt: serverTimestamp() } : {}),
  }, { merge: true });
  batch.set(doc(pagesCol(c.db), s.slug), { ...sharedFields(s), ownerUid: c.uid, scheduleId: s.id });
  await batch.commit();
}

export async function deleteSchedule(c: DataContext, s: BookingSchedule): Promise<void> {
  const batch = writeBatch(c.db);
  batch.delete(doc(schedulesCol(c), s.id));
  batch.delete(doc(pagesCol(c.db), s.slug));
  await batch.commit();
}

/** Confirmed bookings across the owner's pages, soonest first. */
export function subscribeOwnerRequests(c: DataContext, onData: (r: BookingRequest[]) => void, onError: (e: Error) => void): Unsubscribe {
  const q = query(requestsCol(c.db), where('ownerUid', '==', c.uid));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => requestFromDoc(d.id, d.data() as Raw)).filter((r) => r.status === 'confirmed').sort((a, b) => a.startMs - b.startMs)),
    onError,
  );
}

/* ----------------------------------------------------------- public side */

/** The public page, or null when it does not exist or is switched off. Anyone may read it. */
export async function getBookingPage(db: Firestore, slug: string): Promise<PublicPage | null> {
  const snap = await getDoc(doc(pagesCol(db), slug));
  if (!snap.exists()) return null;
  const data = snap.data() as Raw;
  if (data.active === false) return null;
  return {
    ...rulesFrom(data),
    slug,
    title: typeof data.title === 'string' ? data.title : 'Booking page',
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : '',
    active: true,
  };
}

/** Every slot record for a page (confirmed and cancelled). Holds no names or emails. */
export function subscribeBookedSpans(db: Firestore, slug: string, onData: (spans: BookedSpan[]) => void, onError: (e: Error) => void): Unsubscribe {
  const q = query(slotsCol(db), where('slug', '==', slug));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const data = d.data() as Raw;
          const startMs = num(data.startMs, 0);
          return {
            startMs,
            endMs: num(data.endMs, startMs),
            status: data.status === 'cancelled' ? 'cancelled' : 'confirmed',
            dayKey: typeof data.dayKey === 'string' ? data.dayKey : localDayKey(new Date(startMs)),
          } satisfies BookedSpan;
        }),
      ),
    onError,
  );
}

/**
 * Books one start. The transaction reads the slot first: a confirmed slot means someone else
 * got there, and nothing is written. Otherwise the request and the slot are written together.
 */
export async function bookSlot(
  db: Firestore,
  page: PublicPage,
  startMs: number,
  endMs: number,
  visitor: { name: string; email: string },
): Promise<string> {
  const requestRef = doc(requestsCol(db));
  const slotRef = doc(slotsCol(db), slotId(page.slug, startMs));
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(slotRef);
    if (existing.exists() && existing.data().status === 'confirmed') throw new SlotTakenError();
    tx.set(requestRef, {
      slug: page.slug,
      ownerUid: page.ownerUid,
      scheduleTitle: page.title,
      startMs,
      endMs,
      visitorName: visitor.name.trim(),
      visitorEmail: visitor.email.trim().toLowerCase(),
      status: 'confirmed',
      createdAt: serverTimestamp(),
    });
    tx.set(slotRef, {
      slug: page.slug,
      ownerUid: page.ownerUid,
      startMs,
      endMs,
      dayKey: localDayKey(new Date(startMs)),
      status: 'confirmed',
      requestId: requestRef.id,
    });
  });
  return requestRef.id;
}

function requestFromDoc(id: string, data: Raw): BookingRequest {
  return {
    id,
    slug: typeof data.slug === 'string' ? data.slug : '',
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : '',
    scheduleTitle: typeof data.scheduleTitle === 'string' ? data.scheduleTitle : 'Booking',
    startMs: num(data.startMs, 0),
    endMs: num(data.endMs, 0),
    visitorName: typeof data.visitorName === 'string' ? data.visitorName : '',
    visitorEmail: typeof data.visitorEmail === 'string' ? data.visitorEmail : '',
    status: data.status === 'cancelled' ? 'cancelled' : 'confirmed',
  };
}

/** A single booking by its id. The id is random and unguessable, so it works as the cancel link. */
export async function getBookingRequest(db: Firestore, id: string): Promise<BookingRequest | null> {
  const snap = await getDoc(doc(requestsCol(db), id));
  return snap.exists() ? requestFromDoc(snap.id, snap.data() as Raw) : null;
}

/**
 * Cancels a booking in two steps: the request first, then the slot. The slot rule only lets the
 * slot become cancelled once its request already is, so the order matters.
 * Used by the owner (from the schedule panel) and by the visitor (from the cancel link).
 */
export async function cancelBooking(db: Firestore, r: Pick<BookingRequest, 'id' | 'slug' | 'startMs'>): Promise<void> {
  await updateDoc(doc(requestsCol(db), r.id), { status: 'cancelled', cancelledAt: serverTimestamp() });
  await updateDoc(doc(slotsCol(db), slotId(r.slug, r.startMs)), { status: 'cancelled', cancelledAt: serverTimestamp() });
}
