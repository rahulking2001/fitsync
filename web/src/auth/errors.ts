import { FirebaseError } from 'firebase/app';

const MESSAGES: Record<string, string> = {
  'auth/email-already-in-use': 'An account with this email already exists. Try signing in.',
  'auth/invalid-email': 'That email address is not valid.',
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/user-not-found': 'Incorrect email or password.',
  'auth/weak-password': 'Choose a stronger password (at least 8 characters).',
  'auth/password-does-not-meet-requirements': 'This password does not meet the requirements.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'Network problem. Check your connection and try again.',
  'auth/operation-not-allowed': 'Email/password sign-in is not enabled in the Firebase console.',
  'auth/configuration-not-found': 'Firebase Authentication has not been set up for this project yet.',
  unavailable: 'The database could not be reached. Your account was not deleted. Try again.',
  'permission-denied': 'The database refused the request. Check that the Firestore rules are published.',
};

export function errorMessage(error: unknown): string {
  if (error instanceof FirebaseError && MESSAGES[error.code]) return MESSAGES[error.code];
  return 'Something went wrong. Please try again.';
}
