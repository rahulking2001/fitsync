import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { deleteUserData } from '../data/store';
import { auth } from '../firebase/app';
import { createProfile, deleteProfile, waitForSave, type NewProfile } from './profile';

interface AuthContextValue {
  user: User | null;
  /** True until Firebase has restored (or ruled out) a saved session. */
  initialising: boolean;
  /** True while a new account's profile is being saved. */
  registering: boolean;
  /** Set if the account was created but its profile could not be saved. */
  registrationError: unknown;
  register: (email: string, password: string, profile: NewProfile) => Promise<void>;
  logIn: (email: string, password: string) => Promise<void>;
  logOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  /** True while the account is being removed. */
  deleting: boolean;
  /** Why the last deletion stopped part way, if it did. */
  deletionError: unknown;
  /** Permanently removes the signed-in user's own data and login. */
  deleteAccount: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initialising, setInitialising] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [registrationError, setRegistrationError] = useState<unknown>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletionError, setDeletionError] = useState<unknown>(null);

  useEffect(
    () =>
      onAuthStateChanged(auth, (next) => {
        setUser(next);
        setInitialising(false);
      }),
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      initialising,
      registering,
      registrationError,
      deleting,
      deletionError,
      async register(email, password, profile) {
        setRegistrationError(null);
        setRegistering(true);
        try {
          // Firebase Authentication stores the password; it never reaches Firestore.
          const { user: created } = await createUserWithEmailAndPassword(auth, email, password);
          try {
            await updateProfile(created, { displayName: profile.displayName.trim() });
            await waitForSave(createProfile(created.uid, profile));
          } catch (error) {
            // The account exists now, so the home screen offers to finish the profile.
            setRegistrationError(error);
          }
        } finally {
          setRegistering(false);
        }
      },
      async logIn(email, password) {
        await signInWithEmailAndPassword(auth, email, password);
      },
      async logOut() {
        setRegistrationError(null);
        setDeletionError(null);
        await signOut(auth);
      },
      resetPassword: (email) => sendPasswordResetEmail(auth, email),
      async deleteAccount(password) {
        const current = auth.currentUser;
        if (!current?.email) throw new Error('Not signed in');
        // Proves it is really the account owner before anything is removed.
        await reauthenticateWithCredential(current, EmailAuthProvider.credential(current.email, password));
        await current.getIdToken(true);
        setDeletionError(null);
        setDeleting(true);
        try {
          // Data first: once the login is gone, the rules would not allow removing it.
          await deleteUserData(current.uid);
          await deleteProfile(current.uid);
          await deleteUser(current);
        } catch (error) {
          setDeletionError(error);
          throw error;
        } finally {
          setDeleting(false);
        }
      },
    }),
    [user, initialising, registering, registrationError, deleting, deletionError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
