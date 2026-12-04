/**
 * Chat rooms against the Firestore and Storage EMULATORS, with the production rules (../taskmate/firestore.rules and
 * storage.rules): who may start a room, hold a seat, read and send messages, react, hand a room on and delete it,
 * and who may read or upload a chat file. Needs both emulators (see scripts/emu-test.mjs and docs/emulators.md).
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collectionGroup, doc, getDocs, query, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';
import { getBytes, ref as storageRef, uploadBytes, type FirebaseStorage } from 'firebase/storage';
import * as o from './orgsRepo';
import * as chat from './orgsChat';
import type { DataContext } from './guard';

const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST;
const ST_HOST = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
const d = FS_HOST && ST_HOST ? describe : describe.skip;
const [fsHost, fsPort] = (FS_HOST ?? '127.0.0.1:8085').split(':');
const [stHost, stPort] = (ST_HOST ?? '127.0.0.1:9199').split(':');
const FS_RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
const ST_RULES = readFileSync('../taskmate/storage.rules', 'utf8');
// A refused write can also show as an evaluation error ("is undefined", "Null value") rather than a permission error.
// A list query refused by the rules reports the rule trace ("false for 'list' @ L…") rather than the word permission.
const DENIED = /permission|evaluation error|insufficient|is undefined|null value|unauthorized|forbidden|false for/i;

const OWNER = 'te-owner';
const ADMIN = 'te-admin';
const MEM = 'te-mem';
const GUEST = 'te-guest';
const OUT = 'te-out';
const PNG = new Uint8Array([137, 80, 78, 71]);

let env: RulesTestEnvironment;
let ORG = '';

const ctx = (uid: string): DataContext => ({ db: env.authenticatedContext(uid).firestore() as never, uid });
const fsFor = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;
const stFor = (uid: string) => env.authenticatedContext(uid).storage() as unknown as FirebaseStorage;
const file = (name = 'plan.png', type = 'image/png', bytes: Uint8Array = PNG) => new File([bytes], name, { type });

/** The first result a live query delivers, then stop listening. */
const once = <T,>(subscribe: (ok: (rows: T[]) => void, bad: (e: Error) => void) => () => void) =>
  new Promise<T[]>((resolve, reject) => {
    const stop = subscribe((rows) => { stop(); resolve(rows); }, (e) => { stop(); reject(e); });
  });

/** The first value a live document delivers, then stop listening. */
const firstValue = <T,>(subscribe: (ok: (v: T) => void) => () => void) =>
  new Promise<T>((resolve) => {
    const stop = subscribe((v) => { stop(); resolve(v); });
  });

const messagesOf = (uid: string, roomId: string) => once<chat.ChatMessage>((ok, bad) => chat.subscribeMessages(ctx(uid), ORG, roomId, 50, ok, bad));
const seatsOf = (uid: string) => once<string>((ok, bad) => chat.subscribeMySeats(ctx(uid), ORG, ok, bad));

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-taskmate-web',
    firestore: { host: fsHost, port: Number(fsPort), rules: FS_RULES },
    storage: { host: stHost, port: Number(stPort), rules: ST_RULES },
  });
});
afterAll(async () => { await env.cleanup(); });

async function seed() {
  await env.clearFirestore();
  await env.clearStorage();
  ORG = await o.createOrganization(ctx(OWNER), { name: 'Acme', description: '', ownerName: 'Olivia' });
  await o.joinWithCode(ctx(ADMIN), await o.createJoinCode(ctx(OWNER), ORG, 'admin'), 'Ada');
  await o.joinWithCode(ctx(MEM), await o.createJoinCode(ctx(OWNER), ORG, 'member'), 'Mei');
  await o.joinWithCode(ctx(GUEST), await o.createJoinCode(ctx(OWNER), ORG, 'guest'), 'Gus');
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as unknown as Firestore;
    const base = { orgId: ORG, ownerId: OWNER, managerId: null, teamId: null, description: '', status: 'active', priority: 'none', startDate: null, endDate: null, createdAt: new Date(), updatedAt: new Date() };
    // p1: Mei is on the project. p2: nobody but staff sees it, so a guest cannot start a room for it.
    await setDoc(doc(db, 'organizations', ORG, 'projects', 'p1'), { ...base, name: 'Launch', memberIds: [MEM] });
    await setDoc(doc(db, 'organizations', ORG, 'projects', 'p2'), { ...base, name: 'Ops', memberIds: [] });
  });
}

