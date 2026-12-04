import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Empty } from '../components/ui';
import { SHARE_DAYS, useApp } from '../data/AppData';
import { addDays, formatDate, range, weekStart } from '../lib/dates';
import { completion, isDone, isDue, totals } from '../lib/logic';
import type { Day, SharedDay } from '../lib/model';

type Mode = 'daily' | 'weekly' | 'monthly';
const SPAN: Record<Mode, number> = { daily: 14, weekly: 7 * 12, monthly: 365 };

interface Series { key: string; title: string; unit: string; how: 'sum' | 'average'; mine: (date: string) => number | undefined; theirs?: (d?: SharedDay) => number | undefined }

export function ProgressPage() {
  const { days, trackers, today, partner, needFrom } = useApp();
  const [mode, setMode] = useState<Mode>('daily');
  const [together, setTogether] = useState(false);
  const [exercise, setExercise] = useState('');
  const from = addDays(today, -(SPAN[mode] - 1));
  useEffect(() => needFrom(from), [from, needFrom]);

  const dates = range(from, today);
  const bucket = (d: string) => (mode === 'daily' ? d : mode === 'weekly' ? weekStart(d) : d.slice(0, 7));
  const label = (b: string) => (mode === 'monthly' ? formatDate(`${b}-01`, { month: 'short' }) : formatDate(b, { day: 'numeric', month: 'short' }));
  const day = (d: string): Day | undefined => days.get(d);
  const names = [...new Set([...days.values()].flatMap((d) => d.workouts ?? []).flatMap((w) => w.exercises.map((e) => e.name)))].sort();
  const lift = exercise || names[0];

  const series: Series[] = [
    {
      key: 'habits', title: 'Habit consistency', unit: '% done', how: 'average',
      mine: (d) => { const c = completion(trackers, d, day(d)); return c.total ? c.percent : undefined; },
      theirs: (s) => { const items = (s?.items ?? []).filter((i) => !i.skip); return items.length ? Math.round((items.filter((i) => i.done).length / items.length) * 100) : undefined; },
    },
    { key: 'workouts', title: 'Workout frequency', unit: 'workouts', how: 'sum', mine: (d) => day(d)?.workouts?.length, theirs: (s) => s?.workouts?.length },
    { key: 'water', title: 'Water', unit: 'ml', how: 'average', mine: (d) => day(d)?.water, theirs: (s) => s?.water },
    { key: 'sleep', title: 'Sleep', unit: 'hours', how: 'average', mine: (d) => day(d)?.sleep ? +(day(d)!.sleep!.min / 60).toFixed(1) : undefined, theirs: (s) => (s?.sleepMin !== undefined ? +(s.sleepMin / 60).toFixed(1) : undefined) },
    { key: 'steps', title: 'Steps', unit: 'steps', how: 'average', mine: (d) => day(d)?.steps, theirs: (s) => s?.steps },
    { key: 'protein', title: 'Protein', unit: 'g', how: 'average', mine: (d) => (day(d)?.foods?.length ? totals(day(d)).protein : undefined), theirs: (s) => s?.protein },
    { key: 'calories', title: 'Calories (information only)', unit: 'kcal', how: 'average', mine: (d) => totals(day(d)).calories || undefined, theirs: (s) => s?.calories || undefined },
    ...(lift ? [{
      key: 'lift', title: 'Exercise progress', unit: 'kg, heaviest set', how: 'average' as const,
      mine: (d: string) => {
        const kg = (day(d)?.workouts ?? []).flatMap((w) => w.exercises.filter((e) => e.name === lift).flatMap((e) => e.sets.map((s) => s.kg)));
        return kg.length ? Math.max(...kg) : undefined;
      },
    }] : []),
    ...trackers.filter((t) => t.status !== 'archived' && t.kind !== 'task').map((t): Series => ({
      key: t.id, title: t.name,
      unit: t.type === 'check' ? 'times done' : t.type === 'duration' ? 'minutes' : t.type === 'rating' ? 'rating' : t.unit || 'value',
      how: t.type === 'check' ? 'sum' : 'average',
      mine: (d) => {
        const entry = day(d)?.entries?.[t.id];
        if (t.type === 'check') return isDone(t, entry) ? 1 : isDue(t, d) ? 0 : undefined;
        return entry && !entry.skip ? entry.v : undefined;
      },
    })),
  ];

  const shared = together && partner;
  const buckets = [...new Set(dates.map(bucket))];
  const combine = (list: (number | undefined)[], how: Series['how']) => {
    const known = list.filter((v): v is number => v !== undefined);
    if (!known.length) return null;
    const sum = known.reduce((a, b) => a + b, 0);
    return Math.round((how === 'sum' ? sum : sum / known.length) * 10) / 10;
  };

  return (
    <>
      <header className="page-head">
        <h1>Progress</h1>
        <div className="chips">
          <div className="tabs" role="group" aria-label="Period">
            {(['daily', 'weekly', 'monthly'] as const).map((m) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m[0].toUpperCase() + m.slice(1)}</button>)}
          </div>
          {partner && (
            <div className="tabs" role="group" aria-label="Who">
              <button type="button" aria-pressed={!together} onClick={() => setTogether(false)}>Just me</button>
              <button type="button" aria-pressed={together} onClick={() => setTogether(true)}>Together</button>
            </div>
          )}
        </div>
      </header>
      {shared && <p className="muted">{partner.name}'s bars cover only what they share, for the last {SHARE_DAYS} days.</p>}
      <div className="chart-grid">
        {series.filter((s) => !shared || s.theirs).map((s) => {
          const data = buckets.map((b) => {
            const inBucket = dates.filter((d) => bucket(d) === b);
            return {
              name: label(b),
              You: combine(inBucket.map(s.mine), s.how),
              ...(shared ? { [partner.name]: combine(inBucket.map((d) => s.theirs!(partner.days.get(d))), s.how) } : {}),
            };
          });
          const empty = data.every((row) => Object.entries(row).every(([k, v]) => k === 'name' || v === null));
          return (
            <section className="card" key={s.key} data-chart={s.title}>
              <h2>{s.title}</h2>
              <p className="muted">{s.unit}{mode !== 'daily' && s.how === 'average' ? ', average of logged days' : ''}</p>
              {s.key === 'lift' && <select aria-label="Exercise" value={lift} onChange={(e) => setExercise(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select>}
              {empty ? <Empty>No data in this period.</Empty> : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={data} margin={{ left: -12, right: 4, top: 8 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                    <YAxis allowDecimals={s.how !== 'sum'} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                    <Tooltip cursor={{ fill: 'var(--border)', opacity: 0.4 }} contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }} />
                    {shared && <Legend />}
                    <Bar dataKey="You" fill="var(--accent)" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                    {shared && <Bar dataKey={partner.name} fill="var(--accent-2)" radius={[5, 5, 0, 0]} isAnimationActive={false} />}
                  </BarChart>
                </ResponsiveContainer>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
