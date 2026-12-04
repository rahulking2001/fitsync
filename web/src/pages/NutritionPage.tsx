import { X } from 'lucide-react';
import { useState } from 'react';
import { onSubmit } from '../components/ui';
import { useApp } from '../data/AppData';
import { updateProfileFields } from '../data/store';
import foods from '../data/foods.json';
import { DEFAULT_MEALS } from '../lib/model';
import { FoodLog } from '../widgets/logs';
import { Calories, Protein } from '../widgets/summaries';

export function NutritionPage() {
  const { uid, profile, today, run } = useApp();
  const custom = profile.mealCategories ?? [];
  const [search, setSearch] = useState('');
  const found = search.length > 1 ? foods.filter((f) => f.name.toLowerCase().includes(search.toLowerCase())).slice(0, 20) : [];
  return (
    <>
      <header className="page-head"><h1>Nutrition</h1></header>
      <div className="card-grid">
        <section className="card span-2"><h2>Today's food</h2><FoodLog date={today} /></section>
        <section className="card"><h2>Protein</h2><Protein date={today} /><Calories date={today} /></section>
        <section className="card">
          <h2>Your meal categories</h2>
          <ul className="chips">
            {custom.map((m) => <li key={m} className="chip">{m}<button type="button" className="bare" aria-label={`Remove ${m}`} onClick={() => run(updateProfileFields(uid, { mealCategories: custom.filter((x) => x !== m) }))}><X /></button></li>)}
          </ul>
          <form className="inline" onSubmit={onSubmit((v, form) => {
            const name = v.meal.trim();
            if (![...DEFAULT_MEALS, ...custom].includes(name) && custom.length < 20) run(updateProfileFields(uid, { mealCategories: [...custom, name] }));
            form.reset();
          })}>
            <input name="meal" required maxLength={30} pattern=".*\S.*" placeholder="Pre-workout" aria-label="New meal category" />
            <button type="submit" className="small">Add</button>
          </form>
        </section>
        <section className="card span-2">
          <h2>Food reference</h2>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search 196 foods" aria-label="Search foods" />
          <ul className="list">{found.map((f) => <li key={f.name}><div className="grow"><strong>{f.name}</strong><small>{f.serving}</small></div><small>about {f.calories} kcal</small></li>)}</ul>
          <p className="muted">Estimates from the original FitSync food list. It has no protein values, so enter protein yourself; recent foods remember it.</p>
        </section>
      </div>
    </>
  );
}
