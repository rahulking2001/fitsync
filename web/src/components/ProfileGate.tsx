import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { errorMessage } from '../auth/errors';
import { createProfile, DEFAULT_PREFERENCES, watchProfile, type NewProfile, type ProfileState } from '../auth/profile';
import { AppDataProvider } from '../data/AppData';
import { Brand } from './AuthLayout';
import { DeleteAccount } from './DeleteAccount';
import { PreferenceFields } from './PreferenceFields';
import { Shell } from './Shell';
import { onSubmit } from './ui';

/** Waits for the signed-in user's profile before showing the app. */
export function ProfileGate() {
  const { user, logOut, registrationError, deleting } = useAuth();
  const uid = user!.uid;
  const [state, setState] = useState<ProfileState & { uid?: string }>({ status: 'loading' });
  useEffect(() => {
    setState({ status: 'loading' });
    return watchProfile(uid, (next) => setState({ ...next, uid }));
  }, [uid]);

  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, []);

  const theme = state.status === 'ready' ? state.profile.preferences.theme : 'system';
  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    return () => { delete document.documentElement.dataset.theme; };
  }, [theme]);

  if (deleting) return <main className="centered" role="status">Deleting your account…</main>;
  // The uid check stops one account's data appearing for the next person who signs in.
  if (state.status === 'ready' && state.uid === uid) {
    return <AppDataProvider key={uid} uid={uid} profile={state.profile}><Shell unsaved={state.unsaved} /></AppDataProvider>;
  }
  return (
    <main className="setup">
      <header className="row between"><Brand /><button type="button" className="secondary" onClick={() => void logOut()}>Sign out</button></header>
      <p className="muted">Signed in as {user!.email}</p>
      {state.status === 'loading' && <p role="status">{slow ? 'Still trying to reach the database. Check your connection.' : 'Loading your profile…'}</p>}
      {state.status === 'error' && <p className="error" role="alert">Your profile could not be loaded. Reload the page to try again.</p>}
      {state.status === 'missing' && <CompleteProfile uid={uid} initialName={user!.displayName ?? ''} initialError={registrationError} />}
      {state.status === 'missing' && <DeleteAccount />}
    </main>
  );
}

function CompleteProfile({ uid, initialName, initialError }: { uid: string; initialName: string; initialError: unknown }) {
  const [profile, setProfile] = useState<NewProfile>({ displayName: initialName, preferences: DEFAULT_PREFERENCES });
  const [error, setError] = useState(initialError ? errorMessage(initialError) : '');
  return (
    <section className="card">
      <h2>Finish your profile</h2>
      <form onSubmit={onSubmit(() => { setError(''); createProfile(uid, profile).catch((e) => setError(errorMessage(e))); })}>
        <PreferenceFields value={profile} onChange={setProfile} />
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit">Save profile</button>
      </form>
    </section>
  );
}
