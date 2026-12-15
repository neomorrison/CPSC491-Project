import { beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for the Supabase client. It records every update and answers reads with `row`.
const fake = vi.hoisted(() => {
  type Answer = { data: unknown; error: { message: string } | null };
  type Update = { values: Record<string, unknown>; filters: string[] };

  const state = {
    row: {} as Record<string, unknown>,
    updates: [] as Update[],
    // one entry per update, null when it should work
    errors: [] as ({ message: string } | null)[],
    workouts: [] as { id: string }[],
    workoutsError: null as { message: string } | null,
  };

  function query(answer: Answer, filters: string[] = []) {
    const chain = {
      select: () => chain,
      single: () => chain,
      limit: () => chain,
      // no row when the "onboarded_at is null" filter doesn't match
      maybeSingle() {
        if (!answer.error && filters.includes('onboarded_at is null') && state.row.onboarded_at !== null) {
          answer = { data: null, error: null };
        }
        return chain;
      },
      eq(column: string, value: unknown) {
        filters.push(column + '=' + String(value));
        return chain;
      },
      is(column: string, value: unknown) {
        filters.push(column + ' is ' + String(value));
        return chain;
      },
      // awaiting the query gives the answer, like the real client
      then(resolve: (answer: Answer) => unknown) {
        return Promise.resolve(answer).then(resolve);
      },
    };
    return chain;
  }

  const supabase = {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
    from: (table: string) => ({
      select: () => query(table === 'workouts'
        ? { data: state.workoutsError ? null : state.workouts, error: state.workoutsError }
        : { data: state.row, error: null }),
      update(values: Record<string, unknown>) {
        const update: Update = { values, filters: [] };
        state.updates.push(update);
        const error = state.errors.shift() ?? null;
        return query({ data: error ? null : { ...state.row, ...values }, error }, update.filters);
      },
    }),
  };

  const stored = new Map<string, string>();
  const storage = {
    getItem: vi.fn(async (key: string) => stored.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      stored.set(key, value);
    }),
  };

  return { state, supabase, stored, storage };
});

vi.mock('../src/lib/supabase', () => ({ supabase: fake.supabase }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: fake.storage }));

import {
  daysSummary,
  loadOnboardingSkipped,
  saveOnboardingSkipped,
  saveProblem,
  shouldShowOnboarding,
  stepProblem,
  toggleDay,
} from '../src/lib/onboarding';
import { aiAccessLabel, fetchProfile, hasWorkouts, updateProfile } from '../src/lib/profile';

const newRow = {
  display_name: 'Sam',
  experience: null,
  planned_days: [],
  theme: 'default',
  onboarded_at: null,
  time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
};

const answers = { displayName: 'Sam', experience: 'Beginner', plannedDays: ['mon', 'wed'] };

beforeEach(() => {
  fake.state.row = { ...newRow };
  fake.state.updates = [];
  fake.state.errors = [];
  fake.state.workouts = [];
  fake.state.workoutsError = null;
  fake.stored.clear();
});

describe('shouldShowOnboarding', () => {
  it('shows for a new user with no planned days', () => {
    expect(shouldShowOnboarding({ onboarded: false, plannedDays: [] }, false)).toBe(true);
  });

  it('stays away once they finished, picked days or skipped', () => {
    expect(shouldShowOnboarding({ onboarded: true, plannedDays: [] }, false)).toBe(false);
    expect(shouldShowOnboarding({ onboarded: false, plannedDays: ['mon'] }, false)).toBe(false);
    expect(shouldShowOnboarding({ onboarded: false, plannedDays: [] }, true)).toBe(false);
  });
});

