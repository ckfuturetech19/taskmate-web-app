/**
 * Chat rooms in an organization: project, organization and leadership rooms. Firestore layout, enforced by
 * ../taskmate/firestore.rules:
 *
 *   organizations/{orgId}/rooms/{roomId}                  orgId, kind, name, ownerId, projectId, createdAt,
 *                                                         lastMessageAt, lastMessageText, lastMessageBy, updatedAt
 *   organizations/{orgId}/rooms/{roomId}/people/{uid}     uid, orgId, role, displayName, addedBy, addedAt
 *   organizations/{orgId}/rooms/{roomId}/messages/{id}    authorId, body, attachments, reactions, deleted, createdAt, editedAt
 *   Chat files: Storage at organizations/{orgId}/rooms/{roomId}/{messageId}/{fileId}-{name} (../taskmate/storage.rules)
 *
 * A room is read only by its people (the seats). A deleted room is unreadable at once. The owner is one of the people.
 */
import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  limit as fsLimit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, type FirebaseStorage } from 'firebase/storage';
import { chatStoragePath, MESSAGE_MAX, messageProblem, previewOf, ROOM_KINDS, roomNameProblem, type RoomKind } from '@/lib/orgChat';
import type { DataContext } from './guard';
import { toIso } from './model';

/* ----------------------------------------------------------------- types */

export interface Room {
  id: string;
  orgId: string;
  kind: RoomKind;
  name: string;
  ownerId: string;
  projectId: string | null;
  createdAt: string;
  lastMessageAt: string | null;
  lastMessageText: string;
  lastMessageBy: string | null;
}

/** A seat in a room: one person who may read and write there. `role` is their organization role when they were added. */
export interface RoomPerson { uid: string; role: string; displayName: string; addedBy: string; addedAt: string }

export interface ChatFile { name: string; path: string; contentType: string; size: number }

export interface ChatMessage {
  id: string;
  authorId: string;
  body: string;
  files: ChatFile[];
  /** One reaction per person: person uid → emoji. */
  reactions: Record<string, string>;
  deleted: boolean;
  createdAt: string;
  editedAt: string | null;
}

type Raw = Record<string, unknown>;
const EST = { serverTimestamps: 'estimate' } as const;
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const strOrNull = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);

/* -------------------------------------------------------------- mappers */

export const roomFromDoc = (id: string, orgId: string, d: Raw): Room => ({
  id,
  orgId,
  kind: (ROOM_KINDS as readonly string[]).includes(d.kind as string) ? (d.kind as RoomKind) : 'org',
  name: str(d.name, 'Untitled room'),
  ownerId: str(d.ownerId),
  projectId: strOrNull(d.projectId),
  createdAt: toIso(d.createdAt) ?? '',
  lastMessageAt: toIso(d.lastMessageAt) ?? null,
  lastMessageText: str(d.lastMessageText),
  lastMessageBy: strOrNull(d.lastMessageBy),
});

const personFromDoc = (uid: string, d: Raw): RoomPerson => ({
  uid,
  role: str(d.role),
  displayName: str(d.displayName, 'Member'),
  addedBy: str(d.addedBy),
  addedAt: toIso(d.addedAt) ?? '',
});

const filesFrom = (v: unknown): ChatFile[] =>
  Array.isArray(v)
    ? v.flatMap((f): ChatFile[] => {
        if (!f || typeof f !== 'object') return [];
        const r = f as Raw;
        if (typeof r.path !== 'string' || r.path === '') return [];
        return [{ name: str(r.name, 'file'), path: r.path, contentType: str(r.contentType), size: typeof r.size === 'number' ? r.size : 0 }];
      })
    : [];

const reactionsFrom = (v: unknown): Record<string, string> => {
  if (!v || typeof v !== 'object') return {};
  return Object.fromEntries(Object.entries(v as Raw).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== ''));
};

export const messageFromDoc = (id: string, d: Raw): ChatMessage => ({
  id,
  authorId: str(d.authorId),
  body: str(d.body),
  files: filesFrom(d.attachments),
  reactions: reactionsFrom(d.reactions),
  deleted: d.deleted === true,
  createdAt: toIso(d.createdAt) ?? '',
  editedAt: toIso(d.editedAt) ?? null,
});

