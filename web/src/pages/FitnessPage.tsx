import { ExternalLink } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Empty } from '../components/ui';
import { useApp } from '../data/AppData';
import exercises from '../data/exercises.json';
import { formatDate } from '../lib/dates';
import { records } from '../lib/logic';
import { WorkoutLog } from '../widgets/logs';
import { ExerciseProgress, GymWeek } from '../widgets/summaries';

export function FitnessPage() {
  const { days, today, needFrom } = useApp();
  // Records and history should cover everything, not only recent months.
  useEffect(() => needFrom('2000-01-01'), [needFrom]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const best = useMemo(() => records(days.values()), [days]);
  const history = [...days.keys()].sort().reverse().flatMap((d) => (days.get(d)?.workouts ?? []).map((w) => ({ d, w })));
  const [shown, setShown] = useState(10);
  const q = search.trim().toLowerCase();
  const found = exercises.filter((e) => (category === 'All' || e.category === category) && `${e.name} ${e.muscle} ${e.equipment}`.toLowerCase().includes(q));

  return (
    <>
      <header className="page-head"><h1>Fitness</h1></header>
      <div className="card-grid">
        <section className="card"><h2>Today</h2><WorkoutLog date={today} /></section>
        <section className="card"><h2>This week</h2><GymWeek date={today} /></section>
        <section className="card"><h2>Exercise history</h2><ExerciseProgress /></section>
        <section className="card">
          <h2>Personal records</h2>
          {best.size === 0 && <Empty>Records appear after you log sets.</Empty>}
          <ul className="list">{[...best].sort(([a], [b]) => a.localeCompare(b)).map(([name, r]) => <li key={name}><div className="grow"><strong>{name}</strong><small>{formatDate(r.date)}</small></div><b>{r.kg} kg × {r.reps}</b></li>)}</ul>
        </section>
      </div>
      <section className="card">
        <h2>Workout history</h2>
        {history.length === 0 && <Empty>No workouts yet.</Empty>}
        <ul className="list">
          {history.slice(0, shown).map(({ d, w }) => <li key={w.id}><div className="grow"><strong>{w.name}</strong><small>{formatDate(d)} · {w.exercises.length} exercises</small></div><small>{w.minutes} min</small></li>)}
        </ul>
        {history.length > shown && <button type="button" className="link" onClick={() => setShown(shown + 10)}>Show more</button>}
      </section>
      <section className="card">
        <h2>Exercise library</h2>
        <div className="inline">
          <input type="search" placeholder="Search by name, muscle or equipment" aria-label="Search exercises" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>{['All', ...new Set(exercises.map((e) => e.category))].map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        {found.length === 0 && <Empty>No exercise matches. You can still type any name when logging.</Empty>}
        <ul className="library">
          {found.map((e) => (
            <li key={e.name}>
              <details>
                <summary><strong>{e.name}</strong><small>{[e.muscle, e.equipment].filter(Boolean).join(' · ')}</small></summary>
                <p>{e.how}</p>
                {'video' in e && <a href={e.video as string} target="_blank" rel="noreferrer">Watch tutorial <ExternalLink size={14} /></a>}
              </details>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