d('Chat rooms against the rules', () => {
  beforeEach(seed);

  it('a member starts an organization room; it is listed for them and their own seat is the only one they read', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    expect(await seatsOf(MEM)).toEqual([id]);
    const room = await firstValue<chat.Room | null>((ok) => chat.subscribeRoom(ctx(MEM), ORG, id, ok));
    expect(room).toMatchObject({ name: 'Everyone', kind: 'org', ownerId: MEM, projectId: null, lastMessageAt: null });
  });

  it('a guest cannot start an organization room', async () => {
    await expect(chat.createRoom(ctx(GUEST), ORG, { kind: 'org', name: 'Guests', role: 'guest', displayName: 'Gus' })).rejects.toThrow(DENIED);
  });

  it('only owners and admins start leadership rooms', async () => {
    await expect(chat.createRoom(ctx(MEM), ORG, { kind: 'leadership', name: 'Board', role: 'member', displayName: 'Mei' })).rejects.toThrow(DENIED);
    await expect(chat.createRoom(ctx(ADMIN), ORG, { kind: 'leadership', name: 'Board', role: 'admin', displayName: 'Ada' })).resolves.toBeTruthy();
  });

  it('a seat needs an organization role the room takes: a member cannot join leadership, a guest cannot join an organization room', async () => {
    const board = await chat.createRoom(ctx(OWNER), ORG, { kind: 'leadership', name: 'Board', role: 'owner', displayName: 'Olivia' });
    await expect(chat.addRoomPerson(ctx(OWNER), ORG, board, { uid: MEM, role: 'member', displayName: 'Mei' })).rejects.toThrow(DENIED);
    await expect(chat.addRoomPerson(ctx(OWNER), ORG, board, { uid: ADMIN, role: 'admin', displayName: 'Ada' })).resolves.toBeUndefined();

    const team = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await expect(chat.addRoomPerson(ctx(MEM), ORG, team, { uid: GUEST, role: 'guest', displayName: 'Gus' })).rejects.toThrow(DENIED);
  });

  it('a person with no seat in a room reads neither its messages nor its room', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await chat.sendMessage(ctx(MEM), null as never, ORG, id, { body: 'Private', files: [] });
    await expect(messagesOf(ADMIN, id)).rejects.toThrow(DENIED);
    expect(await firstValue<chat.Room | null>((ok) => chat.subscribeRoom(ctx(ADMIN), ORG, id, ok))).toBeNull();
  });

  it('a message is written with its author, read by the room, and sets the room\'s last line', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await chat.sendMessage(ctx(MEM), null as never, ORG, id, { body: '  Hello team  ', files: [] });
    const [msg] = await messagesOf(MEM, id);
    expect(msg).toMatchObject({ authorId: MEM, body: 'Hello team', deleted: false, files: [], reactions: {} });
    const room = await firstValue<chat.Room | null>((ok) => chat.subscribeRoom(ctx(MEM), ORG, id, ok));
    expect(room).toMatchObject({ lastMessageText: 'Hello team', lastMessageBy: MEM });
    expect(room?.lastMessageAt).toBeTruthy();
  });

  it('only the author edits or deletes a message; a deleted message is cleared and stays deleted', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await chat.sendMessage(ctx(MEM), null as never, ORG, id, { body: 'First draft', files: [] });
    const [msg] = await messagesOf(MEM, id);
    await expect(chat.editMessage(ctx(ADMIN), ORG, id, msg.id, 'Changed')).rejects.toThrow(DENIED);

    await chat.editMessage(ctx(MEM), ORG, id, msg.id, 'Final text');
    expect((await messagesOf(MEM, id))[0]).toMatchObject({ body: 'Final text', editedAt: expect.any(String) });

    await chat.deleteMessage(ctx(MEM), ORG, id, msg.id);
    expect((await messagesOf(MEM, id))[0]).toMatchObject({ body: '', deleted: true });
    await expect(chat.editMessage(ctx(MEM), ORG, id, msg.id, 'Back again')).rejects.toThrow(DENIED);
  });

  it('each person sets only their own reaction; picking the same one again removes it', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await chat.addRoomPerson(ctx(MEM), ORG, id, { uid: ADMIN, role: 'admin', displayName: 'Ada' });
    await chat.sendMessage(ctx(MEM), null as never, ORG, id, { body: 'Ship it', files: [] });
    const [msg] = await messagesOf(MEM, id);

    await chat.setReaction(ctx(MEM), ORG, id, msg.id, '👍');
    await chat.setReaction(ctx(ADMIN), ORG, id, msg.id, '🎉');
    expect((await messagesOf(MEM, id))[0].reactions).toEqual({ [MEM]: '👍', [ADMIN]: '🎉' });

    // Someone else's reaction cannot be written directly.
    await expect(updateDoc(doc(fsFor(MEM), 'organizations', ORG, 'rooms', id, 'messages', msg.id), { [`reactions.${ADMIN}`]: '😂' })).rejects.toThrow(DENIED);

    await chat.setReaction(ctx(MEM), ORG, id, msg.id, null);
    expect((await messagesOf(MEM, id))[0].reactions).toEqual({ [ADMIN]: '🎉' });
  });

  it('the owner removes a member, who then reads nothing in the room', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await chat.addRoomPerson(ctx(MEM), ORG, id, { uid: ADMIN, role: 'admin', displayName: 'Ada' });
    await chat.removeRoomPerson(ctx(MEM), ORG, id, ADMIN);
    await expect(messagesOf(ADMIN, id)).rejects.toThrow(DENIED);
    expect(await seatsOf(ADMIN)).toEqual([]);
  });

  it('the owner cannot leave until the room is handed on; the new owner can add people', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await chat.addRoomPerson(ctx(MEM), ORG, id, { uid: ADMIN, role: 'admin', displayName: 'Ada' });
    await expect(chat.removeRoomPerson(ctx(MEM), ORG, id, MEM)).rejects.toThrow(DENIED);

    await expect(chat.transferRoom(ctx(MEM), ORG, id, OWNER)).rejects.toThrow(DENIED); // Olivia holds no seat here
    await chat.transferRoom(ctx(MEM), ORG, id, ADMIN);
    expect((await firstValue<chat.Room | null>((ok) => chat.subscribeRoom(ctx(ADMIN), ORG, id, ok)))?.ownerId).toBe(ADMIN);

    await chat.removeRoomPerson(ctx(MEM), ORG, id, MEM); // Mei leaves on her own
    expect(await seatsOf(MEM)).toEqual([]);
    await expect(chat.addRoomPerson(ctx(ADMIN), ORG, id, { uid: GUEST, role: 'guest', displayName: 'Gus' })).rejects.toThrow(DENIED);
  });

  it('a room is renamed by its owner, and a name over 80 characters is refused', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await chat.renameRoom(ctx(MEM), ORG, id, 'All hands');
    expect((await firstValue<chat.Room | null>((ok) => chat.subscribeRoom(ctx(MEM), ORG, id, ok)))?.name).toBe('All hands');
    await expect(chat.renameRoom(ctx(MEM), ORG, id, 'x'.repeat(81))).rejects.toThrow(/80 characters/);
  });

  it('deleting a room makes it, its seats and its messages unreadable at once', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await chat.sendMessage(ctx(MEM), null as never, ORG, id, { body: 'Last words', files: [] });
    await chat.deleteRoom(ctx(MEM), ORG, id);
    await expect(messagesOf(MEM, id)).rejects.toThrow(DENIED);
    expect(await firstValue<chat.Room | null>((ok) => chat.subscribeRoom(ctx(MEM), ORG, id, ok))).toBeNull();
  });

  it('a project room needs a project the starter can see', async () => {
    await expect(chat.createRoom(ctx(MEM), ORG, { kind: 'project', name: 'Launch chat', projectId: 'p1', role: 'member', displayName: 'Mei' })).resolves.toBeTruthy();
    await expect(chat.createRoom(ctx(GUEST), ORG, { kind: 'project', name: 'Ops chat', projectId: 'p2', role: 'guest', displayName: 'Gus' })).rejects.toThrow(DENIED);
    await expect(chat.createRoom(ctx(MEM), ORG, { kind: 'project', name: 'No project', role: 'member', displayName: 'Mei' })).rejects.toThrow(/Choose the project/);
  });

  it('nobody lists another person\'s seats', async () => {
    await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await expect(getDocs(query(collectionGroup(fsFor(ADMIN), 'people'), where('uid', '==', MEM)))).rejects.toThrow(DENIED);
  });
});

