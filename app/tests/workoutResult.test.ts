import { describe, expect, it, vi } from 'vitest';

// the real file talks to Supabase through React Native storage, which doesn't exist in a test
const from = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/supabase', () => ({ supabase: { from } }));

import { levelUpDetails, medalLines, noXpReason, xpLines } from '../src/lib/workoutResult';
import { fetchRewardNames, repeatDetails, toReward } from '../src/lib/workouts';
import type { RewardNames, SavedWorkout } from '../src/lib/workouts';
import { PROFILE_THEMES } from '../src/theme/profileThemes';
import { LEVEL_UNLOCKS } from '../../backend/supabase/functions/_shared/gamification/levels';

const NO_NAMES: RewardNames = { challenges: {}, achievements: {} };
const NAMES: RewardNames = {
  challenges: { squats_50: '50 squat day' },
  achievements: {
    first_workout: { name: 'First Step', category: 'medal' },
    breezy: { name: 'Breezy', category: 'challenge' },
  },
};

// what log-workout sends back, see backend/README.md
const answer = {
  workoutId: 'abc',
  earnedXp: true,
  xpGained: 120,
  xpEvents: [
    { amount: 50, reason: 'workout' },
    { amount: 5, reason: 'streak_bonus' },
    { amount: 40, reason: 'challenge:squats_50' },
    { amount: 25, reason: 'achievement:first_workout' },
  ],
  totalXp: 120,
  level: { level: 2, rank: 'Starter', xpIntoLevel: 20, xpForNextLevel: 200 },
  levelBefore: 1,
  levelAfter: 2,
  leveledUp: true,
  unlocks: [],
  streak: { current: 1, best: 1 },
  newAchievements: ['first_workout'],
};

describe('toReward', () => {
  it('passes on what the result screen needs', () => {
    expect(toReward(answer)).toEqual({
      earnedXp: true,
      xpGained: 120,
      xpEvents: answer.xpEvents,
      totalXp: 120,
      leveledUp: true,
      level: 2,
      levelBefore: 1,
      streak: 1,
      newAchievements: ['first_workout'],
    });
  });

  it('copes with missing fields', () => {
    expect(toReward(null)).toMatchObject({ earnedXp: false, xpGained: 0, xpEvents: [], leveledUp: false, streak: 0 });
    expect(toReward({ xpEvents: [{ amount: 50, reason: 'workout' }, { amount: 'x' }, null] })).toMatchObject({
      earnedXp: true,
      xpGained: 50,
      xpEvents: [{ amount: 50, reason: 'workout' }],
    });
    expect(toReward({ leveledUp: true, levelAfter: 5 })).toMatchObject({ level: 5, levelBefore: 4 });
  });
});

describe('fetchRewardNames', () => {
  it('asks for nothing when there is no challenge or medal', async () => {
    from.mockClear();
    const reward = toReward({ xpEvents: [{ amount: 50, reason: 'workout' }] });
    expect(await fetchRewardNames(reward)).toEqual(NO_NAMES);
    expect(from).not.toHaveBeenCalled();
  });

  it('looks up the names by id', async () => {
    const rows: Record<string, unknown[]> = {
      challenges: [{ id: 'squats_50', name: '50 squat day' }],
      achievements: [{ id: 'first_workout', name: 'First Step', category: 'medal' }],
    };
    from.mockImplementation((table: string) => ({
      select: () => ({ in: async () => ({ data: rows[table], error: null }) }),
    }));
    expect(await fetchRewardNames(toReward(answer))).toEqual({
      challenges: { squats_50: '50 squat day' },
      achievements: { first_workout: { name: 'First Step', category: 'medal' } },
    });
  });

  it('still works when the lookup fails', async () => {
    from.mockImplementation(() => ({ select: () => ({ in: async () => { throw new Error('offline'); } }) }));
    expect(await fetchRewardNames(toReward(answer))).toEqual(NO_NAMES);
  });
});