/* --------------------------------------------------------------- refs */

const roomRef = (db: Firestore, orgId: string, roomId: string) => doc(db, 'organizations', orgId, 'rooms', roomId);
const peopleCol = (db: Firestore, orgId: string, roomId: string) => collection(db, 'organizations', orgId, 'rooms', roomId, 'people');
const messagesCol = (db: Firestore, orgId: string, roomId: string) => collection(db, 'organizations', orgId, 'rooms', roomId, 'messages');

/* ------------------------------------------------------------------ reads */

/**
 * The rooms this person holds a seat in, in one organization. Each seat sits under its room, so the room id is the
 * seat's parent. The seat is the only place the list can come from: rooms cannot be listed by query.
 */
export function subscribeMySeats(c: DataContext, orgId: string, onData: (roomIds: string[]) => void, onError: (e: Error) => void): Unsubscribe {
  const q = query(collectionGroup(c.db, 'people'), where('uid', '==', c.uid), where('orgId', '==', orgId));
  // Only seats the server has accepted are listed. A room followed from a seat that is still a local pending write
  // would be refused by the server, so the list waits for the confirmation (the metadata change that follows it).
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) =>
      onData(
        snap.docs
          .filter((d) => !d.metadata.hasPendingWrites)
          .map((d) => d.ref.parent.parent?.id ?? '')
          .filter((id) => id !== ''),
      ),
    (e) => onError(e),
  );
}

/** One room. A room that is gone, or that the person no longer holds a seat in, reports null (it is no longer theirs to see). */
export function subscribeRoom(c: DataContext, orgId: string, roomId: string, onData: (r: Room | null) => void): Unsubscribe {
  return onSnapshot(
    roomRef(c.db, orgId, roomId),
    (snap) => onData(snap.exists() ? roomFromDoc(snap.id, orgId, snap.data(EST) as Raw) : null),
    () => onData(null),
  );
}

export function subscribeRoomPeople(c: DataContext, orgId: string, roomId: string, onData: (p: RoomPerson[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    peopleCol(c.db, orgId, roomId),
    (snap) => onData(snap.docs.map((d) => personFromDoc(d.id, d.data(EST) as Raw)).sort((a, b) => a.displayName.localeCompare(b.displayName))),
    (e) => onError(e),
  );
}

/** The latest `max` messages, oldest first. Older ones are read by asking for a larger `max`. */
export function subscribeMessages(c: DataContext, orgId: string, roomId: string, max: number, onData: (m: ChatMessage[]) => void, onError: (e: Error) => void): Unsubscribe {
  const q = query(messagesCol(c.db, orgId, roomId), orderBy('createdAt', 'desc'), fsLimit(max));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => messageFromDoc(d.id, d.data(EST) as Raw)).reverse()),
    (e) => onError(e),
  );
}

/* ----------------------------------------------------------------- rooms */

/** The room and its owner's seat, written together (the rules need both). Returns the room id. */
export async function createRoom(
  c: DataContext,
  orgId: string,
  input: { kind: RoomKind; name: string; projectId?: string | null; role: string; displayName: string },
): Promise<string> {
  const problem = roomNameProblem(input.name);
  if (problem) throw new Error(problem);
  if (input.kind === 'project' && !input.projectId) throw new Error('Choose the project this room is for.');
  const ref = doc(collection(c.db, 'organizations', orgId, 'rooms'));
  const batch = writeBatch(c.db);
  batch.set(ref, {
    orgId,
    kind: input.kind,
    name: input.name.trim(),
    ownerId: c.uid,
    projectId: input.kind === 'project' ? input.projectId : null,
    createdAt: serverTimestamp(),
    lastMessageAt: null,
  });
  batch.set(doc(peopleCol(c.db, orgId, ref.id), c.uid), seatFields(c, orgId, c.uid, input.role, input.displayName));
  await batch.commit();
  return ref.id;
}

const seatFields = (c: DataContext, orgId: string, uid: string, role: string, displayName: string) => ({
  uid,
  orgId,
  role,
  displayName: displayName.trim().slice(0, 80) || 'Member',
  addedBy: c.uid,
  addedAt: serverTimestamp(),
});

