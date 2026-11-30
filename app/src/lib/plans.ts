import { supabase } from './supabase';

// Today's workout from the user's plan for this week, for the Today's Workout card on Home.
// A plan is active once the user makes it or accepts one an assistant suggested (see ai.ts).

export type TodaysPlan = {
  name: string; // "Strength"
  day: number; // which plan day today is, like 2 in "Day 2/4"
  totalDays: number; // how many days the plan has this week
  minutes: number;
  details: string | null;
};

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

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

// Returns undefined if there's no plan this week or today is a rest day
export async function fetchTodaysPlan(): Promise<TodaysPlan | undefined> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error('Please sign in again.');

  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));

  // if there's more than one active plan this week, use the newest one
  const { data, error } = await supabase
    .from('workout_plans')
    .select('id, plan_items (day, workout_type, minutes, details)')
    .eq('user_id', userData.user.id)
    .eq('status', 'active')
    .eq('week_start', toDateKey(monday))
    .order('updated_at', { ascending: false })
    .limit(1);

  if (error) throw error;

  const items = [...(data?.[0]?.plan_items ?? [])].sort(
    (a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day)
  );
  const index = items.findIndex(item => item.day === DAY_KEYS[today.getDay()]);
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
