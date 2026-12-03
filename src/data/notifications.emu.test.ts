/**
 * Notification inbox against the Firestore EMULATOR, with the production rules (../taskmate/firestore.rules).
 * Who may write to someone's inbox, who may read and change it, and what an item may contain.
 * Run: npm run test:emu
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');
const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');

const OWNER = 'n-owner';
const MEM = 'n-mem';
const GUEST = 'n-guest';
const OUT = 'n-out';
const O2 = 'n-o2';

let env: RulesTestEnvironment;

const as = (uid: string) => env.authenticatedContext(uid).firestore() as never;
const raw = (fn: (db: never) => Promise<unknown>) => env.withSecurityRulesDisabled(async (c) => fn(c.firestore() as never));

async function seed() {
  await env.clearFirestore();
  await raw(async (db) => {
    const put = (path: string, data: object) => setDoc(doc(db as never, path), data);
    await put('organizations/o1', { id: 'o1', name: 'Acme', ownerId: OWNER });
    await put('organizations/o2', { id: 'o2', name: 'Other', ownerId: O2 });
    await put('organizations/o1/members/' + OWNER, { userId: OWNER, orgId: 'o1', role: 'owner', displayName: 'Olivia' });
    await put('organizations/o1/members/' + MEM, { userId: MEM, orgId: 'o1', role: 'member', displayName: 'Mei' });
    await put('organizations/o1/members/' + GUEST, { userId: GUEST, orgId: 'o1', role: 'guest', displayName: 'Gus' });
    await put('organizations/o2/members/' + O2, { userId: O2, orgId: 'o2', role: 'owner', displayName: 'Other' });
  });
}

const item = (actor: string, extra: object = {}) => ({
  orgId: 'o1',
  type: 'task.assigned',
  title: 'Mira assigned you a task',
  body: 'Write the spec',
  link: '/orgs/o1/projects/p1?task=t1',
  actorId: actor,
  read: false,
  createdAt: serverTimestamp(), // the rules require the server time, as the app writes it
  ...extra,
});

beforeAll(async () => {
  if (!HOST) return;
  env = await initializeTestEnvironment({ projectId: 'demo-notify', firestore: { host, port: Number(port), rules: RULES } });
});

afterAll(async () => {
  if (env) await env.cleanup();
});

d('writing to an inbox', () => {
  beforeEach(seed);

  it('a staff member of the organization can notify a fellow member', async () => {
    await assertSucceeds(addDoc(collection(as(OWNER), `user_notifications/${MEM}/items`), item(OWNER)));
    await assertSucceeds(addDoc(collection(as(MEM), `user_notifications/${OWNER}/items`), item(MEM)));
  });

  it('guests cannot notify anyone', async () => {
    await assertFails(addDoc(collection(as(GUEST), `user_notifications/${MEM}/items`), item(GUEST)));
  });

  it('outsiders, and members of another organization, cannot notify anyone', async () => {
    await assertFails(addDoc(collection(as(OUT), `user_notifications/${MEM}/items`), item(OUT)));
    await assertFails(addDoc(collection(as(O2), `user_notifications/${MEM}/items`), item(O2, { orgId: 'o2', link: '/orgs/o2/projects/p1?task=t1' })));
  });

  it('the recipient must belong to the organization the notification names', async () => {
    await assertFails(addDoc(collection(as(OWNER), `user_notifications/${OUT}/items`), item(OWNER)));
    await assertFails(addDoc(collection(as(OWNER), `user_notifications/${O2}/items`), item(OWNER)));
  });

  it('the sender is recorded, and cannot be someone else', async () => {
    await assertFails(addDoc(collection(as(OWNER), `user_notifications/${MEM}/items`), item(MEM)));
  });

  it('a notification starts unread and carries only the allowed types and fields', async () => {
    const col = collection(as(OWNER), `user_notifications/${MEM}/items`);
    await assertFails(addDoc(col, item(OWNER, { read: true })));
    await assertFails(addDoc(col, item(OWNER, { type: 'payroll.approved' })));
    await assertFails(addDoc(col, item(OWNER, { title: '' })));
    await assertFails(addDoc(col, item(OWNER, { title: 'x'.repeat(121) })));
    await assertFails(addDoc(col, item(OWNER, { body: 'x'.repeat(301) })));
    await assertFails(addDoc(col, item(OWNER, { createdAt: new Date('2020-01-01') })));
  });

  it('a link must open a task in the same organization', async () => {
    const col = collection(as(OWNER), `user_notifications/${MEM}/items`);
    await assertFails(addDoc(col, item(OWNER, { link: 'https://evil.example/' })));
    await assertFails(addDoc(col, item(OWNER, { link: '/orgs/o2/projects/p1?task=t1' })));
    await assertFails(addDoc(col, item(OWNER, { link: '/orgs/o1/settings' })));
    await assertSucceeds(addDoc(col, item(OWNER, { link: '/orgs/o1/projects/p9?task=t9' })));
  });
});

d('reading and changing an inbox', () => {
  beforeEach(async () => {
    await seed();
    await raw(async (db) => {
      await setDoc(doc(db as never, `user_notifications/${MEM}/items/n1`), item(OWNER));
    });
  });

  it('only the person reads their own inbox', async () => {
    await assertSucceeds(updateDoc(doc(as(MEM), `user_notifications/${MEM}/items/n1`), { read: true }));
    await assertFails(updateDoc(doc(as(OWNER), `user_notifications/${MEM}/items/n1`), { read: true }));
  });

  it('the only change allowed is marking an item read', async () => {
    await assertFails(updateDoc(doc(as(MEM), `user_notifications/${MEM}/items/n1`), { title: 'changed' }));
    await assertFails(updateDoc(doc(as(MEM), `user_notifications/${MEM}/items/n1`), { read: 'yes' }));
    await assertSucceeds(updateDoc(doc(as(MEM), `user_notifications/${MEM}/items/n1`), { read: true }));
  });

  it('the person can delete their own item; others cannot', async () => {
    await assertFails(deleteDoc(doc(as(OWNER), `user_notifications/${MEM}/items/n1`)));
    await assertSucceeds(deleteDoc(doc(as(MEM), `user_notifications/${MEM}/items/n1`)));
  });
});
