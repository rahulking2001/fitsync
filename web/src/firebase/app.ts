import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { firebaseConfig } from './config';

// Local testing only: `VITE_USE_EMULATORS=true` points the app at a throwaway project.
const useEmulators = import.meta.env.VITE_USE_EMULATORS === 'true';

const app = initializeApp(
  useEmulators ? { ...firebaseConfig, projectId: 'demo-fitsync' } : firebaseConfig,
);

// The session is stored on the device, so users stay signed in until they sign out.
// Only email/password is used, so no popup or redirect (OAuth) support is loaded.
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
});

export const db = getFirestore(app);

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
