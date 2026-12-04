// Runs against the Firestore emulator: `npm run test:rules` (needs Java 21+).
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';

let env;
const profile = (extra = {}) => ({
  displayName: 'Asha',
  preferences: { theme: 'system', waterGoalMl: 2500 },
  timezone: 'Asia/Kolkata',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra,
});
const as = (uid) => env.authenticatedContext(uid).firestore();
const guest = () => env.unauthenticatedContext().firestore();
const seed = (uid) => assertSucceeds(setDoc(doc(as(uid), 'users', uid), profile()));

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-fitsync',
    firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  });
});
beforeEach(() => env.clearFirestore());
after(() => env.cleanup());

test('owner can create, read and update their profile', async () => {
  await seed('alice');
  await assertSucceeds(getDoc(doc(as('alice'), 'users/alice')));
  await assertSucceeds(updateDoc(doc(as('alice'), 'users/alice'), {
    'preferences.waterGoalMl': 3000,
    updatedAt: serverTimestamp(),
  }));
});

test('signed-out visitors can neither read nor write', async () => {
  await seed('alice');
  await assertFails(getDoc(doc(guest(), 'users/alice')));
  await assertFails(setDoc(doc(guest(), 'users/bob'), profile()));
});

test('another signed-in user cannot read, write or delete the profile', async () => {
  await seed('alice');
  await assertFails(getDoc(doc(as('bob'), 'users/alice')));
  await assertFails(setDoc(doc(as('bob'), 'users/alice'), profile()));
  await assertFails(updateDoc(doc(as('bob'), 'users/alice'), { displayName: 'x', updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(doc(as('bob'), 'users/alice')));
});

test('users cannot be listed', async () => {
  await seed('alice');
  await assertFails(getDocs(collection(as('alice'), 'users')));
});

test('deletion needs a recent password sign-in by the owner', async () => {
  await seed('alice');
  const now = Math.floor(Date.now() / 1000);
  const signedIn = (uid, secondsAgo) =>
    env.authenticatedContext(uid, { auth_time: now - secondsAgo }).firestore();
  await assertFails(deleteDoc(doc(signedIn('alice', 3600), 'users/alice')));
  await assertFails(deleteDoc(doc(signedIn('bob', 0), 'users/alice')));
  await assertSucceeds(deleteDoc(doc(signedIn('alice', 10), 'users/alice')));
});

test('invalid or extra fields are rejected', async () => {
  const ref = doc(as('alice'), 'users/alice');
  const bad = [
    { isAdmin: true },
    { password: 'secret' },
    { displayName: '' },
    { displayName: 'x'.repeat(51) },
    { timezone: 'UTC' },
    { preferences: { theme: 'neon', waterGoalMl: 2500 } },
    { preferences: { theme: 'dark', waterGoalMl: 100 } },
    { preferences: { theme: 'dark', waterGoalMl: '2500' } },
    { preferences: { theme: 'dark', waterGoalMl: 2500, extra: 1 } },
    { createdAt: Timestamp.fromMillis(0) },
    { updatedAt: Timestamp.fromMillis(0) },
  ];
  for (const change of bad) await assertFails(setDoc(ref, profile(change)));
});

test('the creation time cannot be changed afterwards', async () => {
  await seed('alice');
  await assertFails(updateDoc(doc(as('alice'), 'users/alice'), {
    createdAt: Timestamp.fromMillis(0),
    updatedAt: serverTimestamp(),
  }));
});

test('every other collection is closed', async () => {
  for (const path of ['groups/g1', 'invitations/i1', 'users/alice/habits/h1', 'ids/x']) {
    await assertFails(setDoc(doc(as('alice'), path), { a: 1 }));
    await assertFails(getDoc(doc(as('alice'), path)));
  }
});

const tracker = (extra = {}) => ({
  name: 'Sunscreen', description: '', category: 'Care', kind: 'habit', type: 'check', unit: '', goal: 0,
  schedule: { type: 'daily', days: [], every: 1 }, startDate: '2026-12-01', status: 'active', pauses: [],
  shared: true, reminder: '', createdAt: 1, ...extra,
});
const day = (date, extra = {}) => ({ date, updatedAt: serverTimestamp(), ...extra });

test('trackers and day records are private to their owner and validated', async () => {
  const mine = as('alice');
  await assertSucceeds(setDoc(doc(mine, 'users/alice/trackers/t1'), tracker()));
  await assertSucceeds(setDoc(doc(mine, 'users/alice/days/2026-12-04'), day('2026-12-04', { water: 250 }), { merge: true }));
  await assertSucceeds(getDocs(query(collection(mine, 'users/alice/days'), where('date', '>=', '2026-12-01'))));
  await assertFails(getDoc(doc(as('bob'), 'users/alice/trackers/t1')));
  await assertFails(getDocs(collection(as('bob'), 'users/alice/days')));
  await assertFails(setDoc(doc(as('bob'), 'users/alice/days/2026-12-04'), day('2026-12-04')));
  await assertFails(setDoc(doc(mine, 'users/alice/trackers/t2'), tracker({ type: 'script' })));
  await assertFails(setDoc(doc(mine, 'users/alice/trackers/t2'), tracker({ code: 'alert(1)' })));
  await assertFails(setDoc(doc(mine, 'users/alice/days/2026-12-05'), day('2026-12-04')));
  await assertFails(setDoc(doc(mine, 'users/alice/days/2026-12-05'), day('2026-12-05', { water: -1 })));
  await assertFails(setDoc(doc(mine, 'users/alice/days/2026-12-05'), day('2026-12-05', { admin: true })));
});

test('optional profile fields are validated', async () => {
  await seed('alice');
  const ref = doc(as('alice'), 'users/alice');
  const update = (fields) => updateDoc(ref, { ...fields, updatedAt: serverTimestamp() });
  await assertSucceeds(update({ goals: { steps: 9000, sleepMin: 450, protein: 60, workouts: 3 } }));
  await assertSucceeds(update({ avatar: { color: '#ff453a', photo: '' }, layout: [] }));
  await assertFails(update({ avatar: { color: 'x', photo: 'https://tracker.example/p.png' } }));
  await assertFails(update({ share: { water: 'yes' } }));
});

const CODE = 'ABCDEFGH2345';
const invite = (owner, extra = {}) => ({
  ownerUid: owner, createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + 86_400_000), ...extra,
});
const accept = (uid, owner, code = CODE) => {
  const db = as(uid);
  const batch = writeBatch(db);
  batch.set(doc(db, 'pairs', code), { members: [owner, uid], createdAt: serverTimestamp() });
  batch.delete(doc(db, 'invites', code));
  return batch.commit();
};
const connect = async () => {
  await assertSucceeds(setDoc(doc(as('alice'), 'invites', CODE), invite('alice')));
  await assertSucceeds(accept('bob', 'alice'));
};

test('invitations cannot be listed, forged, or removed by strangers', async () => {
  await assertSucceeds(setDoc(doc(as('alice'), 'invites', CODE), invite('alice')));
  await assertSucceeds(getDoc(doc(as('bob'), 'invites', CODE)));
  await assertFails(getDoc(doc(guest(), 'invites', CODE)));
  await assertFails(getDocs(collection(as('bob'), 'invites')));
  await assertSucceeds(getDocs(query(collection(as('alice'), 'invites'), where('ownerUid', '==', 'alice'))));
  await assertFails(deleteDoc(doc(as('bob'), 'invites', CODE)));
  await assertFails(setDoc(doc(as('bob'), 'invites', 'ZZZZZZZZ2345'), invite('alice')));
  await assertFails(setDoc(doc(as('bob'), 'invites', 'short'), invite('bob')));
  await assertFails(setDoc(doc(as('bob'), 'invites', 'ZZZZZZZZ2345'), invite('bob', { expiresAt: Timestamp.fromMillis(Date.now() + 30 * 86_400_000) })));
});

test('a pair needs a real, unused, unexpired invitation', async () => {
  await assertFails(setDoc(doc(as('bob'), 'pairs', CODE), { members: ['alice', 'bob'], createdAt: serverTimestamp() }));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'invites', CODE), { ownerUid: 'alice', expiresAt: Timestamp.fromMillis(Date.now() - 1000) }));
  await assertFails(accept('bob', 'alice'));
  // An invitation cannot be edited, so the owner removes the expired one before making another.
  await assertFails(setDoc(doc(as('alice'), 'invites', CODE), invite('alice')));
  await assertSucceeds(deleteDoc(doc(as('alice'), 'invites', CODE)));
  await assertSucceeds(setDoc(doc(as('alice'), 'invites', CODE), invite('alice')));
  await assertFails(accept('alice', 'alice'));
  await assertFails(accept('bob', 'carol'));
  // Keeping the invitation for re-use is refused.
  await assertFails(setDoc(doc(as('bob'), 'pairs', CODE), { members: ['alice', 'bob'], createdAt: serverTimestamp() }));
  await assertSucceeds(accept('bob', 'alice'));
  await assertFails(accept('carol', 'alice'));
});

