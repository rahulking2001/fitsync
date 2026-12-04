import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { errorMessage } from '../auth/errors';

export function DeleteAccount() {
  const { deleteAccount } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await deleteAccount(password);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <details className="card danger">
      <summary>Delete account</summary>
      <p>This permanently removes your profile and login. It cannot be undone.</p>
      <form onSubmit={submit}>
        <label>
          Enter your password to confirm
          <input name="deletePassword" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Deleting…' : 'Delete my account'}</button>
      </form>
    </details>
  );
}