d('Chat files against the rules', () => {
  beforeEach(seed);

  it('a seat holder attaches an image, reads it, and no one else reads it', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await chat.sendMessage(ctx(MEM), stFor(MEM), ORG, id, { body: 'See the plan', files: [file()] });
    const [msg] = await messagesOf(MEM, id);
    expect(msg.files).toHaveLength(1);
    const path = msg.files[0].path;
    expect(path.startsWith(`organizations/${ORG}/rooms/${id}/${msg.id}/`)).toBe(true);
    expect(msg.files[0]).toMatchObject({ name: 'plan.png', contentType: 'image/png', size: PNG.length });

    await expect(getBytes(storageRef(stFor(MEM), path))).resolves.toBeTruthy();
    await expect(getBytes(storageRef(stFor(OUT), path))).rejects.toThrow(DENIED);
  });

  it('a file cannot be sent by someone without a seat, nor be overwritten, nor be a type the room does not take', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    const target = `organizations/${ORG}/rooms/${id}/m-1/f-1-plan.png`;
    await expect(uploadBytes(storageRef(stFor(OUT), target), file(), { contentType: 'image/png' })).rejects.toThrow(DENIED);
    await expect(uploadBytes(storageRef(stFor(MEM), target), file(), { contentType: 'image/png' })).resolves.toBeTruthy();
    await expect(uploadBytes(storageRef(stFor(MEM), target), file(), { contentType: 'image/png' })).rejects.toThrow(DENIED);
    const svg = `organizations/${ORG}/rooms/${id}/m-1/f-2-logo.svg`;
    await expect(uploadBytes(storageRef(stFor(MEM), svg), file('logo.svg', 'image/svg+xml'), { contentType: 'image/svg+xml' })).rejects.toThrow(DENIED);
  });

  it('a file the chat would refuse is turned away before it is uploaded', async () => {
    const id = await chat.createRoom(ctx(MEM), ORG, { kind: 'org', name: 'Everyone', role: 'member', displayName: 'Mei' });
    await expect(chat.sendMessage(ctx(MEM), stFor(MEM), ORG, id, { body: '', files: [file('a.zip', 'application/zip')] })).rejects.toThrow(/not allowed/);
    expect(await messagesOf(MEM, id)).toEqual([]);
  });
});
