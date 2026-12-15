import { AVATAR_LEVELS, AVATARS, FRAME_LEVELS, FRAMES } from '../theme/profileRewards';
import { PROFILE_THEMES } from '../theme/profileThemes';
import { rankFor } from './workouts';
import type { RewardNames, WorkoutReward, XpEvent } from './workouts';

// What the "Workout saved" and "Level up" pages say. The backend already decided the
// XP, this only turns its answer into words.

// same numbers as XP in the backend (xp.ts)
const MIN_MINUTES_FOR_XP = 10;
const XP_WORKOUTS_PER_DAY = 2;

export type XpLine = { label: string; amount: number };

const GOAL_LABELS: Record<string, string> = {
  workouts_per_week: 'Weekly workouts goal',
  minutes_per_week: 'Weekly minutes goal',
  active_days_per_week: 'Weekly active days goal',
  streak: 'Streak goal',
  total_workouts: 'Total workouts goal',
};

// "challenge:squats_50" in words. Never returns the raw id, even for one we don't know.
function xpLabel(reason: string, names: RewardNames): string {
  const [kind, id = ''] = reason.split(':');

  if (kind === 'workout') return 'Workout';
  if (kind === 'streak_bonus') return 'Streak bonus';
  if (kind === 'challenge') {
    const name = names.challenges[id];
    return name ? `Challenge: ${name}` : 'Challenge finished';
  }
  if (kind === 'goal') return GOAL_LABELS[id] ?? 'Goal reached';
  if (kind === 'achievement') {
    const medal = names.achievements[id];
    if (!medal) return 'New medal';
    // the long challenges are saved as achievements too
    return medal.category === 'challenge' ? `Challenge: ${medal.name}` : `${medal.name} medal`;
  }
  return 'Bonus';
}

export function xpLines(reward: Pick<WorkoutReward, 'xpEvents' | 'xpGained'>, names: RewardNames): XpLine[] {
  const events: XpEvent[] = reward.xpEvents.filter(event => event.amount !== 0);
  // no breakdown from the server, so show the total as one line
  if (events.length === 0 && reward.xpGained > 0) {
    return [{ label: 'This workout', amount: reward.xpGained }];
  }
  return events.map(event => ({ label: xpLabel(event.reason, names), amount: event.amount }));
}

// Why the workout itself earned nothing, or null if it did. It can still have XP from a
// goal or medal. The backend only has two reasons, so if it was long enough it was the daily limit.
export function noXpReason(earnedXp: boolean, minutes?: number): string | null {
  if (earnedXp) return null;
  if (minutes === undefined) {
    return `Workouts earn XP when they are ${MIN_MINUTES_FOR_XP} minutes or longer, up to ${XP_WORKOUTS_PER_DAY} a day.`;
  }
  if (minutes < MIN_MINUTES_FOR_XP) {
    return `Workouts under ${MIN_MINUTES_FOR_XP} minutes are saved but don't earn workout XP.`;
  }
  return `You already earned XP from ${XP_WORKOUTS_PER_DAY} workouts that day. This one is saved in your history.`;
}

export type EarnedMedalLine = { id: string; name: string; isChallenge: boolean };

export function medalLines(ids: string[], names: RewardNames): EarnedMedalLine[] {
  return ids.map(id => ({
    id,
    name: names.achievements[id]?.name ?? 'New medal',
    isChallenge: names.achievements[id]?.category === 'challenge',
  }));
}

export type Unlock = {
  key: string;
  label: string; // "Aurora theme"
  level: number;
  colors: readonly [string, string, ...string[]];
};

// Everything in Appearance that needs a level. Level 1 items are there from the start.
const UNLOCKS: Unlock[] = [
  ...PROFILE_THEMES.map(theme => ({
    key: `theme-${theme.id}`,
    label: `${theme.name} theme`,
    level: theme.minimumLevel,
    colors: theme.colors,
  })),
  ...AVATARS.map(avatar => ({
    key: `avatar-${avatar.id}`,
    label: `${avatar.name} avatar`,
    level: AVATAR_LEVELS[avatar.id] ?? 1,
    colors: avatar.colors,
  })),
  ...FRAMES.map(frame => ({
    key: `frame-${frame.id}`,
    label: `${frame.name} frame`,
    level: FRAME_LEVELS[frame.id] ?? 1,
    colors: frame.colors,
  })),
]
  .filter(unlock => unlock.level > 1)
  .sort((a, b) => a.level - b.level);

// "Aurora theme", "Aurora theme and Aurora frame", "A, B and C"
function joinWords(words: string[]): string {
  if (words.length < 2) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

export type LevelUp = {
  level: number;
  newRank: string | null; // only when the rank changed
  unlocked: Unlock[]; // everything from the old level (not included) up to the new one
  next: string | null; // shown when nothing unlocked. null if they have it all
};

export function levelUpDetails(levelBefore: number, level: number): LevelUp {
  const rank = rankFor(level);
  const unlocked = UNLOCKS.filter(unlock => unlock.level > levelBefore && unlock.level <= level);

  let next: string | null = null;
  const nextLevel = UNLOCKS.find(unlock => unlock.level > level)?.level;
  if (unlocked.length === 0 && nextLevel !== undefined) {
    const labels = UNLOCKS.filter(unlock => unlock.level === nextLevel).map(unlock => unlock.label);
    next = `Next at level ${nextLevel}: ${joinWords(labels)}`;
  }

  return { level, newRank: rank === rankFor(levelBefore) ? null : rank, unlocked, next };
}
