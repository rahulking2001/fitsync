import { LogOut } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { errorMessage } from '../auth/errors';
import { createProfile, DEFAULT_PREFERENCES, watchProfile, type NewProfile, type ProfileState } from '../auth/profile';
import { Brand } from '../components/AuthLayout';
import { DeleteAccount } from '../components/DeleteAccount';
import { PreferenceFields } from '../components/PreferenceFields';

const THEME_LABELS = { system: 'Match my device', light: 'Light', dark: 'Dark' };

export function HomePage() {
  const { user, logOut, registrationError } = useAuth();
  const [state, setState] = useState<ProfileState>({ status: 'loading' });
  const uid = user!.uid;

  useEffect(() => watchProfile(uid, setState), [uid]);

  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, []);

  const theme = state.status === 'ready' ? state.profile.preferences.theme : 'system';
  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  return (
    <>
      <header className="topbar">
        <Brand />
        <button type="button" className="secondary" onClick={() => void logOut()}>
          <LogOut aria-hidden="true" /> Sign out
        </button>
      </header>
      <main className="page">
        <p className="muted">Signed in as {user!.email}</p>
        {state.status === 'loading' && (
          <p role="status">
            {slow
              ? 'Still trying to reach the database. Check your connection, and that the Firestore database has been created.'
              : 'Loading your profile…'}
          </p>
        )}
        {state.status === 'error' && (
          <p className="error" role="alert">Your profile could not be loaded. Check that the Firestore rules are published, then reload.</p>
        )}
        {state.status === 'missing' && (
          <CompleteProfile uid={uid} initialName={user!.displayName ?? ''} initialError={registrationError} />
        )}
        {state.status === 'ready' && (
          <>
            <h1>Hello, {state.profile.displayName}</h1>
            {state.unsaved && <p role="status">Not saved to the server yet. Keep this page open.</p>}
            <section className="card">
              <h2>Your preferences</h2>
              <dl>
                <dt>Daily water goal</dt>
                <dd>{state.profile.preferences.waterGoalMl.toLocaleString('en-IN')} ml</dd>
                <dt>Appearance</dt>
                <dd>{THEME_LABELS[state.profile.preferences.theme]}</dd>
              </dl>
              <p className="muted">Your account is ready. The widget dashboard arrives in a later stage.</p>
            </section>
          </>
        )}
        <DeleteAccount />
      </main>
    </>
  );
}

function CompleteProfile({ uid, initialName, initialError }: { uid: string; initialName: string; initialError: unknown }) {
  const [profile, setProfile] = useState<NewProfile>({ displayName: initialName, preferences: DEFAULT_PREFERENCES });
  const [error, setError] = useState(initialError ? errorMessage(initialError) : '');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      await createProfile(uid, profile);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <section className="card">
      <h2>Finish your profile</h2>
      <form onSubmit={submit}>
        <PreferenceFields value={profile} onChange={setProfile} />
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit">Save profile</button>
      </form>
    </section>
  );
}
