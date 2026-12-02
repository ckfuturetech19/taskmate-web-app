// Seeds the LOCAL emulators (Auth :9099, Firestore :8085) with throwaway accounts for visual/manual testing.
// Never touches production: uses the fake project id demo-taskmate-web.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, collection } from 'firebase/firestore';
import { readFileSync } from 'node:fs';

const AUTH = 'http://127.0.0.1:9099';
const PROJECT = 'demo-taskmate-web';
const PASSWORD = 'LocalTest#2026'; // throwaway, emulator only

async function account(email, name) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, displayName: name, returnSecureToken: true }),
  });
  const j = await r.json();
  if (j.localId) return j.localId;
  const l = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  });
  return (await l.json()).localId;
}

const env = await initializeTestEnvironment({
  projectId: PROJECT,
  firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('../taskmate/firestore.rules', 'utf8') },
});
await env.clearFirestore();

const free = await account('free@taskmate.test', 'Free Tester');
const pro = await account('pro@taskmate.test', 'Pro Tester');
const member = await account('member@taskmate.test', 'Member Tester');
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  const day = 86400000;
  const iso = (n) => new Date(Date.now() + n * day).toISOString();
  const mobileTasks = [
    { title: 'Renew car insurance', description: 'Gather documents first', priorityLevel: 3, dueDate: iso(0), subtasks: [{ id: 'a', title: 'Gather the documents', isCompleted: false }, { id: 'b', title: 'Call the agent', isCompleted: true }] },
    { title: 'Submit assignment', priorityLevel: 2, dueDate: iso(2) },
    { title: 'Pay rent', priorityLevel: 3, dueDate: iso(-2) },
    { title: 'Buy groceries', priorityLevel: 1, dueDate: iso(1), recurrenceType: 'weekly' },
    { title: 'Book dentist', priorityLevel: 0 },
    { title: 'Send invoice', priorityLevel: 2, dueDate: iso(-5), isCompleted: true },
  ];
  for (const uid of [free, pro]) {
    await setDoc(doc(db, 'users', uid), { email: uid === free ? 'free@taskmate.test' : 'pro@taskmate.test', displayName: uid === free ? 'Free Tester' : 'Pro Tester', isPro: uid === pro, ...(uid === pro ? { proStartDate: new Date(), proEndDate: new Date(Date.now() + 200 * day), proPlanType: 'yearly' } : {}) });
    for (const [i, t] of mobileTasks.entries()) {
      await setDoc(doc(collection(db, 'users', uid, 'tasks')), { ...t, userId: uid, isDeleted: false, isCompleted: !!t.isCompleted, createdAt: new Date(Date.now() - (i + 1) * 3600000), updatedAt: new Date() });
    }
  }
  await setDoc(doc(db, 'users', member), { email: 'member@taskmate.test', displayName: 'Member Tester', isPro: true, proEndDate: new Date(Date.now() + 200 * day) });
  // Free user already has 1 note and 1 milestone (from the phone) to show usage
  await setDoc(doc(collection(db, 'notes')), { ownerId: free, title: 'Trip checklist', content: 'Passport\nTickets\nCharger', isArchived: false, isPinned: false, isGroup: false, createdAt: new Date(), updatedAt: new Date() });
  await setDoc(doc(collection(db, 'users', free, 'milestones')), { userId: free, title: 'Started at the gym', type: 'fitness', startDate: iso(-60), endDate: iso(40), notificationEnabled: true, intervalType: 'monthly', isActive: true, isDeleted: false, createdAt: new Date(), updatedAt: new Date() });
});
await env.cleanup();
console.log('Seeded. free@taskmate.test / pro@taskmate.test, password:', PASSWORD);
