import { Navigate, Outlet, Route, Routes } from 'react-router';
import { useAuth } from './auth/AuthProvider';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';

// These route guards are for navigation only. Data access is enforced by firestore.rules.
function SignedIn() {
  return useAuth().user ? <Outlet /> : <Navigate to="/login" replace />;
}

function SignedOut() {
  const { user, registering } = useAuth();
  return user && !registering ? <Navigate to="/" replace /> : <Outlet />;
}

export function App() {
  if (useAuth().initialising) {
    return <main className="centered" role="status">Loading…</main>;
  }
  return (
    <Routes>
      <Route element={<SignedIn />}>
        <Route path="/" element={<HomePage />} />
      </Route>
      <Route element={<SignedOut />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/reset" element={<ResetPasswordPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
