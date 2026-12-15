import { supabase } from './supabase';

// Goals for the Goals screen. The backend counts the progress and gives the XP
// (weekly goals: +30 XP every week you hit them, milestones: +50 XP once).
// Only workouts of 10+ minutes count, same as streaks.

export type GoalType =
  | 'workouts_per_week'
  | 'minutes_per_week'
  | 'active_days_per_week'
  | 'streak'
  | 'total_workouts';

// Everything the screen needs to show the choices. min and max are the same limits
// the database uses, so checking them here just gives a nicer message.
export const GOAL_TYPES: {
  type: GoalType;
  label: string;
  unit: string;
  weekly: boolean;
  min: number;
  max: number;
}[] = [
  { type: 'workouts_per_week', label: 'Workouts / week', unit: 'workouts', weekly: true, min: 1, max: 14 },
  { type: 'minutes_per_week', label: 'Minutes / week', unit: 'minutes', weekly: true, min: 10, max: 1500 },
  { type: 'active_days_per_week', label: 'Active days / week', unit: 'days', weekly: true, min: 1, max: 7 },
  { type: 'streak', label: 'Streak target', unit: 'days', weekly: false, min: 2, max: 365 },
  { type: 'total_workouts', label: 'Total workouts', unit: 'workouts', weekly: false, min: 1, max: 1000 },
];

export type Goal = {
  id: string;
  type: GoalType;
  label: string;
  name: string | null; // optional custom name
  target: number;
  progress: number; // this week for weekly goals, so far for milestones
  doneThisWeek: boolean; // weekly goals only
  weekly: boolean;
  groupId: string | null; // targets saved together as one goal share this
  finished?: boolean; // a milestone the backend marked completed, so it can't be edited
};

// One goal as the user sees it: a name and one or more targets.
// Old goals made one at a time are a group of one.
export type GoalGroup = {
  id: string; // the group_id, or the goal's own id if it has no group
  name: string | null;
  goals: Goal[];
  done: boolean; // every target is hit (this week for weekly ones)
};

export type GoalTarget = { type: GoalType; target: number };

// A target the form can fill in for people who don't know where to start
export type StarterGoal = GoalTarget & { label: string };

const STARTER_GOALS: StarterGoal[] = [
  { type: 'workouts_per_week', target: 3, label: '3 workouts a week' },
  { type: 'minutes_per_week', target: 90, label: '90 minutes a week' },
  { type: 'total_workouts', target: 25, label: '25 total workouts' },
  { type: 'active_days_per_week', target: 3, label: '3 active days a week' },
  { type: 'streak', target: 7, label: '7 day streak' },
];

// Up to 3 suggestions, skipping types they already have an active goal for
// (you can only have one active goal of each type)
export function starterGoals(activeGoals: Goal[]): StarterGoal[] {
  return STARTER_GOALS
    .filter(item => !activeGoals.some(goal => goal.type === item.type))
    .slice(0, 3);
}

// Is this goal hit? doneThisWeek is saved per goal type, so it can come from an older goal of
// the same type, or from before the target was raised. Only the progress counts.
export function isGoalDone(goal: Goal): boolean {
  return goal.finished === true || goal.progress >= goal.target;
}

// Everything for the Completed tab: active goals that are hit right now, then the milestones
// that are finished for good. If a goal got completed between the two requests it's in both
// lists, so the finished one wins.
export function completedTabGoals(activeGoals: Goal[], finishedGoals: Goal[]): Goal[] {
  const hit = activeGoals.filter(
    goal => isGoalDone(goal) && !finishedGoals.some(item => item.id === goal.id)
  );
  return [...hit, ...finishedGoals];
}

// The label under a goal in the Completed tab
export function goalDoneLabel(goal: Goal): string {
  if (goal.weekly) return 'Done this week';
  if (goal.finished) return 'Completed';
  // the backend finishes it and gives the XP when the next workout is logged
  return 'Target reached. Log your next workout to finish it.';
}

async function signedInUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();

  if (error) throw error;
  if (!data.user) throw new Error('Please sign in again.');

  return data.user.id;
}

function typeInfo(type: string) {
  return GOAL_TYPES.find(item => item.type === type) ?? GOAL_TYPES[0];
}

// The user's active goals with their progress
export async function fetchGoals(): Promise<Goal[]> {
  const userId = await signedInUserId();

  const { data, error } = await supabase
    .from('goal_progress')
    .select('goal_id, type, target, name, progress, done_this_week, group_id')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('start_date');

  if (error) throw error;

  return (data ?? []).map(row => ({
    id: row.goal_id,
    type: row.type,
    label: typeInfo(row.type).label,
    name: row.name,
    target: row.target,
    progress: row.progress,
    doneThisWeek: row.done_this_week,
    weekly: typeInfo(row.type).weekly,
    groupId: row.group_id,
  }));
}

