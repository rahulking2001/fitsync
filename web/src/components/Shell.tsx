import { Apple, BarChart3, CalendarDays, Dumbbell, Home, ListChecks, Menu, Moon, Settings, Sun, Users, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { NavLink, Route, Routes, useLocation, Navigate } from 'react-router';
import { useApp } from '../data/AppData';
import { updateProfileFields } from '../data/store';
import { CalendarPage } from '../pages/CalendarPage';
import { FitnessPage } from '../pages/FitnessPage';
import { HabitsPage } from '../pages/HabitsPage';
import { HomePage } from '../pages/HomePage';
import { NutritionPage } from '../pages/NutritionPage';
import { SettingsPage } from '../pages/SettingsPage';
import { TogetherPage } from '../pages/TogetherPage';
import { Brand } from './AuthLayout';
import { Avatar, Modal } from './ui';

// Charts are the heaviest part, so they load only when the Progress page is opened.
const ProgressPage = lazy(() => import('../pages/ProgressPage').then((m) => ({ default: m.ProgressPage })));

const LINKS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/progress', label: 'Progress', icon: BarChart3 },
  { to: '/together', label: 'Together', icon: Users },
  { to: '/habits', label: 'Habits', icon: ListChecks },
  { to: '/fitness', label: 'Fitness', icon: Dumbbell },
  { to: '/nutrition', label: 'Nutrition', icon: Apple },
  { to: '/settings', label: 'Settings', icon: Settings },
];
const PRIMARY = 4;

export function Shell({ unsaved }: { unsaved: boolean }) {
  const { uid, profile, avatar, run, notice, setNotice } = useApp();
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  // Every save is briefly unconfirmed, so only mention it when it lasts.
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!unsaved) return setStuck(false);
    const timer = setTimeout(() => setStuck(true), 4000);
    return () => clearTimeout(timer);
  }, [unsaved]);
  useEffect(() => { setMore(false); window.scrollTo(0, 0); }, [pathname]);
  const dark = profile.preferences.theme === 'dark' || (profile.preferences.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const link = ({ to, label, icon: Icon }: (typeof LINKS)[number]) => (
    <NavLink key={to} to={to} end={to === '/'}><Icon aria-hidden="true" /><span>{label}</span></NavLink>
  );
  return (
    <div className="app">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Main">{LINKS.map(link)}</nav>
        <button type="button" className="secondary" onClick={() => run(updateProfileFields(uid, { preferences: { ...profile.preferences, theme: dark ? 'light' : 'dark' } }))}>
          {dark ? <Sun /> : <Moon />}{dark ? 'Light mode' : 'Dark mode'}
        </button>
        <NavLink to="/settings" className="me"><Avatar name={profile.displayName} avatar={avatar} />{profile.displayName}</NavLink>
      </aside>
      <main className="content">
        {notice && <div className="toast" role="status">{notice}<button type="button" className="bare" aria-label="Dismiss" onClick={() => setNotice('')}><X /></button></div>}
        {stuck && <p className="toast" role="status">Not saved to the server yet. Keep this page open.</p>}
        <Suspense fallback={<p role="status">Loading…</p>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/together" element={<TogetherPage />} />
            <Route path="/habits" element={<HabitsPage />} />
            <Route path="/fitness" element={<FitnessPage />} />
            <Route path="/nutrition" element={<NutritionPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <nav className="bottom-nav" aria-label="Main">
        {LINKS.slice(0, PRIMARY).map(link)}
        <button type="button" onClick={() => setMore(true)}><Menu aria-hidden="true" /><span>More</span></button>
      </nav>
      {more && <Modal title="More" onClose={() => setMore(false)}><nav className="more-nav">{LINKS.slice(PRIMARY).map(link)}</nav></Modal>}
    </div>
  );
}
