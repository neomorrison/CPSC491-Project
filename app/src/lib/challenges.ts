import { supabase } from './supabase';
import type { MedalRule, MedalWorkout, StreakInfo } from './medalProgress';

export type Challenge = {
  id: string;
  name: string;
  description: string;
  period: string;
  metric: string;
  exercise: string | null;
  target: number;
  xp_reward: number;
  difficulty: string;
  min_level: number;
};

export type Enrollment = {
  challenge_id: string;
  period_start: string;
  progress: number;
  status: string;
  start_date: string;
  end_date: string;
  joined_at: string;
  completed_at: string | null;
};

export type Medal = {
  id: string;
  name: string;
  description: string;
  category: 'medal' | 'challenge';
  xp_reward: number; 
  rule?: MedalRule; // what unlocks it, used for the progress hint
};

export type EarnedMedal = {
  achievement_id: string;
  unlocked_at: string;
};

export type ChallengeData = {
  challenges: Challenge[];
  enrollments: Enrollment[];
  medals: Medal[];
  earnedMedals: EarnedMedal[];
};

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;

  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error
  ) {
    return String(error.message);
  }

  return 'Something went wrong. Please try again.';
}

async function userId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();

  if (error) throw error;
  if (!data.user) throw new Error('Please sign in again.');

  return data.user.id;
}

export async function fetchChallenges(): Promise<ChallengeData> {
  const id = await userId();

  const [catalog, enrollments, medals, earned] = await Promise.all([
    supabase
      .from('challenges')
      .select('id, name, description, period, metric, exercise, target, xp_reward, difficulty, min_level')
      .eq('active', true)
      .order('min_level')
      .order('name'),

    supabase
      .from('user_challenges')
      .select('challenge_id, period_start, progress, status, start_date, end_date, joined_at, completed_at')
      .eq('user_id', id)
      .order('joined_at', { ascending: false }),

    supabase
      .from('achievements')
      .select('id, name, description, category, xp_reward, rule')
      .order('name'),

    supabase
      .from('user_achievements')
      .select('achievement_id, unlocked_at')
      .eq('user_id', id)
      .order('unlocked_at', { ascending: false }),
  ]);

  if (catalog.error) throw catalog.error;
  if (enrollments.error) throw enrollments.error;
  if (medals.error) throw medals.error;
  if (earned.error) throw earned.error;

  return {
    challenges: catalog.data as unknown as Challenge[],
    enrollments: enrollments.data as Enrollment[],
    medals: medals.data as Medal[],
    earnedMedals: earned.data as EarnedMedal[],
  };
}

export type MedalStats = {
  workouts: MedalWorkout[];
  streak: StreakInfo;
};

// What the progress hints on the medals are counted from. It's the same workouts query the
// backend uses when it checks for new medals, so both see the same history.
export async function fetchMedalStats(): Promise<MedalStats> {
  const id = await userId();

  const [workouts, streak, profile] = await Promise.all([
    supabase
      .from('workouts')
      .select('type, outdoor, workout_date, started_at')
      .eq('user_id', id)
      .order('workout_date'),

    supabase
      .from('streaks')
      .select('current_streak, best_streak')
      .eq('user_id', id)
      .maybeSingle(),

    supabase
      .from('profiles')
      .select('planned_days')
      .eq('id', id)
      .single(),
  ]);

  if (workouts.error) throw workouts.error;
  if (streak.error) throw streak.error;
  if (profile.error) throw profile.error;

  return {
    workouts: (workouts.data ?? []).map(row => ({
      date: row.workout_date,
      type: row.type,
      outdoor: row.outdoor,
      startedAt: row.started_at,
    })),
    streak: {
      current: streak.data?.current_streak ?? 0,
      best: streak.data?.best_streak ?? 0,
      plannedDays: profile.data?.planned_days?.length ?? 0,
    },
  };
}

export async function joinChallenge(
  challengeId: string
): Promise<void> {
  await userId();

  const { error } = await supabase.rpc('join_challenge', {
    p_challenge_id: challengeId,
  });

  if (error) throw error;
}

// no penalty, the backend just marks it abandoned. they can join again in the same week/day
export async function leaveChallenge(
  challengeId: string
): Promise<void> {
  await userId();

  const { error } = await supabase.rpc('leave_challenge', {
    p_challenge_id: challengeId,
  });

  if (error) throw error;
}

// today on this device as YYYY-MM-DD
export function localToday(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

// the user's row for this challenge in the current day/week, if they're in it or finished it.
// rows from older periods (or ones they left) don't count, so daily and weekly challenges
// can be joined again once a new period starts
export function currentEnrollment(
  enrollments: Enrollment[],
  challengeId: string,
  today: string
): Enrollment | undefined {
  return enrollments.find(
    item =>
      item.challenge_id === challengeId &&
      item.end_date >= today &&
      (item.status === 'active' || item.status === 'completed')
  );
}

export function challengeRequirement(challenge: Challenge): string {
  const activity =
    challenge.metric === 'minutes'
      ? 'active minutes'
      : challenge.metric === 'exercise_reps'
        ? `${challenge.exercise || 'exercise'} reps`
        : 'workouts';

  return `${challenge.target} ${activity} • ${challenge.period}`;
}