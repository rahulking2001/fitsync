import { ChevronRight, Dumbbell } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Avatar, Empty, Meter, Ring } from '../components/ui';
import { useApp } from '../data/AppData';
import { addDays, formatDate, range, weekStart } from '../lib/dates';
import { completion, formatDuration, hasActivity, records, totals } from '../lib/logic';

export function Progress({ date }: { date: string }) {
  const { trackers, days, profile, goals } = useApp();
  const day = days.get(date);
  const c = completion(trackers, date, day);
  const rows = [
    { label: 'Habits & tasks', value: c.done, max: c.total, text: `${c.done} of ${c.total}` },
    { label: 'Water', value: day?.water ?? 0, max: profile.preferences.waterGoalMl, text: `${((day?.water ?? 0) / 1000).toFixed(2)} L` },
    { label: 'Steps', value: day?.steps ?? 0, max: goals.steps, text: (day?.steps ?? 0).toLocaleString('en-IN') },
    { label: 'Sleep', value: day?.sleep?.min ?? 0, max: goals.sleepMin, text: day?.sleep ? formatDuration(day.sleep.min) : '–' },
  ].filter((r) => r.max > 0);
  const overall = rows.length ? rows.reduce((s, r) => s + Math.min(1, r.value / r.max), 0) / rows.length : 0;
  return (
    <div className="hero">
      <Ring value={overall} max={1} size={148} label="Today overall" />
      <ul className="bars">
        {rows.map((r) => <li key={r.label}><span>{r.label}</span><b>{r.text}</b><Meter value={r.value} max={r.max} /></li>)}
      </ul>
    </div>
  );
}

export function Protein({ date }: { date: string }) {
  const { days, goals } = useApp();
  const { protein } = totals(days.get(date));
  return (
    <>
      <p><b className="big">{protein}</b> g protein<small>{goals.protein ? `target ${goals.protein} g` : 'No target set'}</small></p>
      {goals.protein > 0 && <Meter value={protein} max={goals.protein} />}
    </>
  );
}

export function Calories({ date }: { date: string }) {
  const { days } = useApp();
  return <p><b className="big">{totals(days.get(date)).calories.toLocaleString('en-IN')}</b> kcal<small>Estimate from the foods you logged. Information only.</small></p>;
}

export function MealSummary({ date }: { date: string }) {
  const { days } = useApp();
  const foods = days.get(date)?.foods ?? [];
  const meals = [...new Set(foods.map((f) => f.meal))];
  if (!meals.length) return <Empty>No meals logged yet.</Empty>;
  return (
    <ul className="list">
      {meals.map((m) => {
        const items = foods.filter((f) => f.meal === m);
        return <li key={m}><div className="grow"><strong>{m}</strong><small>{items.map((f) => f.name).join(', ')}</small></div><small>{Math.round(items.reduce((s, f) => s + f.protein, 0))} g</small></li>;
      })}
    </ul>
  );
}

function workoutsBetween(days: Map<string, { workouts?: unknown[] }>, from: string, to: string) {
  return range(from, to).reduce((s, d) => s + (days.get(d)?.workouts?.length ?? 0), 0);
}

export function GymWeek({ date }: { date: string }) {
  const { days, goals } = useApp();
  const start = weekStart(date);
  const count = workoutsBetween(days, start, addDays(start, 6));
  return (
    <>
      <p><b className="big">{count}</b> workouts this week<small>{goals.workouts ? `target ${goals.workouts}` : 'No target set'}</small></p>
      <div className="week-dots">
        {range(start, addDays(start, 6)).map((d) => (
          <span key={d} className={days.get(d)?.workouts?.length ? 'on' : ''} title={formatDate(d)}><Dumbbell />{formatDate(d, { weekday: 'narrow' })}</span>
        ))}
      </div>
    </>
  );
}