// Puts the goals from fetchGoals into the groups they were made in, oldest first
export function groupGoals(goals: Goal[]): GoalGroup[] {
  const groups: GoalGroup[] = [];

  for (const goal of goals) {
    const id = goal.groupId ?? goal.id;
    let group = groups.find(item => item.id === id);
    if (!group) {
      group = { id, name: goal.name, goals: [], done: true };
      groups.push(group);
    }
    group.goals.push(goal);
    if (!isGoalDone(goal)) group.done = false;
  }

  return groups;
}

// Milestone goals the user finished (streak / total workouts). Weekly goals never
// get marked completed, they just reset every week.
export async function fetchCompletedGoals(): Promise<Goal[]> {
  const userId = await signedInUserId();

  const { data, error } = await supabase
    .from('goal_progress')
    .select('goal_id, type, target, name, progress, done_this_week, group_id')
    .eq('user_id', userId)
    .eq('status', 'completed')
    .order('start_date', { ascending: false });

  if (error) throw error;

  return (data ?? []).map(row => ({
    id: row.goal_id,
    type: row.type,
    label: typeInfo(row.type).label,
    name: row.name,
    target: row.target,
    progress: row.target, // a streak can drop after it's done, and total workouts keep going up
    doneThisWeek: true,
    weekly: false,
    groupId: row.group_id,
    finished: true,
  }));
}

// Makes a new goal. You can have one active goal of each type, and 5 at most.
export async function createGoal(type: GoalType, target: number, name?: string): Promise<void> {
  const userId = await signedInUserId();
  const info = typeInfo(type);

  if (!Number.isInteger(target) || target < info.min || target > info.max) {
    throw new Error(`${info.label} has to be a whole number from ${info.min} to ${info.max}.`);
  }

  const { error } = await supabase.from('goals').insert({
    user_id: userId,
    type,
    target,
    name: name?.trim() || null,
  });

  if (error) {
    // 23505 = there's already an active goal of this type
    if (error.code === '23505') {
      throw new Error(`You already have a ${info.label} goal. Change that one instead.`);
    }
    throw new Error(error.message); // for example "you can have at most 5 active goals"
  }
}

// a random id for a new group (same format as the database's uuids)
function newGroupId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const r = Math.floor(Math.random() * 16);
    return (char === 'x' ? r : (r % 4) + 8).toString(16);
  });
}

// Makes one goal with several targets, for example 3 workouts a week and 120 minutes
// a week. They all save together or none of them do. Each target still counts toward
// the 5 active goal limit, and you can't use a type you already have an active goal for.
export async function createGoalGroup(name: string, targets: GoalTarget[]): Promise<void> {
  const userId = await signedInUserId();

  if (targets.length === 0) throw new Error('Pick at least one target.');

  for (const item of targets) {
    const info = typeInfo(item.type);
    if (!Number.isInteger(item.target) || item.target < info.min || item.target > info.max) {
      throw new Error(`${info.label} has to be a whole number from ${info.min} to ${info.max}.`);
    }
    if (targets.filter(other => other.type === item.type).length > 1) {
      throw new Error(`${info.label} is in there twice.`);
    }
  }

  const groupId = newGroupId();
  // one insert for all the rows, so if one fails none get saved
  const { error } = await supabase.from('goals').insert(
    targets.map(item => ({
      user_id: userId,
      type: item.type,
      target: item.target,
      name: name.trim() || null,
      group_id: groupId,
    })),
  );

  if (error) {
    if (error.code === '23505') {
      throw new Error('You already have an active goal for one of those. Change that one instead.');
    }
    throw new Error(error.message);
  }
}

// Changes the number on a goal that's still active
export async function changeGoalTarget(goal: Goal, target: number): Promise<void> {
  const info = typeInfo(goal.type);

  if (!Number.isInteger(target) || target < info.min || target > info.max) {
    throw new Error(`${info.label} has to be a whole number from ${info.min} to ${info.max}.`);
  }

  const { error } = await supabase.from('goals').update({ target }).eq('id', goal.id);
  if (error) throw new Error(error.message);
}

// Stops a goal. It's archived instead of deleted so it shows in the Archived tab.
export async function removeGoal(goalId: string): Promise<void> {
  const { error } = await supabase.from('goals').update({ status: 'archived' }).eq('id', goalId);
  if (error) throw new Error(error.message);
}

// Archives every target in a goal group (pass GoalGroup.id)
export async function removeGoalGroup(groupId: string): Promise<void> {
  const { error } = await supabase
    .from('goals')
    .update({ status: 'archived' })
    .or(`group_id.eq.${groupId},id.eq.${groupId}`);
  if (error) throw new Error(error.message);
}

// Deletes a goal for good, active or archived. XP you already earned from it stays
// (XP is saved per goal type per week, so making it again doesn't pay out twice).
export async function deleteGoal(goalId: string): Promise<void> {
  const { error } = await supabase.from('goals').delete().eq('id', goalId);
  if (error) throw new Error(error.message);
}

// Deletes every target in a goal group for good (pass GoalGroup.id)
export async function deleteGoalGroup(groupId: string): Promise<void> {
  const { error } = await supabase
    .from('goals')
    .delete()
    .or(`group_id.eq.${groupId},id.eq.${groupId}`);
  if (error) throw new Error(error.message);
}