describe('the skipped flag', () => {
  it('is remembered for that user only', async () => {
    expect(await loadOnboardingSkipped('user-1')).toBe(false);

    await saveOnboardingSkipped('user-1');

    expect(await loadOnboardingSkipped('user-1')).toBe(true);
    expect(await loadOnboardingSkipped('user-2')).toBe(false);
  });

  it('does not block the app when storage fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fake.storage.getItem.mockRejectedValueOnce(new Error('storage full'));
    fake.storage.setItem.mockRejectedValueOnce(new Error('storage full'));

    expect(await loadOnboardingSkipped('user-1')).toBe(false);
    await expect(saveOnboardingSkipped('user-1')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});

describe('the steps', () => {
  it('needs a name of 1 to 60 characters', () => {
    expect(stepProblem('name', { ...answers, displayName: '   ' })).not.toBe('');
    expect(stepProblem('name', { ...answers, displayName: 'a'.repeat(61) })).not.toBe('');
    expect(stepProblem('name', { ...answers, displayName: 'a'.repeat(60) })).toBe('');
  });

  it('needs one of the experience levels', () => {
    expect(stepProblem('experience', { ...answers, experience: '' })).not.toBe('');
    expect(stepProblem('experience', answers)).toBe('');
  });

  it('needs at least one day', () => {
    expect(stepProblem('days', { ...answers, plannedDays: [] })).not.toBe('');
    expect(stepProblem('days', { ...answers, plannedDays: ['sun'] })).toBe('');
  });

  it('adds and removes days in week order', () => {
    expect(toggleDay(['wed'], 'mon')).toEqual(['mon', 'wed']);
    expect(toggleDay(['mon', 'wed'], 'sun')).toEqual(['mon', 'wed', 'sun']);
    expect(toggleDay(['mon', 'wed'], 'wed')).toEqual(['mon']);
  });

  it('counts the days', () => {
    expect(daysSummary(0)).toBe('Pick at least one day');
    expect(daysSummary(1)).toBe('1 day a week');
    expect(daysSummary(3)).toBe('3 days a week');
  });

  it('explains a lost connection and keeps other messages', () => {
    expect(saveProblem({ message: 'TypeError: Failed to fetch' })).toContain('Check your connection');
    expect(saveProblem({ message: 'TypeError: Load failed' })).toContain('Check your connection'); // Safari
    expect(saveProblem(new Error('Please sign in again.'))).toBe('Please sign in again.');
  });
});

describe('the saved profile', () => {
  it('says if the user finished setup', async () => {
    expect((await fetchProfile()).onboarded).toBe(false);

    fake.state.row = { ...newRow, onboarded_at: '2026-12-01T10:00:00Z' };
    expect((await fetchProfile()).onboarded).toBe(true);
  });

  it('saves the answers and marks setup as done in one update', async () => {
    const saved = await updateProfile(answers);

    expect(saved).toMatchObject({ ...answers, onboarded: true });
    expect(fake.state.updates).toHaveLength(1);

    const [first] = fake.state.updates;
    expect(first.values).toMatchObject({
      display_name: 'Sam',
      experience: 'beginner',
      planned_days: ['mon', 'wed'],
    });
    expect(first.values.onboarded_at).toBeTruthy();
    expect(first.values.time_zone).toBeTruthy();
    expect(first.filters).toEqual(['id=user-1', 'onboarded_at is null']);
  });

  it('does not set the onboarding date again on a later save', async () => {
    fake.state.row = { ...newRow, onboarded_at: '2026-12-01T10:00:00Z' };

    expect(await updateProfile(answers)).toMatchObject({ ...answers, onboarded: true });
    expect(fake.state.updates[1].values).toEqual({
      display_name: 'Sam',
      experience: 'beginner',
      planned_days: ['mon', 'wed'],
    });
  });

  it('keeps the time zone the same as the phone', async () => {
    await fetchProfile();
    expect(fake.state.updates).toHaveLength(0);

    fake.state.row = { ...newRow, time_zone: 'Antarctica/Troll' };
    await fetchProfile();
    expect(fake.state.updates[0].values).toEqual({ time_zone: newRow.time_zone });
  });

  it('knows if the account was already in use', async () => {
    expect(await hasWorkouts()).toBe(false);

    fake.state.workouts = [{ id: 'w1' }];
    expect(await hasWorkouts()).toBe(true);

    // not sure counts as yes, so an old account never gets the setup by mistake
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fake.state.workoutsError = { message: 'network down' };
    expect(await hasWorkouts()).toBe(true);
    warn.mockRestore();
  });

  it('does not mark setup as done when the answers were not saved', async () => {
    fake.state.errors = [{ message: 'network down' }];

    await expect(updateProfile(answers)).rejects.toMatchObject({ message: 'network down' });
    expect(fake.state.updates).toHaveLength(1);
  });
});

describe('aiAccessLabel', () => {
  it('says what assistants may do', () => {
    expect(aiAccessLabel({ canRead: false, canMakePlans: false })).toBe('Off');
    expect(aiAccessLabel({ canRead: true, canMakePlans: false })).toBe('Can read your data');
    expect(aiAccessLabel({ canRead: false, canMakePlans: true })).toBe('Can suggest plans');
    expect(aiAccessLabel({ canRead: true, canMakePlans: true })).toBe('Can read your data and suggest plans');
  });
});
