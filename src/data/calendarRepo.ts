/**
 * TaskMate Calendar storage: the owner's calendars and events in Firestore.
 *   users/{uid}/calendars/{calendarId}              the calendar, its sharing list and public setting
 *   users/{uid}/calendar_events/{eventId}           events (exceptions live in its `exceptions` map)
 *   users/{uid}/calendar_busy/{eventId}             free/busy projection (times only), read by sharees
 *   users/{uid}/calendar_secrets/{calendarId}       owner-only iCal feed token
 *   users/{uid}/calendar_access/{ownerUid}_{id}     a pointer that puts a shared calendar in a sharee's list
 *   user_emails/{email}                             email -> uid, for sharing by address
 *
 * Writes that change an existing event run in a transaction and check the version (rule 5):
 * a stale write is refused with StaleWriteError so the UI can ask the user to reload.
 * Deletes are soft (rule 6); Trash purges items after 30 days.
 */
import {
  FieldPath,
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type Query,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  busyDocFromEvent,
  eventFromBusyDoc,
  eventFromDoc,
  eventToDoc,
  eventToInput,
  guestEmailKeys,
  validateEvent,
  type CalendarEvent,
  type EventException,
  type EventInput,
  type GuestResponse,
} from '@/lib/calendarEvents';
import { truncateSeries } from '@/lib/calendarSeries';

export const PRIMARY_CALENDAR_ID = 'primary';
export const TRASH_DAYS = 30;
/** Non-repeating events are found by start time; this lets an event that started earlier still overlap the window. */
const LOOKBACK_MS = 400 * 86_400_000;

export class StaleWriteError extends Error {
  constructor() {
    super('This event changed somewhere else. Reload the calendar to see the latest version.');
    this.name = 'StaleWriteError';
  }
}

/** What a person may do on a shared calendar, lowest to highest. */
export type ShareRole = 'free_busy' | 'details' | 'edit' | 'manage';

export const SHARE_ROLES: Array<{ value: ShareRole; label: string; hint: string }> = [
  { value: 'free_busy', label: 'See only free/busy', hint: 'Shows when you are busy, with no titles or details.' },
  { value: 'details', label: 'See all event details', hint: 'Can read every event, but cannot change them.' },
  { value: 'edit', label: 'Make changes to events', hint: 'Can create, move and edit events.' },
  { value: 'manage', label: 'Make changes and manage sharing', hint: 'Can also add and remove people.' },
];

export interface ShareEntry {
  email: string;
  role: ShareRole;
}

export interface PublicAccess {
  enabled: boolean;
  detail: 'free_busy' | 'details';
}

export interface CalendarRecord {
  id: string;
  name: string;
  description: string;
  timeZone: string;
  color: string;
  isDefault: boolean;
  durationMinutes: number;
  taskDurationMinutes: number;
  bufferMinutes: number;
  isDeleted: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  /** Owner of the calendar's documents. */
  ownerUid: string;
  ownerEmail: string;
  /** The signed-in user's role: 'owner' for their own calendars. */
  role: 'owner' | ShareRole;
  sharing: Record<string, ShareEntry>;
  publicAccess: PublicAccess;
  /** Whether the sharee has hidden this calendar from their list. */
  hidden: boolean;
}

export type CalendarSettingsPatch = Partial<
  Pick<CalendarRecord, 'name' | 'description' | 'timeZone' | 'color' | 'durationMinutes' | 'taskDurationMinutes' | 'bufferMinutes' | 'publicAccess'>
>;

const nowIso = () => new Date().toISOString();
const calendarsCol = (uid: string) => collection(db, 'users', uid, 'calendars');
const eventsCol = (uid: string) => collection(db, 'users', uid, 'calendar_events');
const busyCol = (uid: string) => collection(db, 'users', uid, 'calendar_busy');
const accessCol = (uid: string) => collection(db, 'users', uid, 'calendar_access');
const invitesCol = (uid: string) => collection(db, 'users', uid, 'calendar_invites');
const inviteDocId = (ownerUid: string, eventId: string) => `${ownerUid}_${eventId}`;

/** Firestore rejects `undefined`; JSON round-trip drops those keys and keeps everything else. */
const clean = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

const ROLE_VALUES: ShareRole[] = ['free_busy', 'details', 'edit', 'manage'];