/** The owner, or an owner or admin of the organization, adds a person whose organization role fits the room. */
export async function addRoomPerson(c: DataContext, orgId: string, roomId: string, person: { uid: string; role: string; displayName: string }): Promise<void> {
  await setDoc(doc(peopleCol(c.db, orgId, roomId), person.uid), seatFields(c, orgId, person.uid, person.role, person.displayName));
}

/** Removes a seat: the owner removes anyone, and a person removes their own seat (leaves). The owner cannot leave without handing the room on. */
export async function removeRoomPerson(c: DataContext, orgId: string, roomId: string, uid: string): Promise<void> {
  await deleteDoc(doc(peopleCol(c.db, orgId, roomId), uid));
}

/** Hands the room to another person who already holds a seat in it. */
export async function transferRoom(c: DataContext, orgId: string, roomId: string, uid: string): Promise<void> {
  await updateDoc(roomRef(c.db, orgId, roomId), { ownerId: uid, updatedAt: serverTimestamp() });
}

export async function renameRoom(c: DataContext, orgId: string, roomId: string, name: string): Promise<void> {
  const problem = roomNameProblem(name);
  if (problem) throw new Error(problem);
  await updateDoc(roomRef(c.db, orgId, roomId), { name: name.trim(), updatedAt: serverTimestamp() });
}

/** Deletes the room. Its seats and messages become unreadable at once (the rules check the room exists). */
export async function deleteRoom(c: DataContext, orgId: string, roomId: string): Promise<void> {
  await deleteDoc(roomRef(c.db, orgId, roomId));
}

/* -------------------------------------------------------------- messages */

/**
 * Sends a message: any files are uploaded first, then the message and the room's last-message line are written in one
 * batch. A file the rules would refuse is turned away before anything is uploaded.
 */
export async function sendMessage(c: DataContext, storage: FirebaseStorage, orgId: string, roomId: string, input: { body: string; files: File[] }): Promise<void> {
  const body = input.body.trim();
  const problem = messageProblem(body, input.files);
  if (problem) throw new Error(problem);
  const room = roomRef(c.db, orgId, roomId);
  const message = doc(messagesCol(c.db, orgId, roomId));
  const files: ChatFile[] = [];
  for (const file of input.files) {
    const fileId = doc(messagesCol(c.db, orgId, roomId)).id;
    const path = chatStoragePath(orgId, roomId, message.id, fileId, file.name);
    await uploadBytes(storageRef(storage, path), file, { contentType: file.type, customMetadata: { uploadedBy: c.uid } });
    files.push({ name: file.name.trim().slice(0, 120), path, contentType: file.type, size: file.size });
  }
  const batch = writeBatch(c.db);
  batch.set(message, { authorId: c.uid, body, attachments: files, reactions: {}, deleted: false, createdAt: serverTimestamp() });
  batch.update(room, { lastMessageAt: serverTimestamp(), lastMessageText: previewOf(body, files), lastMessageBy: c.uid });
  await batch.commit();
}

/** Sets this person's reaction on a message; `null` removes it. Other people's reactions are left alone. */
export async function setReaction(c: DataContext, orgId: string, roomId: string, messageId: string, emoji: string | null): Promise<void> {
  await updateDoc(doc(messagesCol(c.db, orgId, roomId), messageId), { [`reactions.${c.uid}`]: emoji ?? deleteField() });
}

/** Edits your own message. The text may not be empty. */
export async function editMessage(c: DataContext, orgId: string, roomId: string, messageId: string, body: string): Promise<void> {
  const text = body.trim();
  if (!text) throw new Error('Write something before saving.');
  if (text.length > MESSAGE_MAX) throw new Error(`Messages can be ${MESSAGE_MAX} characters at most.`);
  await updateDoc(doc(messagesCol(c.db, orgId, roomId), messageId), { body: text, editedAt: serverTimestamp() });
}

/** Deletes your own message: its text and files are hidden, and it stays in the room as "deleted". */
export async function deleteMessage(c: DataContext, orgId: string, roomId: string, messageId: string): Promise<void> {
  await updateDoc(doc(messagesCol(c.db, orgId, roomId), messageId), { body: '', deleted: true });
}
