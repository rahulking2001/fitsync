import { FirebaseError } from 'firebase/app';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { errorMessage } from '../auth/errors';
import { AuthLayout } from '../components/AuthLayout';

export function ResetPasswordPage() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await resetPassword(email.trim());
      setSent(true);
    } catch (caught) {
      // Do not reveal whether an address has an account.
      if (caught instanceof FirebaseError && caught.code === 'auth/user-not-found') setSent(true);
      else setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Reset your password">
      {sent ? (
        <p role="status">If an account exists for that address, a reset link is on its way. Check your spam folder too.</p>
      ) : (
        <form onSubmit={submit}>
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
      )}
      <p className="muted"><Link to="/login">Back to sign in</Link></p>
    </AuthLayout>
  );
}
