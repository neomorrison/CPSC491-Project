import { beforeAll, describe, expect, it, vi } from 'vitest';
import { medalDate, medalProgress } from '../src/lib/medalProgress';
import type { MedalRule, MedalWorkout, StreakInfo } from '../src/lib/medalProgress';

// The real check from the backend, so the hints can't drift away from what unlocks a medal.
// The path is in a variable because tsc doesn't accept the backend's .ts imports.
type IsUnlocked = (def: unknown, stats: unknown) => boolean;
let isUnlocked: IsUnlocked;
beforeAll(async () => {
  const backend = '../../backend/supabase/functions/_shared/gamification/achievements.ts';
  isUnlocked = (await vi.importActual<{ isUnlocked: IsUnlocked }>(backend)).isUnlocked;
});

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const NO_STREAK: StreakInfo = { current: 0, best: 0, plannedDays: 3 };

function workout(date: string, type = 'strength', more: Partial<MedalWorkout> = {}): MedalWorkout {
  return { date, type, outdoor: false, startedAt: null, ...more };
}

// one workout on each of the next days, starting at start
function everyDay(start: string, days: number, type: string): MedalWorkout[] {
  const [year, month, day] = start.split('-').map(Number);
  return Array.from({ length: days }, (_item, i) => {
    const date = new Date(year, month - 1, day + i);
    const key = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
    return workout(key, type);
  });
}

// Mon, Wed and Fri of the week that starts on this Monday
function fullWeek(monday: string): MedalWorkout[] {
  const days = everyDay(monday, 5, 'strength');
  return [days[0], days[2], days[4]];
}

// every medal and challenge in the achievements table, plus smaller targets so the
// histories below land on both sides of them
const RULES: MedalRule[] = [
  { kind: 'total_workouts', count: 1 },
  { kind: 'total_workouts', count: 10 },
  { kind: 'total_workouts', count: 100 },
  { kind: 'streak', days: 12 },
  { kind: 'early_bird', count: 1, beforeHour: 8 },
  { kind: 'early_bird', count: 3, beforeHour: 8 },
  { kind: 'outdoor', count: 1 },
  { kind: 'outdoor', count: 12 },
  { kind: 'workout_type', types: ['yoga', 'pilates'], count: 1 },
  { kind: 'workout_type', types: ['yoga', 'pilates'], count: 6 },
  { kind: 'planned_weeks', weeks: 1 },
  { kind: 'planned_weeks', weeks: 3 },
  { kind: 'type_days_in_a_row', types: ['yoga', 'pilates', 'mobility'], days: 14 },
  { kind: 'type_days_in_a_row', types: ['cardio'], days: 7 },
  { kind: 'type_days', types: ['walking'], days: 30 },
  { kind: 'type_days', types: ['walking'], days: 5 },
];

const HISTORIES: Record<string, { workouts: MedalWorkout[]; streak?: StreakInfo }> = {
  'nothing logged': { workouts: [] },
  'one early hike': { workouts: [workout('2026-11-02', 'hiking', { startedAt: '07:59:00' })] },
  'one workout at 8 exactly': { workouts: [workout('2026-11-02', 'cardio', { startedAt: '08:00' })] },
  'no type saved': { workouts: [{ date: '2026-11-02' }, { date: '2026-11-03', type: null }] },
  'cardio 6 days in a row': { workouts: everyDay('2026-11-01', 6, 'cardio') },
  'cardio 7 days in a row over a clock change': { workouts: everyDay('2026-10-29', 7, 'cardio') },
  'cardio with a gap': {
    workouts: [...everyDay('2026-11-01', 4, 'cardio'), ...everyDay('2026-11-06', 4, 'cardio')],
  },
  'newest first, twice a day': {
    workouts: [...everyDay('2026-12-28', 7, 'cardio'), ...everyDay('2026-12-28', 7, 'yoga')].reverse(),
  },
  'yoga, pilates and mobility 14 days in a row': {
    workouts: [
      ...everyDay('2026-11-01', 5, 'yoga'),
      ...everyDay('2026-11-06', 5, 'pilates'),
      ...everyDay('2026-11-11', 4, 'mobility'),
    ],
  },
  '30 walks on one day': { workouts: Array.from({ length: 30 }, () => workout('2026-11-02', 'walking')) },
  '30 days of walks outside': {
    workouts: everyDay('2026-02-10', 30, 'walking').map(item => ({ ...item, outdoor: true })),
  },
  '3 planned weeks': {
    workouts: [...fullWeek('2026-11-02'), ...fullWeek('2026-11-09'), ...fullWeek('2026-11-16')],
  },
  '3 planned weeks over new year': {
    workouts: [...fullWeek('2026-12-21'), ...fullWeek('2026-12-28'), ...fullWeek('2027-01-04')],
  },
  'a short week in the middle': {
    workouts: [...fullWeek('2026-11-02'), ...fullWeek('2026-11-09').slice(1), ...fullWeek('2026-11-16')],
  },
  'an empty week in the middle': {
    workouts: [...fullWeek('2026-11-02'), ...fullWeek('2026-11-09'), ...fullWeek('2026-11-23')],
  },
  'monday, saturday and sunday of one week': {
    workouts: [workout('2026-11-02'), workout('2026-11-07'), workout('2026-11-08')],
  },
  'three days split between two weeks': {
    workouts: [workout('2026-11-07'), workout('2026-11-08'), workout('2026-11-09')],
  },
  'no planned days': {
    workouts: [...fullWeek('2026-11-02'), ...fullWeek('2026-11-09'), ...fullWeek('2026-11-16')],
    streak: { current: 3, best: 4, plannedDays: 0 },
  },
  'best streak of 12': { workouts: [workout('2026-11-02')], streak: { current: 1, best: 12, plannedDays: 7 } },
  'streak of 11': { workouts: [workout('2026-11-02')], streak: { current: 11, best: 11, plannedDays: 1 } },
};

