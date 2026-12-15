import { beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for the Supabase client. It records the table and filters of every query and
// answers with the queued rows.
const fake = vi.hoisted(() => {
  const state = { calls: [] as string[][], rows: [] as unknown[] };

  function from(table: string) {
    const call = [table];
    state.calls.push(call);
    const query = {
      select: () => query,
      order: () => query,
      delete: () => {
        call.push('delete');
        return query;
      },
      eq: (column: string, value: unknown) => {
        call.push(column + '=' + String(value));
        return query;
      },
      // awaiting the query gives the answer, like the real client
      then: (resolve: (answer: unknown) => unknown) =>
        Promise.resolve({ data: state.rows, error: null }).then(resolve),
    };
    return query;
  }

  const auth = { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) };
  return { state, supabase: { auth, from } };
});
vi.mock('../src/lib/supabase', () => ({ supabase: fake.supabase }));

import {
  completedTabGoals,
  deleteGoal,
  fetchCompletedGoals,
  goalDoneLabel,
  GOAL_TYPES,
  groupGoals,
  isGoalDone,
  starterGoals,
} from '../src/lib/goals';
import type { Goal, GoalType } from '../src/lib/goals';

function goal(type: GoalType, changes: Partial<Goal> = {}): Goal {
  const info = GOAL_TYPES.find(item => item.type === type)!;
  return {
    id: type,
    type,
    label: info.label,
    name: null,
    target: 5,
    progress: 0,
    doneThisWeek: false,
    weekly: info.weekly,
    groupId: null,
    ...changes,
  };
}

beforeEach(() => {
  fake.state.calls = [];
  fake.state.rows = [];
});

describe('isGoalDone', () => {
  it('a weekly goal is done once it is hit', () => {
    expect(isGoalDone(goal('workouts_per_week', { progress: 4 }))).toBe(false);
    expect(isGoalDone(goal('workouts_per_week', { progress: 5 }))).toBe(true);
  });

  it('a new or raised weekly goal is not done because the old one was hit this week', () => {
    expect(isGoalDone(goal('workouts_per_week', { progress: 0, doneThisWeek: true }))).toBe(false);
    expect(isGoalDone(goal('workouts_per_week', { progress: 4, doneThisWeek: true }))).toBe(false);
  });

  it('a new milestone is not done just because an older one was finished this week', () => {
    const fresh = goal('total_workouts', { progress: 1, doneThisWeek: true });
    expect(isGoalDone(fresh)).toBe(false);
    expect(groupGoals([fresh])[0].done).toBe(false);
  });
});

describe('completedTabGoals', () => {
  it('has the weekly goals done this week and the finished milestones', () => {
    const active = [goal('workouts_per_week', { progress: 5 }), goal('minutes_per_week')];
    const finished = [goal('streak', { finished: true, progress: 5 })];
    expect(completedTabGoals(active, finished).map(item => item.id)).toEqual(['workouts_per_week', 'streak']);
  });

  it('shows a goal once when it is in both lists', () => {
    const both = completedTabGoals(
      [goal('streak', { progress: 5 })],
      [goal('streak', { progress: 5, finished: true })]
    );
    expect(both).toHaveLength(1);
    expect(both[0].finished).toBe(true);
  });

  it('labels the kinds differently', () => {
    expect(goalDoneLabel(goal('workouts_per_week', { progress: 5 }))).toBe('Done this week');
    expect(goalDoneLabel(goal('streak', { finished: true }))).toBe('Completed');
    expect(goalDoneLabel(goal('streak', { progress: 5 }))).toContain('Target reached');
  });
});

describe('fetchCompletedGoals', () => {
  it('asks for completed goals and shows them as full', async () => {
    fake.state.rows = [{
      goal_id: 'g1', type: 'streak', target: 7, name: null, progress: 2, done_this_week: false, group_id: null,
    }];
    const goals = await fetchCompletedGoals();
    expect(fake.state.calls).toEqual([['goal_progress', 'user_id=user-1', 'status=completed']]);
    expect(goals[0]).toMatchObject({ id: 'g1', progress: 7, target: 7, finished: true, weekly: false });
  });
});

describe('starterGoals', () => {
  it('starts with three simple ones', () => {
    expect(starterGoals([]).map(item => item.label)).toEqual([
      '3 workouts a week',
      '90 minutes a week',
      '25 total workouts',
    ]);
  });

  it('skips types with an active goal, and runs out when they have all five', () => {
    const types = starterGoals([goal('workouts_per_week')]).map(item => item.type);
    expect(types).toHaveLength(3);
    expect(types).not.toContain('workouts_per_week');
    expect(starterGoals(GOAL_TYPES.map(item => goal(item.type)))).toEqual([]);
  });

  it('stays inside the limits', () => {
    for (const info of GOAL_TYPES) {
      const others = GOAL_TYPES.filter(item => item.type !== info.type).map(item => goal(item.type));
      const [suggestion] = starterGoals(others);
      expect(suggestion.type).toBe(info.type);
      expect(suggestion.target).toBeGreaterThanOrEqual(info.min);
      expect(suggestion.target).toBeLessThanOrEqual(info.max);
    }
  });
});

describe('deleteGoal', () => {
  it('deletes only that goal', async () => {
    await deleteGoal('g1');
    expect(fake.state.calls).toEqual([['goals', 'delete', 'id=g1']]);
  });
});