function parseSharing(raw: unknown): Record<string, ShareEntry> {
  const out: Record<string, ShareEntry> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [uid, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    const role = ROLE_VALUES.includes(v.role as ShareRole) ? (v.role as ShareRole) : 'free_busy';
    out[uid] = { email: str(v.email), role };
  }
  return out;
}

export function calendarFromDoc(id: string, d: DocumentData, ownerUid: string, viewerUid: string): CalendarRecord {
  const sharing = parseSharing(d.sharing);
  const isOwner = ownerUid === viewerUid;
  const viewerRole = isOwner ? 'owner' : sharing[viewerUid]?.role ?? 'free_busy';
  const pa = (d.publicAccess ?? {}) as Partial<PublicAccess>;
  return {
    id,
    name: typeof d.name === 'string' && d.name ? d.name : 'My calendar',
    description: typeof d.description === 'string' ? d.description : '',
    timeZone: typeof d.timeZone === 'string' ? d.timeZone : 'UTC',
    color: typeof d.color === 'string' ? d.color : '#7B2FBE',
    isDefault: d.isDefault === true,
    durationMinutes: typeof d.durationMinutes === 'number' ? d.durationMinutes : 60,
    taskDurationMinutes: typeof d.taskDurationMinutes === 'number' ? d.taskDurationMinutes : 30,
    bufferMinutes: typeof d.bufferMinutes === 'number' ? d.bufferMinutes : 0,
    isDeleted: d.isDeleted === true,
    version: typeof d.version === 'number' ? d.version : 1,
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
    ownerUid,
    ownerEmail: str(d.ownerEmail),
    role: viewerRole,
    sharing,
    publicAccess: { enabled: pa.enabled === true, detail: pa.detail === 'details' ? 'details' : 'free_busy' },
    hidden: false,
  };
}

const ROLE_ORDER: ShareRole[] = ['free_busy', 'details', 'edit', 'manage'];

/** Is `role` at least `min`? The owner is at the top of every ladder. */
export function roleAtLeast(role: CalendarRecord['role'] | undefined, min: ShareRole): boolean {
  if (!role) return false;
  if (role === 'owner') return true;
  return ROLE_ORDER.indexOf(role) >= ROLE_ORDER.indexOf(min);
}

/** Whether the viewer may change events on this calendar. */
export function canEditCalendar(c: Pick<CalendarRecord, 'role'>): boolean {
  return c.role === 'owner' || c.role === 'edit' || c.role === 'manage';
}

/** Whether the viewer may change the calendar's settings and sharing list. */
export function canManageCalendar(c: Pick<CalendarRecord, 'role'>): boolean {
  return c.role === 'owner' || c.role === 'manage';
}

const pointerKey = (ownerUid: string, calendarId: string) => `${ownerUid}_${calendarId}`;

/**
 * Live list of the calendars the user can see: their own, plus calendars shared with them.
 * Creates the primary calendar on first use.
 */
