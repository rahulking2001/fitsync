import { addDays, diffDays, weekday } from './dates.ts';
import type { Day, Entry, SharedDay, Share, Goals, Tracker } from './model.ts';

export function isPaused(t: Tracker, date: string) {
  return t.pauses.some((p) => date >= p.from && (p.to === '' || date < p.to));
}

export function isDue(t: Tracker, date: string) {
  if (date < t.startDate || isPaused(t, date)) return false;
  const { type, days, every } = t.schedule;
  if (type === 'daily') return true;
  if (type === 'once') return date === t.startDate;
  if (type === 'every') return diffDays(date, t.startDate) % Math.max(1, every) === 0;
  return days.includes(weekday(date));
}

export function isDone(t: Tracker, entry?: Entry) {
  if (!entry || entry.skip || entry.v === undefined) return false;
  return t.goal > 0 && t.type !== 'check' ? entry.v >= t.goal : entry.v > 0;
}

/** Trackers to show on a date: those due, plus any that already have a value that day. */
export function dueOn(trackers: Tracker[], date: string, day?: Day) {
  return trackers.filter((t) => isDue(t, date) || day?.entries?.[t.id] !== undefined);
}

/** One-off tasks from earlier days that were never done or skipped. */
export function overdueTasks(trackers: Tracker[], today: string, days: Map<string, Day>) {
  return trackers.filter((t) => {
    if (t.schedule.type !== 'once' || t.status !== 'active' || t.startDate >= today) return false;
    const entry = days.get(t.startDate)?.entries?.[t.id];
    return !entry?.skip && !isDone(t, entry);
  });
}

export function completion(trackers: Tracker[], date: string, day?: Day) {
  const counted = dueOn(trackers, date, day).filter((t) => !day?.entries?.[t.id]?.skip);
  const done = counted.filter((t) => isDone(t, day?.entries?.[t.id])).length;
  return { done, total: counted.length, percent: counted.length ? Math.round((done / counted.length) * 100) : 0 };
}

/** Consecutive scheduled days completed. Skipped days and an unfinished today do not break it. */
export function streak(t: Tracker, days: Map<string, Day>, today: string) {
  let count = 0;
  for (let date = today; date >= t.startDate; date = addDays(date, -1)) {
    if (!isDue(t, date)) continue;
    const entry = days.get(date)?.entries?.[t.id];
    if (isDone(t, entry)) count++;
    else if (!entry?.skip && date !== today) break;
  }
  return count;
}

/** Minutes slept, handling nights that cross midnight. */
export function sleepMinutes(bed: string, wake: string) {
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  return (toMin(wake) - toMin(bed) + 1440) % 1440;
}

export const formatDuration = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;

export const totals = (day?: Day) => ({
  protein: Math.round((day?.foods ?? []).reduce((s, f) => s + f.protein, 0) * 10) / 10,
  calories: Math.round((day?.foods ?? []).reduce((s, f) => s + f.calories, 0)),
});

export function hasActivity(day?: Day) {
  if (!day) return false;
  return Boolean(
    Object.keys(day.entries ?? {}).length || day.water || day.steps || day.sleep || day.foods?.length || day.workouts?.length || day.note,
  );
}

export function valueText(t: Tracker, entry?: Entry) {
  if (entry?.skip) return 'Skipped';
  if (entry?.v === undefined) return 'Not done';
  if (t.type === 'check') return entry.v > 0 ? 'Done' : 'Not done';
  if (t.type === 'rating') return `${entry.v} of 5`;
  if (t.type === 'duration') return `${entry.v} min`;
  return `${entry.v}${t.unit ? ` ${t.unit}` : ''}`;
}

/** Personal records: the heaviest set (then most reps) for each exercise. */
export function records(days: Iterable<Day>) {
  const best = new Map<string, { kg: number; reps: number; date: string }>();
  for (const day of days)
    for (const w of day.workouts ?? [])
      for (const e of w.exercises)
        for (const s of e.sets) {
          const old = best.get(e.name);
          if (!old || s.kg > old.kg || (s.kg === old.kg && s.reps > old.reps)) best.set(e.name, { ...s, date: day.date });
        }
  return best;
}

/** Builds the partner-visible copy of a day, or null if nothing is shared for it. */
export function sharedSummary(args: {
  date: string;
  today: string;
  day?: Day;
  days: Map<string, Day>;
  trackers: Tracker[];
  share: Share;
  goals: Goals;
  waterGoal: number;
}): SharedDay | null {
  const { date, today, day, days, trackers, share, goals, waterGoal } = args;
  if (!day && date !== today) return null;
  const out: SharedDay = { date };
  const items = dueOn(trackers.filter((t) => t.shared), date, day).map((t) => {
    const entry = day?.entries?.[t.id];
    return {
      name: t.name,
      done: isDone(t, entry),
      skip: Boolean(entry?.skip),
      text: valueText(t, entry),
      streak: date === today ? streak(t, days, today) : 0,
    };
  });
  if (items.length) out.items = items.slice(0, 100);
  if (share.water) Object.assign(out, { water: day?.water ?? 0, waterGoal });
  if (share.steps) Object.assign(out, { steps: day?.steps ?? 0, stepGoal: goals.steps });
  if (share.sleep && day?.sleep) Object.assign(out, { sleepMin: day.sleep.min, sleepGoal: goals.sleepMin });
  if (share.workouts)
    out.workouts = (day?.workouts ?? []).map((w) => ({ name: w.name, minutes: w.minutes, exercises: w.exercises.length }));
  if (share.nutrition) Object.assign(out, totals(day));
  return Object.keys(out).length > 1 ? out : null;
}

/** Key order independent comparison text, used to avoid writing unchanged data. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .filter(([k, v]) => v !== undefined && k !== 'updatedAt')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`)
      .join(',')}}`;
  return JSON.stringify(value);
}