test('only the two members see shared data, and each writes only their own', async () => {
  await connect();
  const member = { name: 'Asha', avatar: { color: '#ff453a', photo: '' }, updatedAt: serverTimestamp() };
  const shared = { date: '2026-12-04', water: 500, waterGoal: 2500, updatedAt: serverTimestamp() };
  const path = `pairs/${CODE}/members/alice`;
  await assertFails(setDoc(doc(as('alice'), `${path}/days/2026-12-04`), shared)); // no member card yet
  await assertSucceeds(setDoc(doc(as('alice'), path), member));
  await assertSucceeds(setDoc(doc(as('alice'), `${path}/days/2026-12-04`), shared));
  await assertSucceeds(getDoc(doc(as('bob'), `${path}/days/2026-12-04`)));
  await assertSucceeds(getDocs(query(collection(as('bob'), `${path}/days`), where('date', '>=', '2026-11-01'))));
  await assertSucceeds(getDocs(query(collection(as('bob'), 'pairs'), where('members', 'array-contains', 'bob'))));
  await assertFails(setDoc(doc(as('bob'), `${path}/days/2026-12-04`), shared));
  await assertFails(setDoc(doc(as('alice'), `${path}/days/2026-12-04`), { ...shared, note: 'private' }));
  await assertFails(getDoc(doc(as('carol'), `pairs/${CODE}`)));
  await assertFails(getDoc(doc(as('carol'), `${path}/days/2026-12-04`)));
  await assertFails(setDoc(doc(as('carol'), `pairs/${CODE}/members/carol`), member));
  await assertFails(deleteDoc(doc(as('carol'), `pairs/${CODE}`)));
  await assertFails(updateDoc(doc(as('bob'), `pairs/${CODE}`), { members: ['carol', 'bob'] }));
  // Connected partners still cannot read private records.
  await assertFails(getDoc(doc(as('bob'), 'users/alice')));
  await assertFails(getDocs(collection(as('bob'), 'users/alice/days')));
  // After disconnecting, access ends.
  await assertSucceeds(deleteDoc(doc(as('bob'), `pairs/${CODE}`)));
  await assertFails(getDoc(doc(as('bob'), `${path}/days/2026-12-04`)));
});