export function subscribeCalendars(
  uid: string,
  opts: { timeZone: string; email: string },
  onData: (c: CalendarRecord[]) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  const primary = doc(calendarsCol(uid), PRIMARY_CALENDAR_ID);
  void getDoc(primary).then((snap) => {
    if (!snap.exists()) {
      void setDoc(primary, {
        name: 'My calendar',
        description: '',
        timeZone: opts.timeZone,
        color: '#7B2FBE',
        isDefault: true,
        durationMinutes: 60,
        taskDurationMinutes: 30,
        bufferMinutes: 0,
        isDeleted: false,
        version: 1,
        ownerEmail: opts.email,
        sharing: {},
        publicAccess: { enabled: false, detail: 'free_busy' },
        createdAt: nowIso(),
        updatedAt: nowIso(),
      }).catch(() => undefined);
    }
  }, () => undefined);

  let owned: CalendarRecord[] = [];
  const shared = new Map<string, CalendarRecord>();
  const hidden = new Map<string, boolean>();
  const sharedUnsubs = new Map<string, Unsubscribe>();
  const emit = () => {
    const list = [...shared.values()].map((c) => ({ ...c, hidden: hidden.get(pointerKey(c.ownerUid, c.id)) ?? false }));
    onData([...owned, ...list]);
  };

  const unsubOwned = onSnapshot(
    query(calendarsCol(uid), where('isDeleted', '==', false)),
    (snap) => {
      owned = snap.docs.map((d) => calendarFromDoc(d.id, d.data(), uid, uid));
      emit();
    },
    onError,
  );

  const unsubAccess = onSnapshot(
    accessCol(uid),
    (snap) => {
      const seen = new Set<string>();
      for (const d of snap.docs) {
        const data = d.data();
        const ownerUid = str(data.ownerUid);
        const calendarId = str(data.calendarId);
        if (!ownerUid || !calendarId || ownerUid === uid) continue;
        const key = pointerKey(ownerUid, calendarId);
        seen.add(key);
        hidden.set(key, data.hidden === true);
        if (sharedUnsubs.has(key)) continue;
        sharedUnsubs.set(
          key,
          onSnapshot(
            doc(calendarsCol(ownerUid), calendarId),
            (cal) => {
              if (cal.exists() && cal.data().isDeleted !== true) shared.set(key, calendarFromDoc(cal.id, cal.data(), ownerUid, uid));
              else shared.delete(key);
              emit();
            },
            () => {
              shared.delete(key);
              emit();
            },
          ),
        );
      }
      for (const [key, unsub] of [...sharedUnsubs.entries()]) {
        if (seen.has(key)) continue;
        unsub();
        sharedUnsubs.delete(key);
        shared.delete(key);
        hidden.delete(key);
      }
      emit();
    },
    onError,
  );

  return () => {
    unsubOwned();
    unsubAccess();
    for (const unsub of sharedUnsubs.values()) unsub();
  };
}

/** A calendar the user can see but does not own, with the role it grants. */
export interface SharedRead {
  ownerUid: string;
  calendarId: string;
  role: ShareRole;
}

/**
 * Live events that might touch [from, to). Two queries for the owner's events, both single-field
 * (no composite index needed): non-repeating events by start time, and every repeating series
 * (expanded on the client). Shared calendars add one query each, filtered by calendarId.
 */
export function subscribeEvents(
  uid: string,
  from: Date,
  to: Date,
  shared: SharedRead[],
  onData: (events: CalendarEvent[]) => void,
  onError: (e: Error) => void,
): Unsubscribe {
  const parts = new Map<string, CalendarEvent[]>();
  const emit = () => {
    const byId = new Map<string, CalendarEvent>();
    for (const list of parts.values()) for (const ev of list) if (!ev.isDeleted) byId.set(`${ev.ownerUid ?? uid}/${ev.id}`, ev);
    onData([...byId.values()]);
  };
  const tag = (ownerUid: string, access: CalendarEvent['access']) => (ev: CalendarEvent) => ({ ...ev, ownerUid, access });

  const unsubs: Unsubscribe[] = [];
  const own = (name: string, q: Query<DocumentData>) =>
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          parts.set(name, snap.docs.map((d) => tag(uid, 'owner')(eventFromDoc(d.id, d.data()))));
          emit();
        },
        onError,
      ),
    );
  own('own-range', query(eventsCol(uid), where('startMs', '>=', from.getTime() - LOOKBACK_MS), where('startMs', '<', to.getTime())));
  own('own-series', query(eventsCol(uid), where('isRecurring', '==', true)));

  for (const s of shared) {
    const name = `shared:${s.ownerUid}/${s.calendarId}`;
    if (s.role === 'free_busy') {
      unsubs.push(
        onSnapshot(
          query(busyCol(s.ownerUid), where('calendarId', '==', s.calendarId)),
          (snap) => {
            parts.set(name, snap.docs.map((d) => ({ ...eventFromBusyDoc(d.id, d.data()), ownerUid: s.ownerUid })));
            emit();
          },
          onError,
        ),
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(eventsCol(s.ownerUid), where('calendarId', '==', s.calendarId)),
          (snap) => {
            parts.set(name, snap.docs.map((d) => tag(s.ownerUid, s.role === 'details' ? 'details' : 'edit')(eventFromDoc(d.id, d.data()))));
            emit();
          },
          onError,
        ),
      );
    }
  }

  return () => {
    for (const u of unsubs) u();
  };
}

/** An invitation the signed-in user received: a pointer to an event another person owns. */
export interface InviteRef {
  /** Document id inside the guest's calendar_invites. */
  id: string;
  ownerUid: string;
  ownerEmail: string;
  eventId: string;
  guestEmail: string;
  hidden: boolean;
}

