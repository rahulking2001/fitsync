// Water, steps, sleep, notes, food and workout loggers. Each works for any date,
// so the home screen and the calendar use the same components.
import { Minus, Play, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Empty, Meter, Modal, onSubmit, Ring } from '../components/ui';
import { useApp } from '../data/AppData';
import { addFood, addWater, addWorkout, newId, removeFood, removeWorkout, setDayFields } from '../data/store';
import exercises from '../data/exercises.json';
import foodList from '../data/foods.json';
import { timeNow } from '../lib/dates';
import { formatDuration, sleepMinutes, totals } from '../lib/logic';
import { DEFAULT_MEALS, type ExerciseEntry, type Food } from '../lib/model';

export interface DateProps { date: string }

export function Water({ date }: DateProps) {
  const { uid, days, profile, run } = useApp();
  const ml = days.get(date)?.water ?? 0;
  const goal = profile.preferences.waterGoalMl;
  const add = (n: number) => {
    const next = Math.max(0, Math.min(20000, ml + n));
    // increment() keeps quick taps from two devices from overwriting each other.
    run(ml + n < 0 || ml + n > 20000 ? setDayFields(uid, date, { water: next }) : addWater(uid, date, n));
  };
  return (
    <>
      <div className="stat-row">
        <Ring value={ml} max={goal} label="Water" />
        <p><b className="big" data-testid="water-total">{ml.toLocaleString('en-IN')}</b> ml<small>of {goal.toLocaleString('en-IN')} ml</small></p>
      </div>
      <div className="chips">
        <button type="button" className="chip" onClick={() => add(250)}><Plus />250 ml</button>
        <button type="button" className="chip" onClick={() => add(500)}><Plus />500 ml</button>
        <button type="button" className="chip" aria-label="Remove 250 ml" disabled={!ml} onClick={() => add(-250)}><Minus />250 ml</button>
      </div>
      <form className="inline" onSubmit={onSubmit((v, form) => { add(Math.round(Number(v.ml))); form.reset(); })}>
        <input name="ml" type="number" min="1" max="5000" required placeholder="Custom ml" aria-label="Custom water amount in ml" />
        <button type="submit" className="small">Add</button>
      </form>
    </>
  );
}

export function Steps({ date }: DateProps) {
  const { uid, days, goals, run } = useApp();
  const steps = days.get(date)?.steps;
  return (
    <>
      <p><b className="big">{(steps ?? 0).toLocaleString('en-IN')}</b> steps<small>goal {goals.steps.toLocaleString('en-IN')}</small></p>
      <Meter value={steps ?? 0} max={goals.steps} />
      <form className="inline" key={`${date}-${steps}`} onSubmit={onSubmit((v) => run(setDayFields(uid, date, { steps: Math.round(Number(v.steps)) })))}>
        <input name="steps" type="number" min="0" max="200000" required defaultValue={steps ?? ''} placeholder="Step count" aria-label="Step count" />
        <button type="submit" className="small">Save</button>
      </form>
    </>
  );
}

export function SleepLog({ date }: DateProps) {
  const { uid, days, goals, run } = useApp();
  const sleep = days.get(date)?.sleep;
  return (
    <>
      <p><b className="big" data-testid="sleep-total">{sleep ? formatDuration(sleep.min) : '–'}</b><small>night ending this day · goal {formatDuration(goals.sleepMin)}</small></p>
      <Meter value={sleep?.min ?? 0} max={goals.sleepMin} />
      <form className="grid-form" key={`${date}-${sleep?.bed}-${sleep?.wake}-${sleep?.quality}`} onSubmit={onSubmit((v) => run(setDayFields(uid, date, { sleep: { bed: v.bed, wake: v.wake, min: sleepMinutes(v.bed, v.wake), quality: Number(v.quality) } })))}>
        <label>Slept at<input name="bed" type="time" required defaultValue={sleep?.bed ?? '23:00'} /></label>
        <label>Woke at<input name="wake" type="time" required defaultValue={sleep?.wake ?? '07:00'} /></label>
        <label>Quality
          <select name="quality" defaultValue={sleep?.quality ?? 0}>
            <option value="0">Not rated</option>
            {['Poor', 'Fair', 'Okay', 'Good', 'Great'].map((q, i) => <option key={q} value={i + 1}>{q}</option>)}
          </select>
        </label>
        <button type="submit" className="small">Save sleep</button>
      </form>
      {sleep && <button type="button" className="link" onClick={() => run(setDayFields(uid, date, { sleep: null }))}>Clear</button>}
    </>
  );
}

