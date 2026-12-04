// Every database write goes through this file, so paths and shapes stay in one place.
import {
  arrayRemove, arrayUnion, collection, deleteDoc, doc, getDocs, increment, query, serverTimestamp,
  setDoc, Timestamp, updateDoc, where, writeBatch, type DocumentReference,
} from 'firebase/firestore';
import { db } from '../firebase/app';
import type { Day, Food, Profile, SharedDay, Tracker, TrackerInput, Workout, Avatar } from '../lib/model';

export const userRef = (uid: string) => doc(db, 'users', uid);
export const trackersRef = (uid: string) => collection(db, 'users', uid, 'trackers');
export const daysRef = (uid: string) => collection(db, 'users', uid, 'days');
export const pairsQuery = (uid: string) => query(collection(db, 'pairs'), where('members', 'array-contains', uid));
export const memberRef = (pair: string, uid: string) => doc(db, 'pairs', pair, 'members', uid);
export const sharedDaysRef = (pair: string, uid: string) => collection(db, 'pairs', pair, 'members', uid, 'days');

export const updateProfileFields = (uid: string, fields: Partial<Profile>) =>
  updateDoc(userRef(uid), { ...fields, updatedAt: serverTimestamp() });

export const newId = () => doc(collection(db, 'ids')).id;

export function saveTracker(uid: string, data: TrackerInput, id = newId()) {
  const { id: _ignored, ...clean } = data as Tracker;
  return setDoc(doc(trackersRef(uid), id), clean);
}
export const removeTracker = (uid: string, id: string) => deleteDoc(doc(trackersRef(uid), id));

// One document per date: the date is the ID, so a day can never be duplicated.
// Merging writes only the named fields, so two devices do not overwrite each other.
function writeDay(uid: string, date: string, fields: Record<string, unknown>) {
  return setDoc(doc(daysRef(uid), date), { ...fields, date, updatedAt: serverTimestamp() }, { merge: true });
}

export const setEntry = (uid: string, date: string, tracker: string, entry: { v?: number; skip?: boolean }) =>
  writeDay(uid, date, { entries: { [tracker]: entry } });
export const addWater = (uid: string, date: string, ml: number) => writeDay(uid, date, { water: increment(ml) });
export const setDayFields = (uid: string, date: string, fields: Pick<Day, 'water' | 'steps' | 'sleep' | 'note'>) =>
  writeDay(uid, date, fields);
export const addFood = (uid: string, date: string, food: Food) => writeDay(uid, date, { foods: arrayUnion(food) });
export const removeFood = (uid: string, date: string, food: Food) => writeDay(uid, date, { foods: arrayRemove(food) });
export const addWorkout = (uid: string, date: string, w: Workout) => writeDay(uid, date, { workouts: arrayUnion(w) });
export const removeWorkout = (uid: string, date: string, w: Workout) => writeDay(uid, date, { workouts: arrayRemove(w) });

/* ---------- Two-person connection ---------- */

// No 0/O or 1/I. 32^12 possible codes, from the browser's secure random generator.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => ALPHABET[n % 32]).join('');
export const cleanCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const invitesQuery = (uid: string) => query(collection(db, 'invites'), where('ownerUid', '==', uid));

export async function createInvite(uid: string) {
  const code = newCode();
  await setDoc(doc(db, 'invites', code), {
    ownerUid: uid,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86_400_000 - 60_000),
  });
  return code;
}
export const cancelInvite = (code: string) => deleteDoc(doc(db, 'invites', code));

/** Creating the pair and using up the invitation happen together or not at all. */
export async function acceptInvite(uid: string, ownerUid: string, code: string) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'pairs', code), { members: [ownerUid, uid], createdAt: serverTimestamp() });
  batch.delete(doc(db, 'invites', code));
  await batch.commit();
}

export const saveMember = (pair: string, uid: string, name: string, avatar: Avatar) =>
  setDoc(memberRef(pair, uid), { name, avatar, updatedAt: serverTimestamp() });
export const saveSharedDay = (pair: string, uid: string, day: SharedDay) =>
  setDoc(doc(sharedDaysRef(pair, uid), day.date), { ...day, updatedAt: serverTimestamp() });
export const removeSharedDay = (pair: string, uid: string, date: string) => deleteDoc(doc(sharedDaysRef(pair, uid), date));

async function deleteAll(refs: DocumentReference[]) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

/** Removes the shared copies of both people, then the connection itself. */
export async function disconnect(pair: string, members: string[]) {
  // Member cards go first: without one, the rules refuse any further shared copies.
  await deleteAll(members.map((uid) => memberRef(pair, uid)));
  const refs: DocumentReference[] = [];
  for (const uid of members) (await getDocs(sharedDaysRef(pair, uid))).forEach((d) => refs.push(d.ref));
  await deleteAll(refs);
  await deleteDoc(doc(db, 'pairs', pair));
}

/** Everything belonging to one user except the profile, which is removed afterwards. */
export async function deleteUserData(uid: string) {
  const pairs = await getDocs(pairsQuery(uid));
  for (const p of pairs.docs) await disconnect(p.id, p.data().members as string[]);
  const refs: DocumentReference[] = [];
  for (const source of [invitesQuery(uid), trackersRef(uid), daysRef(uid)])
    (await getDocs(source)).forEach((d) => refs.push(d.ref));
  await deleteAll(refs);
}
