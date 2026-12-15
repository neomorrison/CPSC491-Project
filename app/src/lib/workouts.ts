import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';

// Workouts, XP, level and streak all come from the backend.
// The app never calculates rewards itself: a new workout goes to the log-workout
// function, which runs the game rules and saves everything (see backend/README.md).

export type WorkoutType =
  | 'Strength'
  | 'Cardio'
  | 'Walking'
  | 'Yoga'
  | 'Pilates'
  | 'Mobility'
  | 'Hiking'
  | 'Swimming'
  | 'Climbing'
  | 'Sports'
  | 'Other';
export type Intensity = 'Light' | 'Moderate' | 'Hard';

export type SavedWorkout = {
  id: string;
  name: string;
  minutes: number;
  xpEarned: number;
  date: string; // YYYY-MM-DD
  startedAt?: string | null; // HH:MM
  workoutType?: WorkoutType;
  outdoor?: boolean;
  intensity?: Intensity;
  exercises?: { id: number; name: string; sets: number; reps: number; weight: number }[];
  notes?: string;
};

export type Progress = {
  totalXp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  rank: string;
  streak: number;
  bestStreak: number;
  weeklyTarget: number;
  medals: number;
  medalsTotal: number;
  latestMedals: { id: string; name: string }[]; // the 3 most recent, newest first
  activeGoals: number;
  weeklyGoalXp?: number; // XP for hitting the weekly goal, only if they set one
  weeklyGoalStart?: string; // workouts before this day don't count for it
  challengesCompleted: number; // how many different challenges they've finished
  challengesTotal: number;
};

export type NewWorkout = {
  title: string;
  minutes: number;
  date: string; // YYYY-MM-DD
  startedAt?: string | null; // HH:MM
  workoutType: WorkoutType;
  outdoor?: boolean; // the "Outdoors" toggle. Hikes count as outdoor either way
  goodFormReps?: number; // full depth reps, when the set came from the squat form check
  intensity: Intensity;
  exercises: { name: string; sets: number; reps: number; weight: number }[];
  notes: string;
};

// one line of XP. reason is what the backend saved, for example "workout",
// "streak_bonus", "challenge:squats_50", "goal:workouts_per_week" or "achievement:first_workout"
export type XpEvent = { amount: number; reason: string };

export type WorkoutReward = {
  earnedXp: boolean; // false when the workout itself gave no XP (too short, or a 3rd that day)
  xpGained: number;
  xpEvents: XpEvent[];
  totalXp?: number; // after this workout
  leveledUp: boolean;
  level: number; // after this workout
  levelBefore: number;
  streak: number;
  newAchievements: string[];
};

// Names for the challenges and medals in a reward, by id
export type RewardNames = {
  challenges: Record<string, string>;
  achievements: Record<string, { name: string; category: string }>;
};

// The backend said no, and details says why (for example "date can't be in the future")
export class WorkoutRejected extends Error {
  details: string[];

  constructor(message: string, details: string[]) {
    super(message);
    this.details = details;
  }
}

// Screen values <-> database values
// (the medals use these types, for example Finding Balance needs yoga or pilates)
const TYPE_TO_DB: Record<WorkoutType, string> = {
  Strength: 'strength',
  Cardio: 'cardio',
  Walking: 'walking',
  Yoga: 'yoga',
  Pilates: 'pilates',
  Mobility: 'mobility',
  Hiking: 'hiking',
  Swimming: 'swimming',
  Climbing: 'climbing',
  Sports: 'sports',
  Other: 'other',
};
const TYPE_FROM_DB: Record<string, WorkoutType> = {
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
  other: 'Other',
};
const INTENSITY_TO_DB: Record<Intensity, string> = { Light: 'easy', Moderate: 'just_right', Hard: 'tough' };
const INTENSITY_FROM_DB: Record<string, Intensity> = { easy: 'Light', just_right: 'Moderate', tough: 'Hard' };

async function signedInUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();

  if (error) throw error;
  if (!data.user) throw new Error('Please sign in again.');

  return data.user.id;
}

// XP needed for the next frame that unlocks by level (Orbit at 10, Aurora at 15).
// Reaching level L takes 50 * L * (L - 1) XP. undefined once they have them all.
const FRAME_LEVELS = [10, 15];

export function nextFrameUnlockXp(level: number): number | undefined {
  for (const frameLevel of FRAME_LEVELS) {
    if (level < frameLevel) return 50 * frameLevel * (frameLevel - 1);
  }
  return undefined;
}