export function Notes({ date }: DateProps) {
  const { uid, days, run } = useApp();
  const note = days.get(date)?.note ?? '';
  return (
    <form key={`${date}-${note}`} onSubmit={onSubmit((v) => run(setDayFields(uid, date, { note: v.note })))}>
      <textarea name="note" rows={4} maxLength={4000} defaultValue={note} placeholder="How was the day? Only you can see this." aria-label="Daily note" />
      <button type="submit" className="small">Save note</button>
    </form>
  );
}

/** Most recently logged foods first, one of each name. */
function useRecentFoods() {
  const { days } = useApp();
  return useMemo(() => {
    const seen = new Map<string, Food>();
    for (const date of [...days.keys()].sort().reverse())
      for (const f of [...(days.get(date)?.foods ?? [])].reverse()) if (!seen.has(f.name)) seen.set(f.name, f);
    return [...seen.values()];
  }, [days]);
}

export function FoodForm({ date, onDone }: DateProps & { onDone: () => void }) {
  const { uid, profile, run } = useApp();
  const recent = useRecentFoods();
  const meals = [...DEFAULT_MEALS, ...(profile.mealCategories ?? [])];
  const [food, setFood] = useState({ name: '', serving: '', protein: '', calories: '' });
  const pick = (f: { name: string; serving: string; protein?: number; calories: number }) =>
    setFood({ name: f.name, serving: f.serving, protein: f.protein ? String(f.protein) : '', calories: f.calories ? String(f.calories) : '' });
  const matches = food.name.length > 1 ? foodList.filter((f) => f.name.toLowerCase().includes(food.name.toLowerCase()) && f.name !== food.name).slice(0, 5) : [];
  const field = (key: keyof typeof food) => ({ value: food[key], onChange: (e: { target: { value: string } }) => setFood({ ...food, [key]: e.target.value }) });

  return (
    <form onSubmit={onSubmit((v) => {
      run(addFood(uid, date, { id: newId(), name: food.name.trim(), serving: food.serving.trim(), protein: Number(food.protein) || 0, calories: Number(food.calories) || 0, meal: v.meal, time: v.time, note: v.note.trim() }));
      onDone();
    })}>
      {recent.length > 0 && (
        <div className="chips" aria-label="Recently used foods">
          {recent.slice(0, 6).map((f) => <button type="button" className="chip" key={f.name} onClick={() => pick(f)}>{f.name}</button>)}
        </div>
      )}
      <label>Food<input name="food" required maxLength={80} autoComplete="off" pattern=".*\S.*" {...field('name')} /></label>
      {matches.length > 0 && (
        <ul className="suggestions">
          {matches.map((f) => <li key={f.name}><button type="button" onClick={() => pick(f)}>{f.name}<small>{f.serving} · {f.calories} kcal</small></button></li>)}
        </ul>
      )}
      <div className="grid-form">
        <label>Serving<input name="serving" maxLength={60} {...field('serving')} /></label>
        <label>Protein (g)<input name="protein" type="number" min="0" max="500" step="0.1" {...field('protein')} /></label>
        <label>Calories (optional)<input name="calories" type="number" min="0" max="5000" {...field('calories')} /></label>
        <label>Meal<select name="meal">{meals.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label>Time<input name="time" type="time" defaultValue={timeNow()} /></label>
        <label>Note<input name="note" maxLength={200} /></label>
      </div>
      <button type="submit">Add food</button>
    </form>
  );
}

export function FoodLog({ date, compact }: DateProps & { compact?: boolean }) {
  const { uid, days, run } = useApp();
  const [open, setOpen] = useState(false);
  const foods = days.get(date)?.foods ?? [];
  const meals = [...new Set([...DEFAULT_MEALS, ...foods.map((f) => f.meal)])].filter((m) => foods.some((f) => f.meal === m));
  const total = totals(days.get(date));
  return (
    <>
      {foods.length === 0 && <Empty>No food logged.</Empty>}
      {meals.map((meal) => (
        <section key={meal}>
          <h4>{meal}</h4>
          <ul className="list">
            {foods.filter((f) => f.meal === meal).map((f) => (
              <li key={f.id}>
                <div className="grow">
                  <strong>{f.name}</strong>
                  {!compact && <small>{[f.time, f.serving, f.note].filter(Boolean).join(' · ')}</small>}
                </div>
                <small>{f.protein} g{f.calories ? ` · ${f.calories} kcal` : ''}</small>
                <button type="button" className="icon" aria-label={`Remove ${f.name}`} onClick={() => run(removeFood(uid, date, f))}><Trash2 /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {foods.length > 0 && <p className="muted">Total: {total.protein} g protein{total.calories ? ` · about ${total.calories} kcal` : ''}</p>}
      <button type="button" className="small" onClick={() => setOpen(true)}><Plus />Add food</button>
      {open && <Modal title="Add food" onClose={() => setOpen(false)}><FoodForm date={date} onDone={() => setOpen(false)} /></Modal>}
    </>
  );
}

export function WorkoutForm({ date, onDone }: DateProps & { onDone: () => void }) {
  const { uid, days, run } = useApp();
  const [list, setList] = useState<ExerciseEntry[]>([]);
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const routines = useMemo(() => {
    const byName = new Map<string, ExerciseEntry[]>();
    for (const d of [...days.keys()].sort()) for (const w of days.get(d)?.workouts ?? []) byName.set(w.name, w.exercises);
    return byName;
  }, [days]);
  const setSet = (e: number, s: number, key: 'reps' | 'kg', value: number) =>
    setList(list.map((x, i) => (i !== e ? x : { ...x, sets: x.sets.map((y, j) => (j !== s ? y : { ...y, [key]: value })) })));
  const addExercise = () => {
    if (!name.trim()) return;
    setList([...list, { name: name.trim(), sets: [{ reps: 10, kg: 0 }] }]);
    setName('');
  };

  return (
    <form onSubmit={onSubmit(() => {
      run(addWorkout(uid, date, { id: newId(), name: title.trim(), minutes: Number(minutes) || 0, note: note.trim(), exercises: list }));
      onDone();
    })}>
      {routines.size > 0 && (
        <div className="chips" aria-label="Repeat a routine">
          {[...routines.keys()].slice(-5).map((r) => (
            <button type="button" className="chip" key={r} onClick={() => { setTitle(r); setList(structuredClone(routines.get(r)!)); }}>{r}</button>
          ))}
        </div>
      )}
      <div className="grid-form">
        <label>Workout name<input name="title" required maxLength={60} pattern=".*\S.*" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Duration (min)<input name="minutes" type="number" min="0" max="1000" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
      </div>
      {list.map((x, i) => (
        <fieldset key={i}>
          <legend>{x.name}</legend>
          {x.sets.map((s, j) => (
            <div className="set-row" key={j}>
              <span>Set {j + 1}</span>
              <input type="number" min="0" max="1000" aria-label={`${x.name} set ${j + 1} reps`} value={s.reps} onChange={(e) => setSet(i, j, 'reps', Number(e.target.value))} /> reps
              <input type="number" min="0" max="1000" step="0.5" aria-label={`${x.name} set ${j + 1} weight in kg`} value={s.kg} onChange={(e) => setSet(i, j, 'kg', Number(e.target.value))} /> kg
            </div>
          ))}
          <div className="chips">
            <button type="button" className="chip" onClick={() => setList(list.map((y, k) => (k === i ? { ...y, sets: [...y.sets, { ...y.sets[y.sets.length - 1] }] } : y)))}><Plus />Set</button>
            <button type="button" className="chip" onClick={() => setList(list.filter((_, k) => k !== i))}><Trash2 />Remove</button>
          </div>
        </fieldset>
      ))}
      <div className="inline">
        <input list="exercise-names" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add an exercise" aria-label="Exercise name" maxLength={80}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addExercise(); } }} />
        <datalist id="exercise-names">{exercises.map((x) => <option key={x.name} value={x.name} />)}</datalist>
        <button type="button" className="small" onClick={addExercise}>Add exercise</button>
      </div>
      <label>Note<input name="note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button type="submit">Save workout</button>
    </form>
  );
}

export function WorkoutLog({ date }: DateProps) {
  const { uid, days, run } = useApp();
  const [open, setOpen] = useState(false);
  const workouts = days.get(date)?.workouts ?? [];
  return (
    <>
      {workouts.length === 0 && <Empty>No workout logged.</Empty>}
      <ul className="list">
        {workouts.map((w) => (
          <li key={w.id}>
            <div className="grow">
              <strong>{w.name}</strong>
              <small>{w.minutes ? `${w.minutes} min` : 'Duration not set'}{w.note ? ` · ${w.note}` : ''}</small>
              {w.exercises.map((e, i) => <small key={i}>{e.name}: {e.sets.map((s) => `${s.reps}×${s.kg}kg`).join(', ')}</small>)}
            </div>
            <button type="button" className="icon" aria-label={`Remove ${w.name}`} onClick={() => run(removeWorkout(uid, date, w))}><Trash2 /></button>
          </li>
        ))}
      </ul>
      <button type="button" className="small" onClick={() => setOpen(true)}><Play />Log workout</button>
      {open && <Modal title="Log workout" onClose={() => setOpen(false)}><WorkoutForm date={date} onDone={() => setOpen(false)} /></Modal>}
    </>
  );
}
