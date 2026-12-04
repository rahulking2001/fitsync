/**
 * Widget registry. To add a widget:
 *   1. Write a component that takes { date, config }.
 *   2. Add one entry to WIDGETS below. The picker, layout saving, resizing and
 *      hiding work automatically.
 * Widgets are code in this repository; users can configure them but can never
 * supply code of their own.
 */
import { ListPlus, Plus } from 'lucide-react';
import { useState, type ComponentType } from 'react';
import { Empty, onSubmit } from '../components/ui';
import { TrackerForm, newTracker } from '../components/TrackerForm';
import { useApp } from '../data/AppData';
import { saveTracker } from '../data/store';
import { dueOn, overdueTasks } from '../lib/logic';
import type { TrackerInput, WidgetConfig } from '../lib/model';
import { FoodLog, Notes, SleepLog, Steps, Water, WorkoutLog } from './logs';
import * as S from './summaries';
import { TrackerRow } from './trackers';

export interface WidgetProps { date: string; config: WidgetConfig }
export type GoalKey = 'water' | 'steps' | 'sleepMin' | 'protein' | 'workouts';
export interface WidgetDefinition {
  title: string;
  group: 'Daily habits' | 'Fitness' | 'Nutrition' | 'Other';
  size: 1 | 2 | 3;
  component: ComponentType<WidgetProps>;
  /** A target that can be changed from the widget while customising. */
  goal?: GoalKey;
}

export function HabitList({ date }: { date: string }) {
  const { trackers, days } = useApp();
  const [adding, setAdding] = useState(false);
  const list = dueOn(trackers.filter((t) => t.kind !== 'task'), date, days.get(date));
  return (
    <>
      {list.length === 0 && <Empty>Nothing scheduled. Add a habit once and it comes back on its own.</Empty>}
      <ul className="list">{list.map((t) => <TrackerRow key={t.id} tracker={t} date={date} />)}</ul>
      <button type="button" className="small" onClick={() => setAdding(true)}><Plus />New habit</button>
      {adding && <TrackerForm draft={{ kind: 'habit' }} onClose={() => setAdding(false)} />}
    </>
  );
}

export function TaskList({ date }: { date: string }) {
  const { uid, trackers, days, today, run } = useApp();
  const tasks = trackers.filter((t) => t.kind === 'task');
  const list = dueOn(tasks, date, days.get(date));
  const overdue = date === today ? overdueTasks(tasks, today, days) : [];
  return (
    <>
      {list.length === 0 && overdue.length === 0 && <Empty>No tasks for this day.</Empty>}
      <ul className="list">{list.map((t) => <TrackerRow key={t.id} tracker={t} date={date} />)}</ul>
      {overdue.length > 0 && <><h4>Unfinished from earlier</h4><ul className="list">{overdue.map((t) => <TrackerRow key={t.id} tracker={t} date={t.startDate} />)}</ul></>}
      <form className="inline" onSubmit={onSubmit((v, form) => {
        run(saveTracker(uid, { ...newTracker({ kind: 'task' }, date), name: v.task.trim() }));
        form.reset();
      })}>
        <input name="task" required maxLength={60} pattern=".*\S.*" placeholder="Add a task" aria-label="New task" />
        <button type="submit" className="small" aria-label="Add task"><ListPlus /></button>
      </form>
    </>
  );
}

function SingleTracker({ date, config }: WidgetProps) {
  const { trackers } = useApp();
  const tracker = trackers.find((t) => t.id === config.trackerId);
  if (!tracker) return <Empty>This tracker was deleted. Remove the widget while customising.</Empty>;
  return <ul className="list"><TrackerRow tracker={tracker} date={date} /></ul>;
}

export const WIDGETS: Record<string, WidgetDefinition> = {
  progress: { title: 'Daily progress', group: 'Other', size: 2, component: S.Progress },
  habits: { title: 'Daily habits', group: 'Daily habits', size: 1, component: HabitList },
  tasks: { title: 'Tasks', group: 'Daily habits', size: 1, component: TaskList },
  tracker: { title: 'Tracker', group: 'Other', size: 1, component: SingleTracker },
  water: { title: 'Water', group: 'Fitness', size: 1, component: Water, goal: 'water' },
  steps: { title: 'Steps', group: 'Fitness', size: 1, component: Steps, goal: 'steps' },
  sleep: { title: 'Sleep', group: 'Fitness', size: 1, component: SleepLog, goal: 'sleepMin' },
  workout: { title: "Today's workout", group: 'Fitness', size: 1, component: WorkoutLog },
  gymweek: { title: 'Weekly gym frequency', group: 'Fitness', size: 1, component: S.GymWeek, goal: 'workouts' },
  exercise: { title: 'Exercise progress', group: 'Fitness', size: 1, component: S.ExerciseProgress },
  food: { title: 'Food journal', group: 'Nutrition', size: 1, component: ({ date }) => <FoodLog date={date} compact /> },
  meals: { title: 'Meal summary', group: 'Nutrition', size: 1, component: S.MealSummary },
  protein: { title: 'Protein', group: 'Nutrition', size: 1, component: S.Protein, goal: 'protein' },
  calories: { title: 'Calories (optional)', group: 'Nutrition', size: 1, component: S.Calories },
  notes: { title: 'Daily notes', group: 'Other', size: 1, component: Notes },
  goals: { title: 'Weekly goals', group: 'Other', size: 1, component: S.WeeklyGoals },
  week: { title: 'Last 7 days', group: 'Other', size: 1, component: ({ date }) => <S.Consistency date={date} length={7} /> },
  month: { title: 'Last 30 days', group: 'Other', size: 2, component: ({ date }) => <S.Consistency date={date} length={30} /> },
  calendar: { title: 'Calendar preview', group: 'Other', size: 1, component: S.CalendarPreview },
  partner: { title: 'Together', group: 'Other', size: 1, component: S.PartnerGlance },
};

/** Ready-made trackers offered in the widget picker. */
export const PRESETS: (Partial<TrackerInput> & { name: string })[] = [
  { name: 'Sunscreen', category: 'Care' },
  { name: 'Morning routine', category: 'Routine' },
  { name: 'Night routine', category: 'Routine' },
  { name: 'Study', category: 'Learning', type: 'duration', unit: 'min', goal: 60 },
  { name: 'Reading', category: 'Learning', type: 'duration', unit: 'min', goal: 20 },
];

export const DEFAULT_LAYOUT: WidgetConfig[] = ['progress', 'partner', 'habits', 'tasks', 'water', 'steps', 'sleep', 'workout', 'food', 'notes']
  .map((type) => ({ id: type, type, size: WIDGETS[type].size }));
