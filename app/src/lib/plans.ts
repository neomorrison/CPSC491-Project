import { supabase } from './supabase';

// Today's workout from the user's plan for this week, for the Today's Workout card on Home.
// A plan is active once the user makes it or accepts one an assistant suggested (see ai.ts).

export type TodaysPlan = {
  name: string; // "Strength"
  day: number; // which plan day today is, like 2 in "Day 2/4"
  totalDays: number; // how many days the plan has this week
  minutes?: number; // Recurring labels don't have a duration
  details: string | null;
};

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const WORKOUT_PLAN_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const DAY_ORDER: readonly string[] = WORKOUT_PLAN_DAYS;

type WorkoutDay = (typeof WORKOUT_PLAN_DAYS)[number];
type WorkoutLabel = { name: string; minutes?: number };

export type WorkoutLabels = Partial<Record<WorkoutDay, WorkoutLabel>>;

export function isWorkoutRestDay(name?: string) {
  const normalized = name?.trim().toLowerCase().replace(/\s+/g, ' ');
  return !normalized || normalized === 'rest' || normalized === 'rest day';
}

// Accept older plain-text labels as well as labels saved with a duration.
function cleanWorkoutLabels(value: unknown): WorkoutLabels {
  const labels: WorkoutLabels = {};
  if (!value || typeof value !== 'object') return labels;

  const entries = value as Record<string, unknown>;

  for (const day of WORKOUT_PLAN_DAYS) {
    const entry = entries[day];
    const fields = entry && typeof entry === 'object'
      ? entry as Record<string, unknown>
      : undefined;
    const rawName = typeof entry === 'string' ? entry : fields?.name;
    if (typeof rawName !== 'string' || !rawName.trim()) continue;

    const name = rawName.trim().slice(0, 40);
    const minutes = fields?.minutes;
    labels[day] = { name };

    if (
      !isWorkoutRestDay(name) &&
      typeof minutes === 'number' &&
      Number.isInteger(minutes) &&
      minutes > 0 &&
      minutes <= 1440
    ) {
      labels[day] = { name, minutes };
    }
  }

  return labels;
}
  

async function getWorkoutPlanUserId() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Please sign in again.');
  return data.user.id;
}

async function readWorkoutLabels(userId: string): Promise<WorkoutLabels> {
  const { data, error } = await supabase
    .from('profiles')
    .select('weekly_workout_labels')
    .eq('id', userId)
    .single();

  if (error) throw error;
  return cleanWorkoutLabels(data.weekly_workout_labels);
}

export async function fetchWorkoutLabels() {
  return readWorkoutLabels(await getWorkoutPlanUserId());
}

export async function saveWorkoutLabels(labels: WorkoutLabels) {
  const userId = await getWorkoutPlanUserId();
  const { error } = await supabase
    .from('profiles')
    .update({ weekly_workout_labels: cleanWorkoutLabels(labels) })
    .eq('id', userId)
    .select('id')
    .single();

  if (error) throw error;
}

const TYPE_NAMES: Record<string, string> = {
  strength: 'Strength',
  cardio: 'Cardio',
  walking: 'Walking',
  yoga: 'Yoga',
  pilates: 'Pilates',
  mobility: 'Mobility',
  hiking: 'Hiking',
  swimming: 'Swimming',
  climbing: 'Climbing',
  sports: 'Sports',
  other: 'Workout',
};

function toDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

// Prefer today's recurring workout. A blank day can use the active weekly plan.
export async function fetchTodaysPlan(): Promise<TodaysPlan | undefined> {
  const userId = await getWorkoutPlanUserId();
  const today = new Date();
  const todayKey = DAY_KEYS[today.getDay()];
  const labels = await readWorkoutLabels(userId);
  const manualDay = WORKOUT_PLAN_DAYS.find(day => day === todayKey);
  const entry = manualDay ? labels[manualDay] : undefined;

  if (manualDay && entry) {
    // An explicit Rest Day takes priority over the weekly plan.
    if (isWorkoutRestDay(entry.name)) return undefined;

    const trainingDays = WORKOUT_PLAN_DAYS.filter(
      day => !isWorkoutRestDay(labels[day]?.name)
    );

    return {
      name: entry.name,
      day: trainingDays.indexOf(manualDay) + 1,
      totalDays: trainingDays.length,
      minutes: entry.minutes,
      details: null,
    };
  }

  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));

  const { data, error } = await supabase
    .from('workout_plans')
    .select('id, plan_items (day, workout_type, minutes, details)')
    .eq('user_id', userId)
    .eq('status', 'active')
    .eq('week_start', toDateKey(monday))
    .order('updated_at', { ascending: false })
    .limit(1);

  if (error) throw error;

  const items = [...(data?.[0]?.plan_items ?? [])].sort(
    (a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day)
  );
  const index = items.findIndex(item => item.day === todayKey);
  if (index === -1) return undefined;

  const item = items[index];
  return {
    name: TYPE_NAMES[item.workout_type] ?? 'Workout',
    day: index + 1,
    totalDays: items.length,
    minutes: item.minutes,
    details: item.details,
  };
}