describe('xpLines', () => {
  it('has one line per event in plain words', () => {
    expect(xpLines(toReward(answer), NAMES)).toEqual([
      { label: 'Workout', amount: 50 },
      { label: 'Streak bonus', amount: 5 },
      { label: 'Challenge: 50 squat day', amount: 40 },
      { label: 'First Step medal', amount: 25 },
    ]);
  });

  it('names goals and the long challenges', () => {
    const xpEvents = [
      { amount: 30, reason: 'goal:workouts_per_week' },
      { amount: 50, reason: 'goal:streak' },
      { amount: 200, reason: 'achievement:breezy' },
    ];
    expect(xpLines({ xpEvents, xpGained: 280 }, NAMES).map(line => line.label)).toEqual([
      'Weekly workouts goal', 'Streak goal', 'Challenge: Breezy',
    ]);
  });

  it('never shows a raw id', () => {
    const reasons = ['challenge:squats_50', 'achievement:first_workout', 'goal:new_kind', 'some_new_reason'];
    const xpEvents = reasons.map(reason => ({ amount: 10, reason }));
    const labels = xpLines({ xpEvents, xpGained: 40 }, NO_NAMES).map(line => line.label);
    expect(labels).toEqual(['Challenge finished', 'New medal', 'Goal reached', 'Bonus']);
  });

  it('shows the total when there is no breakdown', () => {
    expect(xpLines({ xpEvents: [], xpGained: 55 }, NO_NAMES)).toEqual([{ label: 'This workout', amount: 55 }]);
    expect(xpLines({ xpEvents: [], xpGained: 0 }, NO_NAMES)).toEqual([]);
  });
});

describe('noXpReason', () => {
  it('says which rule it was', () => {
    expect(noXpReason(true, 30)).toBeNull();
    expect(noXpReason(false, 9)).toContain('under 10 minutes');
    expect(noXpReason(false, 10)).toContain('2 workouts that day');
    expect(noXpReason(false)).toContain('up to 2 a day');
  });
});

describe('medalLines', () => {
  it('uses the name, or a plain one if it is unknown', () => {
    expect(medalLines(['first_workout', 'breezy', 'mystery_id'], NAMES)).toEqual([
      { id: 'first_workout', name: 'First Step', isChallenge: false },
      { id: 'breezy', name: 'Breezy', isChallenge: true },
      { id: 'mystery_id', name: 'New medal', isChallenge: false },
    ]);
  });
});

describe('levelUpDetails', () => {
  const labels = (before: number, after: number) => levelUpDetails(before, after).unlocked.map(unlock => unlock.label);

  it('shows the next unlock when nothing unlocked', () => {
    expect(levelUpDetails(1, 2)).toEqual({ level: 2, newRank: null, unlocked: [], next: 'Next at level 5: Flare frame' });
  });

  it('lists every reward at level 15, and the new rank', () => {
    const up = levelUpDetails(14, 15);
    expect(up.newRank).toBe('Athlete');
    expect(labels(14, 15).sort()).toEqual(['Aurora frame', 'Aurora theme', 'Electric avatar']);
    expect(up.next).toBeNull();
  });

  it('covers every level when several were gained at once', () => {
    expect(labels(4, 10)).toEqual(['Flare frame', 'Orbit frame']);
    expect(levelUpDetails(4, 10).newRank).toBe('Grinder');
  });

  it('joins several next rewards, and has none left at the end', () => {
    expect(levelUpDetails(15, 16).next).toBe('Next at level 20: Abyss theme and Aqua avatar');
    expect(levelUpDetails(25, 26)).toMatchObject({ unlocked: [], next: null });
  });

  it('the backend unlock list matches the themes in the app', () => {
    expect(LEVEL_UNLOCKS).toEqual(
      PROFILE_THEMES.filter(theme => theme.minimumLevel > 1)
        .map(theme => ({ level: theme.minimumLevel, unlock: `theme:${theme.id}` }))
    );
  });
});

describe('repeatDetails', () => {
  const workout: SavedWorkout = {
    id: '1', name: 'Boxing', minutes: 40, xpEarned: 50, date: '2026-12-01', startedAt: '07:30',
    workoutType: 'Other', outdoor: true, intensity: 'Hard', notes: 'private',
    exercises: [{ id: 0, name: 'Jab', sets: 3, reps: 0, weight: 0 }],
  };

  it('copies the workout without the date, time or notes', () => {
    expect(repeatDetails(workout)).toEqual({
      workoutType: 'Other', name: 'Boxing', minutes: '40', outdoor: true, intensity: 'Hard',
      exercises: [{ id: 1, name: 'Jab', sets: '3', reps: '', weight: '' }],
    });
  });

  it('leaves the name empty for the other types', () => {
    expect(repeatDetails({ ...workout, workoutType: 'Cardio', exercises: undefined })).toMatchObject({ name: '', exercises: [] });
  });
});
