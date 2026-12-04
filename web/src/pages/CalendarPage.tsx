import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useApp } from '../data/AppData';
import { addDays, addMonths, formatDate, range, weekStart } from '../lib/dates';
import { completion, hasActivity } from '../lib/logic';
import { FoodLog, Notes, SleepLog, Steps, Water, WorkoutLog } from '../widgets/logs';
import { HabitList, TaskList } from '../widgets/registry';
import { Calories, Protein } from '../widgets/summaries';

export function CalendarPage() {
  const { days, trackers, today, needFrom } = useApp();
  const [params, setParams] = useSearchParams();
  const asked = params.get('date');
  const selected = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : today;
  const [view, setView] = useState<'month' | 'week'>('month');
  const select = (date: string) => setParams({ date }, { replace: true });

  const month = selected.slice(0, 7);
  const first = view === 'month' ? weekStart(`${month}-01`) : weekStart(selected);
  const last = view === 'month' ? addDays(weekStart(addDays(`${addMonths(month, 1)}-01`, -1)), 6) : addDays(first, 6);
  useEffect(() => needFrom(first), [first, needFrom]);
  const move = (n: number) => select(view === 'month' ? `${addMonths(month, n)}-01` : addDays(selected, 7 * n));

  return (
    <>
      <header className="page-head">
        <h1>Calendar</h1>
        <div className="tabs" role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>Month</button>
          <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}>Week</button>
        </div>
      </header>
      <section className="card">
        <div className="row between">
          <button type="button" className="icon" aria-label="Previous" onClick={() => move(-1)}><ChevronLeft /></button>
          <h2>{view === 'month' ? formatDate(`${month}-01`, { month: 'long', year: 'numeric' }) : `${formatDate(first)} – ${formatDate(last)}`}</h2>
          <button type="button" className="icon" aria-label="Next" onClick={() => move(1)}><ChevronRight /></button>
        </div>
        <div className="calendar">
          {range(weekStart(selected), addDays(weekStart(selected), 6)).map((d) => <span key={d} className="head">{formatDate(d, { weekday: 'short' })}</span>)}
          {range(first, last).map((d) => {
            const c = completion(trackers, d, days.get(d));
            const active = hasActivity(days.get(d));
            return (
              <button type="button" key={d} data-date={d} onClick={() => select(d)}
                className={`${d === selected ? 'selected' : ''} ${d === today ? 'today' : ''} ${view === 'month' && !d.startsWith(month) ? 'outside' : ''}`}
                aria-pressed={d === selected} aria-label={`${formatDate(d)}${active ? ', has activity' : ''}`}>
                {formatDate(d, { day: 'numeric' })}
                <i className={active ? (c.total && c.done === c.total ? 'full' : 'some') : ''} />
              </button>
            );
          })}
        </div>
        {selected !== today && <button type="button" className="link" onClick={() => select(today)}>Back to today</button>}
      </section>

      <h2 className="day-title">{formatDate(selected, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
      {selected > today ? <p className="muted">This date is in the future. Scheduled items will be ready to log on the day.</p> : (
        // key: switching date resets every form, so one day's values never show on another.
        <div className="card-grid" key={selected}>
          <section className="card"><h2>Habits & trackers</h2><HabitList date={selected} /></section>
          <section className="card"><h2>Tasks</h2><TaskList date={selected} /></section>
          <section className="card"><h2>Water</h2><Water date={selected} /></section>
          <section className="card"><h2>Steps</h2><Steps date={selected} /></section>
          <section className="card"><h2>Sleep</h2><SleepLog date={selected} /></section>
          <section className="card"><h2>Workouts</h2><WorkoutLog date={selected} /></section>
          <section className="card"><h2>Food</h2><FoodLog date={selected} /><Protein date={selected} /><Calories date={selected} /></section>
          <section className="card"><h2>Notes</h2><Notes date={selected} /></section>
        </div>
      )}
    </>
  );
}