/** Live invitations for the signed-in user. */
export function subscribeInvites(uid: string, onData: (invites: InviteRef[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    invitesCol(uid),
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            ownerUid: str(v.ownerUid),
            ownerEmail: str(v.ownerEmail),
            eventId: str(v.eventId),
            guestEmail: str(v.guestEmail),
            hidden: v.hidden === true,
          };
        }),
      ),
    onError,
  );
}

/**
 * Live copy of an event the signed-in user is invited to. Null when it is gone or the user is no
 * longer a guest (the rules then refuse the read).
 */
export function subscribeInvitedEvent(ownerUid: string, eventId: string, onData: (ev: CalendarEvent | null) => void): Unsubscribe {
  return onSnapshot(
    doc(eventsCol(ownerUid), eventId),
    (snap) => {
      if (!snap.exists()) return onData(null);
      const ev = eventFromDoc(snap.id, snap.data());
      onData(ev.isDeleted ? null : { ...ev, ownerUid, access: 'guest' });
    },
    () => onData(null),
  );
}

/** A guest's reply. Writes only the guest's own entry in `rsvps`; the rules refuse anything else. */
export async function setRsvp(ownerUid: string, eventId: string, email: string, response: GuestResponse): Promise<void> {
  const key = email.trim().toLowerCase();
  await updateDoc(doc(eventsCol(ownerUid), eventId), new FieldPath('rsvps', key), response, 'updatedAt', nowIso());
}

/** Hides an invitation from the guest's calendar. The event itself is untouched. */
export async function setInviteHidden(uid: string, inviteDoc: string, hidden: boolean): Promise<void> {
  await updateDoc(doc(invitesCol(uid), inviteDoc), { hidden, updatedAt: nowIso() });
}

/** Live list of soft-deleted events for the Trash page. */
export function subscribeTrash(uid: string, onData: (events: CalendarEvent[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(eventsCol(uid), where('isDeleted', '==', true)),
    (snap) => onData(snap.docs.map((d) => eventFromDoc(d.id, d.data())).sort((x, y) => (y.deletedAt ?? '').localeCompare(x.deletedAt ?? ''))),
    onError,
  );
}

/** Keeps the free/busy projection of one event in step with the event (owner only). Failures are ignored: the next change repairs it. */
async function syncBusy(uid: string, id: string): Promise<void> {
  const ref = doc(busyCol(uid), id);
  const snap = await getDoc(doc(eventsCol(uid), id));
  if (!snap.exists() || snap.data().isDeleted === true) {
    await deleteDoc(ref);
    return;
  }
  await setDoc(ref, clean(busyDocFromEvent(eventFromDoc(snap.id, snap.data()))));
}

/**
 * Keeps the guests' invitation pointers in step with an event (after every write). A guest with a
 * TaskMate account gets `users/{guest}/calendar_invites/{owner}_{event}`; a guest removed from the
 * list, or everyone when the event is in Trash, loses theirs. `before` is the guest list the write
 * replaced. Access itself comes from the event's `guestEmails`, so a missed pointer cannot leak it.
 */
async function syncInvites(ownerUid: string, id: string, before: string[]): Promise<void> {
  const snap = await getDoc(doc(eventsCol(ownerUid), id));
  if (!snap.exists()) return;
  const ev = eventFromDoc(snap.id, snap.data());
  const wanted = ev.isDeleted ? [] : guestEmailKeys(ev.guests);
  for (const email of before.filter((e) => !wanted.includes(e))) {
    const guest = await lookupUserByEmail(email);
    if (guest) await deleteDoc(doc(invitesCol(guest), inviteDocId(ownerUid, id))).catch(() => undefined);
  }
  if (wanted.length === 0) return;
  // The owner's address labels the invitation. Calendars made by the app store it; older ones fall back to the profile.
  const cal = await getDoc(doc(calendarsCol(ownerUid), ev.calendarId));
  let ownerEmail = str(cal.data()?.ownerEmail);
  if (!ownerEmail) {
    const profile = await getDoc(doc(db, 'users', ownerUid)).catch(() => null);
    ownerEmail = str(profile?.data()?.email);
  }
  for (const email of wanted) {
    const guest = await lookupUserByEmail(email);
    if (!guest) continue;
    await setDoc(
      doc(invitesCol(guest), inviteDocId(ownerUid, id)),
      { ownerUid, ownerEmail, eventId: id, guestEmail: email, updatedAt: nowIso() },
      { merge: true },
    ).catch(() => undefined);
  }
}

function afterWrite(uid: string, id: string, before: string[] = []): void {
  void syncBusy(uid, id).catch(() => undefined);
  void syncInvites(uid, id, before).catch(() => undefined);
}

/** Creates an event in `uid`'s documents. `actorUid` is who made it (differs from the owner on a shared calendar). */
export async function createEvent(uid: string, input: EventInput, actorUid?: string): Promise<string> {
  const problem = validateEvent(input);
  if (problem) throw new Error(problem);
  const ref = await addDoc(
    eventsCol(uid),
    clean({
      ...eventToDoc(input),
      rsvps: {},
      exceptions: {},
      version: 1,
      creatorId: actorUid ?? uid,
      isDeleted: false,
      deletedAt: null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }),
  );
  afterWrite(uid, ref.id, []);
  return ref.id;
}

/** Runs a change against the current stored event and bumps the version, refusing stale writes. */
async function mutateEvent(
  uid: string,
  id: string,
  expectedVersion: number | null,
  change: (current: CalendarEvent) => Record<string, unknown>,
): Promise<number> {
  const ref = doc(eventsCol(uid), id);
  let before: string[] = [];
  const version = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('This event no longer exists.');
    const current = eventFromDoc(snap.id, snap.data());
    if (expectedVersion !== null && current.version !== expectedVersion) throw new StaleWriteError();
    const patch = change(current);
    const next = current.version + 1;
    before = guestEmailKeys(current.guests);
    // `patch` may hold deleteField() sentinels, so it must not pass through clean().
    tx.update(ref, { ...patch, version: next, updatedAt: nowIso() });
    return next;
  });
  afterWrite(uid, id, before);
  return version;
}

