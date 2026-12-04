export type Theme = 'system' | 'light' | 'dark';
export interface Preferences { theme: Theme; waterGoalMl: number }
export interface Goals { steps: number; sleepMin: number; protein: number; workouts: number }
export interface Share { water: boolean; steps: boolean; sleep: boolean; workouts: boolean; nutrition: boolean }
export interface Avatar { color: string; photo: string }

export interface WidgetConfig {
  id: string;
  type: string;
  /** Number of grid columns on a wide screen. */
  size: 1 | 2 | 3;
  hidden?: boolean;
  trackerId?: string;
}

export interface Profile {
  displayName: string;
  preferences: Preferences;
  avatar?: Avatar;
  goals?: Goals;
  share?: Share;
  layout?: WidgetConfig[];
  mealCategories?: string[];
}

export const DEFAULT_GOALS: Goals = { steps: 8000, sleepMin: 480, protein: 0, workouts: 3 };
/** Nothing is shared until the user switches it on. */
export const DEFAULT_SHARE: Share = { water: false, steps: false, sleep: false, workouts: false, nutrition: false };
export const DEFAULT_MEALS = ['Breakfast', 'Morning snack', 'Lunch', 'Evening snack', 'Dinner', 'Other'];
export const AVATAR_COLORS = ['#ff453a', '#ff9f0a', '#5e5ce6', '#0a84ff', '#bf5af2', '#64d2ff'];

export type Kind = 'habit' | 'task' | 'tracker';
export type InputType = 'check' | 'number' | 'duration' | 'quantity' | 'rating';
export interface Schedule {
  type: 'daily' | 'weekdays' | 'weekly' | 'every' | 'once';
  /** Weekdays (0 = Sunday) for "weekdays" and "weekly". */
  days: number[];
  /** Interval in days for "every". */
  every: number;
}
export interface Pause { from: string; to: string }

/** The reusable definition. Daily values live separately, in the day documents. */
export interface Tracker {
  id: string;
  name: string;
  description: string;
  category: string;
  kind: Kind;
  type: InputType;
  unit: string;
  /** 0 means no goal. */
  goal: number;
  schedule: Schedule;
  startDate: string;
  status: 'active' | 'paused' | 'archived';
  pauses: Pause[];
  shared: boolean;
  /** "HH:MM" or empty. */
  reminder: string;
  createdAt: number;
}
export type TrackerInput = Omit<Tracker, 'id'>;

export interface Entry { v?: number; skip?: boolean }
export interface Sleep { bed: string; wake: string; min: number; quality: number }
export interface Food { id: string; name: string; serving: string; protein: number; calories: number; meal: string; time: string; note: string }
export interface SetLog { reps: number; kg: number }
export interface ExerciseEntry { name: string; sets: SetLog[] }
export interface Workout { id: string; name: string; minutes: number; note: string; exercises: ExerciseEntry[] }

export interface Day {
  date: string;
  entries?: Record<string, Entry>;
  water?: number;
  steps?: number;
  sleep?: Sleep | null;
  foods?: Food[];
  workouts?: Workout[];
  note?: string;
}

export interface SharedItem { name: string; done: boolean; skip: boolean; text: string; streak: number }
/** The only data a partner can read: a copy containing just what was switched on. */
export interface SharedDay {
  date: string;
  items?: SharedItem[];
  water?: number;
  waterGoal?: number;
  steps?: number;
  stepGoal?: number;
  sleepMin?: number;
  sleepGoal?: number;
  workouts?: { name: string; minutes: number; exercises: number }[];
  protein?: number;
  calories?: number;
}
