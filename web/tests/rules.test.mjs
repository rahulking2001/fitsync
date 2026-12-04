// Runs against the Firestore emulator: `npm run test:rules` (needs Java 21+).
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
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
  for (const path of ['groups/g1', 'invitations/i1', 'users/alice/habits/h1']) {
    await assertFails(setDoc(doc(as('alice'), path), { a: 1 }));
    await assertFails(getDoc(doc(as('alice'), path)));
  }
});
