import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, todayKey, weekStart } from '../src/lib/dates.ts';
import { completion, isDone, isDue, records, sharedSummary, sleepMinutes, stableJson, streak } from '../src/lib/logic.ts';
import { DEFAULT_GOALS, DEFAULT_SHARE, type Day, type Tracker } from '../src/lib/model.ts';

const tracker = (extra: Partial<Tracker> = {}): Tracker => ({
  id: 't', name: 'Sunscreen', description: '', category: '', kind: 'habit', type: 'check', unit: '', goal: 0,
  schedule: { type: 'daily', days: [], every: 1 }, startDate: '2026-01-01', status: 'active', pauses: [],
  shared: false, reminder: '', createdAt: 0, ...extra,
});
const days = (...list: Day[]) => new Map(list.map((d) => [d.date, d]));

test('the day changes at midnight in India', () => {
  assert.equal(todayKey(new Date('2026-12-03T18:29:00Z')), '2026-12-03');
  assert.equal(todayKey(new Date('2026-12-03T18:31:00Z')), '2026-12-04');
  assert.equal(weekStart('2026-12-06'), '2026-11-30');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('sleep across midnight', () => {
  assert.equal(sleepMinutes('23:30', '07:00'), 450);
  assert.equal(sleepMinutes('01:00', '08:15'), 435);
});

test('schedules and pauses', () => {
  assert.equal(isDue(tracker({ schedule: { type: 'weekdays', days: [5], every: 1 } }), '2026-12-04'), true);
  assert.equal(isDue(tracker({ schedule: { type: 'every', days: [], every: 3 } }), '2026-01-04'), true);
  assert.equal(isDue(tracker({ schedule: { type: 'every', days: [], every: 3 } }), '2026-01-05'), false);
  assert.equal(isDue(tracker({ schedule: { type: 'once', days: [], every: 1 } }), '2026-01-02'), false);
  const paused = tracker({ pauses: [{ from: '2026-02-01', to: '2026-02-05' }] });
  assert.equal(isDue(paused, '2026-02-04'), false);
  assert.equal(isDue(paused, '2026-02-05'), true);
});

test('goals, completion and streaks', () => {
  const read = tracker({ type: 'duration', goal: 30 });
  assert.equal(isDone(read, { v: 20 }), false);
  assert.equal(isDone(read, { v: 30 }), true);
  const t = tracker();
  const history = days(
    { date: '2026-12-01', entries: { t: { v: 1 } } },
    { date: '2026-12-02', entries: { t: { skip: true } } },
    { date: '2026-12-03', entries: { t: { v: 1 } } },
  );
  assert.equal(streak(t, history, '2026-12-04'), 2);
  assert.equal(streak(t, history, '2026-12-05'), 0);
  assert.deepEqual(completion([t], '2026-12-02', history.get('2026-12-02')), { done: 0, total: 0, percent: 0 });
});

test('personal records prefer weight, then repetitions', () => {
  const best = records([{ date: '2026-12-01', workouts: [{ id: 'w', name: 'Push', minutes: 30, note: '', exercises: [{ name: 'Bench', sets: [{ kg: 40, reps: 10 }, { kg: 50, reps: 3 }, { kg: 50, reps: 5 }] }] }] }]);
  assert.deepEqual(best.get('Bench'), { kg: 50, reps: 5, date: '2026-12-01' });
});

test('partner summary contains only what was switched on, and never notes or food names', () => {
  const day: Day = { date: '2026-12-04', water: 500, steps: 100, note: 'private', entries: { t: { v: 1 } }, foods: [{ id: 'f', name: 'Secret snack', serving: '', protein: 5, calories: 90, meal: 'Other', time: '', note: '' }] };
  const base = { date: day.date, today: day.date, day, days: days(day), goals: DEFAULT_GOALS, waterGoal: 2500 };
  assert.equal(sharedSummary({ ...base, trackers: [tracker()], share: DEFAULT_SHARE }), null);
  const out = sharedSummary({ ...base, trackers: [tracker({ shared: true })], share: { ...DEFAULT_SHARE, water: true, nutrition: true } })!;
  assert.deepEqual(Object.keys(out).sort(), ['calories', 'date', 'items', 'protein', 'water', 'waterGoal']);
  assert.ok(!JSON.stringify(out).match(/private|Secret/));
  assert.equal(stableJson({ b: 1, a: 2 }), stableJson({ a: 2, b: 1, updatedAt: 5 }));
});