describe('medalProgress counts like the backend', () => {
  for (const [name, { workouts, streak = NO_STREAK }] of Object.entries(HISTORIES)) {
    it(name, () => {
      for (const rule of RULES) {
        const unlocked = isUnlocked(
          { id: 'test', name: 'Test', rule, xpReward: 25 },
          {
            workouts: workouts.map(item => ({ ...item, minutes: 30, earnedXp: true })),
            currentStreak: streak.current,
            bestStreak: streak.best,
            plannedDays: WEEKDAYS.slice(0, streak.plannedDays),
          }
        );
        const result = medalProgress(rule, workouts, streak);
        const full = result !== null && result.current >= result.target;
        expect({ rule, full }).toEqual({ rule, full: unlocked });
      }
    });
  }

  // The checks above only see full or not full. This one compares the exact number: the
  // backend has to unlock at that target and not at one more.
  it('gives the exact count', () => {
    const { workouts } = HISTORIES['cardio with a gap'];
    const rules: ((n: number) => MedalRule)[] = [
      n => ({ kind: 'total_workouts', count: n }),
      n => ({ kind: 'type_days', types: ['cardio'], days: n }),
      n => ({ kind: 'type_days_in_a_row', types: ['cardio'], days: n }),
      n => ({ kind: 'planned_weeks', weeks: n }),
    ];
    const stats = { workouts, currentStreak: 0, bestStreak: 0, plannedDays: ['mon', 'wed', 'fri'] };
    for (const make of rules) {
      const current = medalProgress(make(50), workouts, NO_STREAK)?.current ?? 0;
      expect(current).toBeGreaterThan(0);
      expect(isUnlocked({ rule: make(current) }, stats)).toBe(true);
      expect(isUnlocked({ rule: make(current + 1) }, stats)).toBe(false);
    }
  });
});

describe('medalProgress labels', () => {
  const walks = everyDay('2026-11-01', 7, 'walking');

  it('says how far along they are', () => {
    expect(medalProgress({ kind: 'total_workouts', count: 10 }, walks, NO_STREAK)).toEqual({
      current: 7,
      target: 10,
      label: '7 of 10 workouts',
    });
    expect(medalProgress({ kind: 'outdoor', count: 1 }, walks, NO_STREAK)?.label).toBe('0 of 1 outdoor workout');
    expect(medalProgress({ kind: 'type_days', types: ['walking'], days: 30 }, walks, NO_STREAK)?.label)
      .toBe('7 of 30 days');
    expect(medalProgress({ kind: 'streak', days: 12 }, walks, { current: 2, best: 5, plannedDays: 3 })?.label)
      .toBe('Best streak: 5 of 12 days');
    expect(medalProgress({ kind: 'planned_weeks', weeks: 3 }, fullWeek('2026-11-02'), NO_STREAK)?.label)
      .toBe('Best run: 1 of 3 weeks');
  });

  it('never goes over the target', () => {
    expect(medalProgress({ kind: 'total_workouts', count: 5 }, walks, NO_STREAK)?.label).toBe('5 of 5 workouts');
  });

  it('is null when the app cannot know', () => {
    const noPlan = { current: 0, best: 0, plannedDays: 0 };
    expect(medalProgress({ kind: 'good_form', reps: 5 }, walks, NO_STREAK)).toBeNull();
    expect(medalProgress({ kind: 'something_new', count: 5 }, walks, NO_STREAK)).toBeNull();
    expect(medalProgress({ kind: 'total_workouts' }, walks, NO_STREAK)).toBeNull();
    expect(medalProgress({ kind: 'planned_weeks', weeks: 3 }, walks, noPlan)).toBeNull();
    expect(medalProgress(undefined, walks, NO_STREAK)).toBeNull();
  });
});

describe('medalDate', () => {
  it('uses the date on this device', () => {
    expect(medalDate(new Date(2026, 10, 12, 23, 30).toISOString())).toBe('Nov 12, 2026');
    expect(medalDate(new Date(2026, 0, 1, 0, 5).toISOString())).toBe('Jan 1, 2026');
  });

  it('is empty for something that is not a date', () => {
    expect(medalDate('')).toBe('');
  });
});
