// Seeds LOCAL emulators: the Pro tester owns a group "Household" (code ABCD2345) with one phone-made task.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
const AUTH = 'http://127.0.0.1:9099';
const uidOf = async (email) => (await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'LocalTest#2026', returnSecureToken: true }) })).json()).localId;
const owner = await uidOf('pro@taskmate.test');
const env = await initializeTestEnvironment({ projectId: 'demo-taskmate-web', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('../taskmate/firestore.rules', 'utf8') } });
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'groups', 'g-house'), { id: 'g-house', name: 'Household', description: 'Chores and bills', ownerId: owner, joinCode: 'ABCD2345', createdAt: new Date('2026-11-01'), updatedAt: new Date() });
  await setDoc(doc(db, 'groups', 'g-house', 'members', owner), { id: owner, userId: owner, groupId: 'g-house', role: 'OWNER', displayName: 'Pro Tester', joinedAt: new Date('2026-11-01'), createdAt: new Date('2026-11-01') });
  await setDoc(doc(db, 'groups', 'g-house', 'tasks', 't-detergent'), { id: 't-detergent', title: 'Buy detergent', groupId: 'g-house', isGroupTask: true, isDeleted: false, isCompleted: false, priority: 'high', priorityLevel: 3, dueDate: new Date(Date.now() + 86400000).toISOString(), createdAt: new Date('2026-11-20') });
});
await env.cleanup();
console.log('group seeded, owner', owner);
