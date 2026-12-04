/**
 * The users document that the entitlement gate reads, against the Firestore EMULATOR and the production rules.
 * Run: npm run test:emu
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { ensureUserDoc } from './userDoc';
import { decide, deriveEntitlement } from '@/lib/entitlements';

const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const d = HOST ? describe : describe.skip;
const [host, port] = (HOST ?? '127.0.0.1:8085').split(':');

const RULES = readFileSync('../taskmate/firestore.rules', 'utf8');
const NEW = 'web-new-account';
const PRO = 'existing-pro';

let env: RulesTestEnvironment;

d('users document for web accounts', () => {
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-userdoc', firestore: { host, port: Number(port), rules: RULES } });
  });
  afterAll(async () => {
    await env.cleanup();
  });
  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore() as never, 'users', PRO), { isPro: true, proEndDate: new Date('2030-01-01') });
    });
  });

  it('creates the document for a new account with no plan fields, and the account then reads as Free', async () => {
    const db = env.authenticatedContext(NEW).firestore() as never;
    await ensureUserDoc(db, NEW, { email: 'new@example.test', displayName: 'New' });
    const snap = await getDoc(doc(db, 'users', NEW));
    expect(snap.exists()).toBe(true);
    expect(snap.data()?.isPro).toBeUndefined();
    const ent = deriveEntitlement(snap.data());
    expect(ent.isUnverified).toBe(false);
    expect(ent.tier).toBe('free');
    expect(decide('group.manage', ent).allowed).toBe(true);
    expect(decide('task.deadline', ent).allowed).toBe(false);
  });

  it('leaves an existing document alone, so a Pro plan is never overwritten', async () => {
    const db = env.authenticatedContext(PRO).firestore() as never;
    await ensureUserDoc(db, PRO, { email: 'pro@example.test', displayName: 'Pro' });
    const snap = await getDoc(doc(db, 'users', PRO));
    expect(snap.data()?.isPro).toBe(true);
    expect(snap.data()?.email).toBeUndefined();
    expect(deriveEntitlement(snap.data()).tier).toBe('pro');
  });

  it('is safe to run more than once for the same account', async () => {
    const db = env.authenticatedContext(NEW).firestore() as never;
    await ensureUserDoc(db, NEW, { email: 'new@example.test', displayName: 'New' });
    await ensureUserDoc(db, NEW, { email: 'new@example.test', displayName: 'New' });
    const snap = await getDoc(doc(db, 'users', NEW));
    expect(deriveEntitlement(snap.data()).tier).toBe('free');
  });

  it('a client still cannot create a document that grants itself Pro', async () => {
    const db = env.authenticatedContext('sneaky').firestore() as never;
    await assertFails(setDoc(doc(db, 'users', 'sneaky'), { isPro: true, email: 'x@example.test' }));
  });

  it('a signed-in user cannot create the document for someone else', async () => {
    const db = env.authenticatedContext(NEW).firestore() as never;
    await expect(ensureUserDoc(db, 'someone-else', { email: 'other@example.test' })).rejects.toThrow();
  });
});