export function ExerciseProgress() {
  const { days } = useApp();
  const best = useMemo(() => records(days.values()), [days]);
  const names = [...best.keys()].sort();
  const [chosen, setChosen] = useState('');
  const name = chosen || names[0];
  const history = useMemo(
    () => [...days.keys()].sort().flatMap((d) => {
      const sets = (days.get(d)?.workouts ?? []).flatMap((w) => w.exercises.filter((e) => e.name === name).flatMap((e) => e.sets));
      return sets.length ? [{ d, kg: Math.max(...sets.map((s) => s.kg)), reps: Math.max(...sets.map((s) => s.reps)) }] : [];
    }).slice(-8),
    [days, name],
  );
  if (!names.length) return <Empty>Log a workout with exercises to see progress.</Empty>;
  const weighted = history.some((h) => h.kg > 0);
  const top = Math.max(1, ...history.map((h) => (weighted ? h.kg : h.reps)));
  const pb = best.get(name)!;
  return (
    <>
      <select aria-label="Exercise" value={name} onChange={(e) => setChosen(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select>
      <div className="columns" role="img" aria-label={`Recent ${weighted ? 'top weight' : 'most reps'} for ${name}`}>
        {history.map((h) => <span key={h.d} title={`${formatDate(h.d)}: ${h.kg} kg, ${h.reps} reps`}><i style={{ height: `${((weighted ? h.kg : h.reps) / top) * 100}%` }} /><small>{formatDate(h.d, { day: 'numeric' })}</small></span>)}
      </div>
      <p className="muted">Best: {pb.kg} kg × {pb.reps} on {formatDate(pb.date)}</p>
    </>
  );
}

export function WeeklyGoals({ date }: { date: string }) {
  const { days, trackers, goals, profile } = useApp();
  const week = range(weekStart(date), date);
  const count = (test: (d: string) => boolean) => week.filter(test).length;
  const rows = [
    { label: 'Workouts', value: workoutsBetween(days, week[0], date), max: goals.workouts },
    { label: 'Water goal days', value: count((d) => (days.get(d)?.water ?? 0) >= profile.preferences.waterGoalMl), max: 7 },
    { label: 'Step goal days', value: count((d) => goals.steps > 0 && (days.get(d)?.steps ?? 0) >= goals.steps), max: goals.steps ? 7 : 0 },
    { label: 'All habits done', value: count((d) => { const c = completion(trackers, d, days.get(d)); return c.total > 0 && c.done === c.total; }), max: 7 },
  ].filter((r) => r.max > 0);
  return <ul className="bars">{rows.map((r) => <li key={r.label}><span>{r.label}</span><b>{r.value} of {r.max}</b><Meter value={r.value} max={r.max} /></li>)}</ul>;
}

export function Consistency({ date, length }: { date: string; length: 7 | 30 }) {
  const { days, trackers } = useApp();
  const list = range(addDays(date, -(length - 1)), date);
  const values = list.map((d) => completion(trackers, d, days.get(d)));
  const done = values.reduce((s, v) => s + v.done, 0);
  const total = values.reduce((s, v) => s + v.total, 0);
  return (
    <>
      <p><b className="big">{total ? Math.round((done / total) * 100) : 0}%</b> habits done<small>{list.filter((d) => hasActivity(days.get(d))).length} of {length} days with activity</small></p>
      <div className="columns" role="img" aria-label={`Daily completion for the last ${length} days`}>
        {list.map((d, i) => <span key={d} title={`${formatDate(d)}: ${values[i].percent}%`}><i style={{ height: `${values[i].percent}%` }} />{length === 7 && <small>{formatDate(d, { weekday: 'narrow' })}</small>}</span>)}
      </div>
    </>
  );
}

export function CalendarPreview({ date }: { date: string }) {
  const { days } = useApp();
  const start = addDays(weekStart(date), -7);
  return (
    <>
      <div className="mini-calendar">
        {range(start, addDays(start, 13)).map((d) => (
          <Link key={d} to={`/calendar?date=${d}`} className={`${hasActivity(days.get(d)) ? 'active' : ''} ${d === date ? 'today' : ''}`} aria-label={formatDate(d)}>{formatDate(d, { day: 'numeric' })}</Link>
        ))}
      </div>
      <Link to="/calendar" className="link">Open calendar<ChevronRight /></Link>
    </>
  );
}

export function PartnerGlance({ date }: { date: string }) {
  const { partner } = useApp();
  if (!partner) return <><Empty>Connect with one person to see each other's shared progress.</Empty><Link to="/together" className="link">Connect<ChevronRight /></Link></>;
  const day = partner.days.get(date);
  const items = day?.items ?? [];
  return (
    <>
      <div className="row">
        <Avatar name={partner.name} avatar={partner.avatar} />
        <div><strong>{partner.name}</strong><small>{day ? `${items.filter((i) => i.done).length} of ${items.filter((i) => !i.skip).length} shared habits done` : 'Nothing shared today'}</small></div>
      </div>
      <ul className="chips">
        {items.slice(0, 5).map((i, n) => <li key={n} className={`chip ${i.done ? 'on' : ''}`}>{i.done ? '✓ ' : ''}{i.name}</li>)}
        {day?.water !== undefined && <li className="chip">{day.water} ml water</li>}
        {day?.steps !== undefined && <li className="chip">{day.steps.toLocaleString('en-IN')} steps</li>}
        {day?.workouts?.map((w, n) => <li key={`w${n}`} className="chip on">{w.name}</li>)}
      </ul>
      <Link to="/together" className="link">See more<ChevronRight /></Link>
    </>
  );
}