/** Saves edits to an event. `input` is the full editable state; the transaction checks the version. */
export async function saveEvent(uid: string, id: string, input: EventInput, expectedVersion: number): Promise<number> {
  const problem = validateEvent(input);
  if (problem) throw new Error(problem);
  return mutateEvent(uid, id, expectedVersion, () => clean(eventToDoc(input)));
}

/** Moves or resizes an event by merging a partial change into its current state. */
export async function patchEvent(uid: string, id: string, patch: Partial<EventInput>, expectedVersion: number | null): Promise<number> {
  return mutateEvent(uid, id, expectedVersion, (current) => {
    const merged = { ...eventToInput(current), ...patch };
    const problem = validateEvent(merged);
    if (problem) throw new Error(problem);
    return clean(eventToDoc(merged));
  });
}

/** Writes or clears one occurrence's exception (cancel, move, or restore the series default with null). */
export async function setException(uid: string, id: string, originalDate: string, exception: Omit<EventException, 'originalDate'> | null): Promise<number> {
  return mutateEvent(uid, id, null, () => ({
    [`exceptions.${originalDate}`]: exception ? clean({ ...exception }) : deleteField(),
  }));
}

/** Puts a stored event back exactly as `snapshot` had it (used by Undo). */
export async function restoreEventSnapshot(uid: string, id: string, snapshot: CalendarEvent): Promise<void> {
  let before: string[] = [];
  await runTransaction(db, async (tx) => {
    const ref = doc(eventsCol(uid), id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('This event no longer exists.');
    const current = eventFromDoc(snap.id, snap.data());
    before = guestEmailKeys(current.guests);
    tx.set(
      ref,
      clean({
        ...eventToDoc(eventToInput(snapshot)),
        // Replies are the guests' own, so an Undo keeps the latest ones.
        rsvps: current.rsvps,
        exceptions: snapshot.exceptions,
        version: current.version + 1,
        creatorId: current.creatorId || snapshot.creatorId,
        isDeleted: snapshot.isDeleted,
        deletedAt: snapshot.deletedAt,
        createdAt: snapshot.createdAt || current.createdAt,
        updatedAt: nowIso(),
      }),
    );
  });
  afterWrite(uid, id, before);
}

/**
 * "This and following": ends the series just before `originalDate` in one transaction, drops the
 * exceptions from that date on, and starts a new series when `followOn` returns an input.
 * Returns the new series id (if any) and the event as it was, for Undo.
 */
export async function splitSeries(
  uid: string,
  id: string,
  originalDate: string,
  followOn: (current: CalendarEvent) => EventInput | null,
): Promise<{ newId: string | null; before: CalendarEvent }> {
  const ref = doc(eventsCol(uid), id);
  const newRef = doc(eventsCol(uid));
  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('This event no longer exists.');
    const current = eventFromDoc(snap.id, snap.data());
    const cut = truncateSeries(current, originalDate);
    const next = followOn(current);
    const dropped: Record<string, unknown> = {};
    for (const key of Object.keys(current.exceptions)) {
      if (key >= originalDate) dropped[`exceptions.${key}`] = deleteField();
    }
    if (cut.empty) {
      tx.update(ref, { ...dropped, isDeleted: true, deletedAt: nowIso(), version: current.version + 1, updatedAt: nowIso() });
    } else {
      tx.update(ref, { ...dropped, recurrence: clean(cut.recurrence), version: current.version + 1, updatedAt: nowIso() });
    }
    if (next) {
      tx.set(
        newRef,
        clean({
          ...eventToDoc(next),
          exceptions: {},
          version: 1,
          creatorId: uid,
          isDeleted: false,
          deletedAt: null,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        }),
      );
    }
    return { newId: next ? newRef.id : null, before: current };
  });
  afterWrite(uid, id, guestEmailKeys(result.before.guests));
  if (result.newId) afterWrite(uid, result.newId, []);
  return result;
}

