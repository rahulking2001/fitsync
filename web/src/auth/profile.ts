import { FirebaseError } from 'firebase/app';
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/app';

export type Theme = 'system' | 'light' | 'dark';

export interface Preferences {
  theme: Theme;
  waterGoalMl: number;
}

export interface NewProfile {
  displayName: string;
  preferences: Preferences;
}

export const DEFAULT_PREFERENCES: Preferences = { theme: 'system', waterGoalMl: 2500 };
export const TIMEZONE = 'Asia/Kolkata';

export type ProfileState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; profile: NewProfile; unsaved: boolean }
  | { status: 'error' };

const profileRef = (uid: string) => doc(db, 'users', uid);

/** Field names here must match the validation in firestore.rules. */
export function createProfile(uid: string, { displayName, preferences }: NewProfile) {
  return setDoc(profileRef(uid), {
    displayName: displayName.trim(),
    preferences,
    timezone: TIMEZONE,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Resolves only once the server has confirmed the deletion, so the login is never
 * removed while the profile is still stored.
 */
export function deleteProfile(uid: string, ms = 15_000) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new FirebaseError('unavailable', 'Timed out')), ms);
    deleteDoc(profileRef(uid)).then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * Firestore keeps retrying while it cannot reach the database, so a save may never
 * settle. Stop waiting after a while so the screen does not hang.
 */
export function waitForSave(save: Promise<void>, ms = 10_000) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    save.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Live subscription to the signed-in user's profile. Returns the unsubscribe function. */
export function watchProfile(uid: string, onChange: (state: ProfileState) => void) {
  return onSnapshot(
    profileRef(uid),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.exists()) {
        onChange({
          status: 'ready',
          profile: snapshot.data() as NewProfile,
          unsaved: snapshot.metadata.hasPendingWrites,
        });
      } else if (!snapshot.metadata.fromCache) {
        // Only the server can confirm that a profile really does not exist.
        onChange({ status: 'missing' });
      }
    },
    () => onChange({ status: 'error' }),
  );
}