// the backend gives this much XP each week you hit a weekly goal (GOAL_XP.weekly in goals.ts)
const WEEKLY_GOAL_XP = 30;

export function rankFor(level: number): string {
  return level >= 20 ? 'Legend' :
    level >= 15 ? 'Athlete' :
    level >= 10 ? 'Grinder' :
    level >= 5 ? 'Regular' :
    'Starter';
}

// XP, level, streak and the counts shown on Home, Progress and Profile
export async function fetchProgress(): Promise<Progress> {
  const userId = await signedInUserId();

   const [
    progress, streak, profile, goal, medals, challenges, allMedals,
    latest, goals, allChallenges, allLongTermChallenges, earnedLongTermChallenges,
  ] = await Promise.all([
    supabase.from('user_progress').select('total_xp, level').eq('user_id', userId).maybeSingle(),
    supabase.from('streaks').select('current_streak, best_streak').eq('user_id', userId).maybeSingle(),
    supabase.from('profiles').select('planned_days').eq('id', userId).single(),
    supabase
      .from('goals')
      .select('target, start_date')
      .eq('user_id', userId)
      .eq('type', 'workouts_per_week')
      .eq('status', 'active')
      .maybeSingle(),
    supabase
      .from('user_achievements')
      .select('achievement_id, achievements!inner (id)', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('achievements.category', 'medal'), 
    supabase
      .from('user_challenges')
      .select('challenge_id')
      .eq('user_id', userId)
      .eq('status', 'completed'),
    supabase
      .from('achievements')
      .select('id', { count: 'exact', head: true })
      .eq('category', 'medal'),
    supabase
      .from('user_achievements')
      .select('achievement_id, achievements!inner  (name)')
      .eq('user_id', userId)
      .eq('achievements.category', 'medal')
      .order('unlocked_at', { ascending: false })
      .limit(3),
    supabase
      .from('goals')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('status', 'active'),
        supabase.from('challenges').select('id', { count: 'exact', head: true }).eq('active', true),
    // Long-term challenges are stored in the achievements catalog.
    supabase
      .from('achievements')
      .select('id', { count: 'exact', head: true })
      .eq('category', 'challenge'),
    supabase
      .from('user_achievements')
      .select('achievement_id, achievements!inner (id)', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('achievements.category', 'challenge'),

  ]); 

  for (const result of [
    progress, streak, profile, goal, medals, challenges, allMedals,
    latest, goals, allChallenges, allLongTermChallenges, earnedLongTermChallenges,
  ]) {
    if (result.error) throw result.error;
  }

  const totalXp = Number(progress.data?.total_xp ?? 0);
  const level = Number(progress.data?.level ?? 1);
  const plannedDays: string[] = profile.data?.planned_days ?? [];

  return {
    totalXp,
    level,
    // the database decides total XP and level; this only splits it for the progress bar
    // (reaching level L takes 50 * L * (L - 1) XP, the same formula as the backend)
    xpIntoLevel: Math.max(0, totalXp - 50 * level * (level - 1)),
    xpForNextLevel: 100 * level,
    rank: rankFor(level),
    streak: streak.data?.current_streak ?? 0,
    bestStreak: streak.data?.best_streak ?? 0,
    // their "workouts per week" goal if they set one, otherwise how many days they planned
    weeklyTarget: goal.data?.target ?? plannedDays.length,
    medals: medals.count ?? 0,
    medalsTotal: allMedals.count ?? 0,
    latestMedals: (latest.data ?? []).map(row => {
      // the joined achievement can come back as an object or a one item list
      const achievement = Array.isArray(row.achievements) ? row.achievements[0] : row.achievements;
      return { id: row.achievement_id, name: achievement?.name ?? 'Medal' };
    }),
    activeGoals: goals.count ?? 0,
    weeklyGoalXp: goal.data ? WEEKLY_GOAL_XP : undefined,
    weeklyGoalStart: goal.data?.start_date,
    // you can join a challenge again after finishing it, so count each one once
    challengesCompleted:
      new Set((challenges.data ?? []).map(row => row.challenge_id)).size +
      (earnedLongTermChallenges.count ?? 0),
    challengesTotal:
      (allChallenges.count ?? 0) + (allLongTermChallenges.count ?? 0),
  };
}

// Workout history, oldest first (the Workouts screen shows it newest first)
export async function fetchWorkouts(): Promise<SavedWorkout[]> {
  const userId = await signedInUserId();

  const { data, error } = await supabase
    .from('workouts')
    // '*' so this works before and after the workout title column exists
    .select('*, workout_exercises (name, sets, reps, weight_lb, position), xp_events (amount, reason)')
    .eq('user_id', userId)
    // newest first, so someone past the limit loses their oldest workouts and not today's
    .order('workout_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) throw error;

  // the app wants them oldest first
  return (data ?? []).reverse().map(row => ({
    id: row.id,
    name: row.title || row.type.charAt(0).toUpperCase() + row.type.slice(1) + ' workout',
    minutes: row.minutes,
    xpEarned: (row.xp_events ?? []).reduce(
      (sum: number, event: { amount: number }) =>
        sum + event.amount,
      0
    ),
    date: row.workout_date,
    startedAt: row.started_at?.slice(0, 5) ?? null,
    workoutType: TYPE_FROM_DB[row.type],
    outdoor: row.outdoor ?? false,
    intensity: row.effort ? INTENSITY_FROM_DB[row.effort] : undefined,
    notes: row.notes ?? undefined,
    exercises: [...(row.workout_exercises ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((exercise, index) => ({
        id: index,
        name: exercise.name,
        sets: exercise.sets ?? 0,
        reps: exercise.reps ?? 0,
        weight: exercise.weight_lb === null ? 0 : Number(exercise.weight_lb),
      })),
  }));
}

// A workout from the app, in the shape the log-workout and edit-workout functions want
function toBackend(workout: NewWorkout) {
  return {
    type: TYPE_TO_DB[workout.workoutType],
    title: workout.title.trim() || null,
    date: workout.date,
    startedAt: workout.startedAt ?? null,
    minutes: workout.minutes,
    outdoor: workout.outdoor === true,
    goodFormReps: workout.goodFormReps ?? null,
    effort: INTENSITY_TO_DB[workout.intensity],
    notes: workout.notes.trim() || null,
    exercises: workout.exercises.map(exercise => ({
      name: exercise.name,
      sets: exercise.sets,
      reps: exercise.reps,
      weightLb: exercise.weight > 0 ? exercise.weight : null,
    })),
  };
}

// Turns an error from a function call into something the screen can show
async function backendError(error: unknown): Promise<Error> {
  // 422 means the workout failed the backend's checks; details says why
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    return new WorkoutRejected(body?.error ?? 'Could not save the workout.', body?.details ?? []);
  }
  return new Error('Could not reach the server. Check your connection and try again.');
}

// ---- Streak calendar (for Progress / Home) ----
// workout       worked out
// made_up       missed a planned day, made it up the next day
// frozen        missed a planned day, a freeze saved the streak
// missed        missed a planned day, the streak reset
// make_up_open  missed yesterday, working out today still saves it
// due           planned for today, not done yet
// rest          not a planned day
export type StreakDayStatus = 'workout' | 'made_up' | 'frozen' | 'missed' | 'make_up_open' | 'due' | 'rest';

export type StreakCalendar = {
  today: string; // YYYY-MM-DD in the user's time zone
  current: number;
  best: number;
  freezesLeft: number; // this week (you get 1 a week)
  atRisk: boolean; // true = they need to work out today to keep the streak
  pendingMissedDay: string | null; // the missed day today's workout would make up
  days: { date: string; status: StreakDayStatus }[]; // oldest first. days before the first workout aren't in here
};

// days = how far back to go (35 = 5 weeks, max 366)
export async function fetchStreakCalendar(days = 35): Promise<StreakCalendar> {
  const { data, error } = await supabase.functions.invoke('streak-calendar', {
    body: { days },
  });

  if (error) throw await backendError(error);

  return {
    today: data.today,
    current: data.current ?? 0,
    best: data.best ?? 0,
    freezesLeft: data.freezesLeft ?? 0,
    atRisk: Boolean(data.atRisk),
    pendingMissedDay: data.pendingMissedDay ?? null,
    days: data.days ?? [],
  };
}

// Sends a new workout to the backend, which works out the XP, streak and rewards
export async function logWorkout(workout: NewWorkout): Promise<WorkoutReward> {
  const { data, error } = await supabase.functions.invoke('log-workout', {
    body: toBackend(workout),
  });

  if (error) throw await backendError(error);
  return toReward(data);
}

// The log-workout answer in the shape the result screen uses. The workout is already
// saved at this point, so a missing field gets a safe value instead of an error.
export function toReward(data: any): WorkoutReward {
  const xpEvents: XpEvent[] = (Array.isArray(data?.xpEvents) ? data.xpEvents : [])
    .filter((event: any) => typeof event?.amount === 'number' && typeof event?.reason === 'string')
    .map((event: any) => ({ amount: event.amount, reason: event.reason }));
  const xpGained = data?.xpGained ?? xpEvents.reduce((sum, event) => sum + event.amount, 0);
  const level = data?.levelAfter ?? data?.level?.level ?? 1;
  const levelBefore = data?.levelBefore ?? (data?.leveledUp ? level - 1 : level);

  return {
    earnedXp: data?.earnedXp ?? xpGained > 0,
    xpGained,
    xpEvents,
    totalXp: data?.totalXp,
    leveledUp: data?.leveledUp ?? level > levelBefore,
    level,
    levelBefore,
    streak: data?.streak?.current ?? 0,
    newAchievements: data?.newAchievements ?? [],
  };
}

// The reward only has ids, so look up the names to show. Most workouts don't finish a
// challenge or earn a medal, and then this doesn't ask the server for anything.
// A failed lookup is fine: the result screen says "New medal" instead.
export async function fetchRewardNames(reward: WorkoutReward): Promise<RewardNames> {
  const names: RewardNames = { challenges: {}, achievements: {} };
  const challengeIds = reward.xpEvents
    .filter(event => event.reason.startsWith('challenge:'))
    .map(event => event.reason.slice('challenge:'.length));

  try {
    const [challenges, achievements] = await Promise.all([
      challengeIds.length > 0
        ? supabase.from('challenges').select('id, name').in('id', challengeIds)
        : null,
      reward.newAchievements.length > 0
        ? supabase.from('achievements').select('id, name, category').in('id', reward.newAchievements)
        : null,
    ]);
    for (const row of challenges?.data ?? []) names.challenges[row.id] = row.name;
    for (const row of achievements?.data ?? []) {
      names.achievements[row.id] = { name: row.name, category: row.category };
    }
  } catch {
    // keep whatever names we got
  }
  return names;
}

// The parts of an old workout worth filling in again. The date, time and notes are
// about that day, so those stay out.
export function repeatDetails(workout: SavedWorkout) {
  const workoutType: WorkoutType = workout.workoutType ?? 'Other';
  return {
    workoutType,
    // the other types are always named after the type
    name: workoutType === 'Other' ? workout.name : '',
    minutes: String(workout.minutes),
    outdoor: workout.outdoor ?? false,
    intensity: workout.intensity ?? ('Moderate' as Intensity),
    // 0 means it was never filled in, so leave the box empty
    exercises: (workout.exercises ?? []).map((exercise, index) => ({
      id: index + 1,
      name: exercise.name,
      sets: exercise.sets > 0 ? String(exercise.sets) : '',
      reps: exercise.reps > 0 ? String(exercise.reps) : '',
      weight: exercise.weight > 0 ? String(exercise.weight) : '',
    })),
  };
}

// What changed after an edit or delete. The backend takes back the old XP and works out
// the streak, goals and challenges again, so the screen should call fetchProgress() after.
export type WorkoutChange = {
  xpChange: number; // can be negative
  totalXp: number;
  level: number;
  streak: number;
};

function toChange(data: any): WorkoutChange {
  return {
    xpChange: data.xpChange ?? 0,
    totalXp: data.totalXp ?? 0,
    level: data.level?.level ?? data.level ?? 1,
    streak: data.streak?.current ?? 0,
  };
}

// Saves changes to a workout that's already logged (same fields as logWorkout)
export async function editWorkout(workoutId: string, workout: NewWorkout): Promise<WorkoutChange> {
  const { data, error } = await supabase.functions.invoke('edit-workout', {
    body: { workoutId, ...toBackend(workout) },
  });

  if (error) throw await backendError(error);
  return toChange(data);
}

// Deletes a workout. Medals and finished challenges are kept, the workout's own XP is taken back
export async function deleteWorkout(workoutId: string): Promise<WorkoutChange> {
  const { data, error } = await supabase.functions.invoke('edit-workout', {
    body: { workoutId, delete: true },
  });

  if (error) throw await backendError(error);
  return toChange(data);
}