/** Soft delete: the event moves to Trash and stops showing on the grid. */
export async function trashEvent(uid: string, id: string): Promise<number> {
  return mutateEvent(uid, id, null, () => ({ isDeleted: true, deletedAt: nowIso() }));
}

export async function restoreEvent(uid: string, id: string): Promise<number> {
  return mutateEvent(uid, id, null, () => ({ isDeleted: false, deletedAt: null }));
}

/** Permanently removes one trashed event. Only for events already in Trash. */
export async function purgeEvent(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(eventsCol(uid), id));
  await deleteDoc(doc(busyCol(uid), id)).catch(() => undefined);
}

/** Trashed events older than TRASH_DAYS, for the purge pass when the Trash page opens. */
export function isPastTrashWindow(deletedAt: string | null, now = Date.now()): boolean {
  if (!deletedAt) return false;
  return now - new Date(deletedAt).getTime() > TRASH_DAYS * 86_400_000;
}

/** Every stored event of one calendar in the owner's documents (including trashed ones are skipped). */
export async function fetchCalendarEvents(ownerUid: string, calendarId: string): Promise<CalendarEvent[]> {
  const snap = await getDocs(query(eventsCol(ownerUid), where('calendarId', '==', calendarId)));
  return snap.docs.map((d) => eventFromDoc(d.id, d.data())).filter((ev) => !ev.isDeleted);
}

export async function createCalendar(
  uid: string,
  input: { name: string; description: string; timeZone: string; color: string; ownerEmail: string },
): Promise<string> {
  const ref = await addDoc(calendarsCol(uid), {
    ...input,
    isDefault: false,
    durationMinutes: 60,
    taskDurationMinutes: 30,
    bufferMinutes: 0,
    isDeleted: false,
    version: 1,
    sharing: {},
    publicAccess: { enabled: false, detail: 'free_busy' },
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
  return ref.id;
}

export async function updateCalendar(uid: string, id: string, patch: CalendarSettingsPatch & { isDeleted?: boolean; sharing?: Record<string, unknown> }): Promise<void> {
  await runTransaction(db, async (tx) => {
    const ref = doc(calendarsCol(uid), id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('This calendar no longer exists.');
    tx.update(ref, { ...clean(patch), updatedAt: nowIso() });
  });
}

/** Adds (or updates) a person on a calendar's sharing list. Looks the person up by email. */
export async function shareCalendar(ownerUid: string, calendarId: string, email: string, role: ShareRole): Promise<void> {
  const key = email.trim().toLowerCase();
  const recipientUid = await lookupUserByEmail(key);
  if (!recipientUid) throw new Error('No TaskMate account uses that email yet. Ask them to sign in to TaskMate first.');
  if (recipientUid === ownerUid) throw new Error('This is your own calendar.');
  await runTransaction(db, async (tx) => {
    const ref = doc(calendarsCol(ownerUid), calendarId);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('This calendar no longer exists.');
    tx.update(ref, { [`sharing.${recipientUid}`]: { email: key, role }, updatedAt: nowIso() });
  });
  // The pointer is written after the sharing list, because its rule checks the list.
  await setDoc(doc(accessCol(recipientUid), pointerKey(ownerUid, calendarId)), { ownerUid, calendarId, hidden: false, createdAt: nowIso() }, { merge: true });
}

/** Changes a person's role on a calendar's sharing list. */
export async function setShareRole(ownerUid: string, calendarId: string, recipientUid: string, role: ShareRole): Promise<void> {
  await runTransaction(db, async (tx) => {
    const ref = doc(calendarsCol(ownerUid), calendarId);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('This calendar no longer exists.');
    tx.update(ref, { [`sharing.${recipientUid}.role`]: role, updatedAt: nowIso() });
  });
}

/** Removes a person from a calendar. They lose access at once and the calendar leaves their list. */
export async function removeShare(ownerUid: string, calendarId: string, recipientUid: string): Promise<void> {
  await runTransaction(db, async (tx) => {
    const ref = doc(calendarsCol(ownerUid), calendarId);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('This calendar no longer exists.');
    tx.update(ref, { [`sharing.${recipientUid}`]: deleteField(), updatedAt: nowIso() });
  });
  await deleteDoc(doc(accessCol(recipientUid), pointerKey(ownerUid, calendarId))).catch(() => undefined);
}

/** A sharee hides or shows a calendar in their own list. Only their pointer changes. */
export async function setCalendarHidden(uid: string, ownerUid: string, calendarId: string, hidden: boolean): Promise<void> {
  await setDoc(doc(accessCol(uid), pointerKey(ownerUid, calendarId)), { hidden }, { merge: true });
}

/** Maps an email to a uid through the directory. Exact match only. */
export async function lookupUserByEmail(email: string): Promise<string | null> {
  const key = email.trim().toLowerCase();
  if (!key) return null;
  const snap = await getDoc(doc(db, 'user_emails', key));
  return snap.exists() && typeof snap.data().uid === 'string' ? (snap.data().uid as string) : null;
}

/** Writes the signed-in user's own directory entry so others can share with them. */
export async function registerEmail(uid: string, email: string): Promise<void> {
  const key = email.trim().toLowerCase();
  if (!key) return;
  await setDoc(doc(db, 'user_emails', key), { uid });
}

// --- Owner-only iCal feed token ----------------------------------------------------------------

function randomToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function subscribeFeedToken(uid: string, calendarId: string, onData: (token: string | null) => void): Unsubscribe {
  return onSnapshot(doc(db, 'users', uid, 'calendar_secrets', calendarId), (snap) => onData(snap.exists() ? str(snap.data().feedToken) || null : null));
}

/** Returns the calendar's secret feed token, creating one the first time. */
export async function ensureFeedToken(uid: string, calendarId: string): Promise<string> {
  const ref = doc(db, 'users', uid, 'calendar_secrets', calendarId);
  const snap = await getDoc(ref);
  if (snap.exists() && str(snap.data().feedToken)) return str(snap.data().feedToken);
  const token = randomToken();
  await setDoc(ref, { feedToken: token, updatedAt: nowIso() });
  return token;
}

/** Replaces the feed token. Any address built from the old token stops working. */
export async function resetFeedToken(uid: string, calendarId: string): Promise<string> {
  const token = randomToken();
  await setDoc(doc(db, 'users', uid, 'calendar_secrets', calendarId), { feedToken: token, updatedAt: nowIso() });
  return token;
}

/**
 * Soft-deletes a calendar: its events move to Trash (for guests too), its sharing list is cleared,
 * and the pointers that put it in other people's lists are removed.
 */
export async function deleteCalendar(uid: string, id: string): Promise<void> {
  const snap = await getDoc(doc(calendarsCol(uid), id));
  const sharing = parseSharing(snap.data()?.sharing);
  const events = await getDocs(query(eventsCol(uid), where('calendarId', '==', id)));
  for (const d of events.docs) {
    if (d.data().isDeleted !== true) await trashEvent(uid, d.id);
  }
  for (const recipientUid of Object.keys(sharing)) {
    await deleteDoc(doc(accessCol(recipientUid), pointerKey(uid, id))).catch(() => undefined);
  }
  await updateCalendar(uid, id, { isDeleted: true, sharing: {} });
}
