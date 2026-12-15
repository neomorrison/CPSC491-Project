// Works out the small "7 of 10 workouts" hint on medals the user hasn't earned yet.
// The backend decides who earns a medal (achievements.ts in
// backend/supabase/functions/_shared/gamification). This only counts the same way, so
// the hint and the real unlock agree. tests/medalProgress.test.ts compares the two.

// the rule column of the achievements table
export type MedalRule = {
  kind: string;
  count?: number;
  days?: number;
  weeks?: number;
  reps?: number;
  beforeHour?: number;
  types?: string[];
};

export type MedalWorkout = {
  date: string; // YYYY-MM-DD
  type?: string | null; // the database value, for example 'yoga'
  outdoor?: boolean | null;
  startedAt?: string | null; // HH:MM or HH:MM:SS
};

export type StreakInfo = {
  current: number;
  best: number;
  plannedDays: number; // how many days a week they plan to work out
};

export type MedalProgress = { current: number; target: number; label: string };

// Whole days since 1970 for a calendar date. Date.UTC keeps daylight saving out of it.
function dayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / 86400000);
}

// Monday to Sunday share a number. Day 0 (Jan 1, 1970) was a Thursday, so +3 puts the
// start of each week on a Monday.
function weekNumber(date: string): number {
  return Math.floor((dayNumber(date) + 3) / 7);
}

// the longest run of back to back numbers, for days or weeks in a row
function longestRun(numbers: number[]): number {
  const all = new Set(numbers);
  let longest = 0;
  for (const start of all) {
    if (all.has(start - 1)) continue; // only count from the first one in a run
    let run = 1;
    while (all.has(start + run)) run++;
    if (run > longest) longest = run;
  }
  return longest;
}

// the different dates with a workout of one of these types
function datesWithType(workouts: MedalWorkout[], types: string[]): string[] {
  const dates = workouts
    .filter(item => item.type && types.includes(item.type))
    .map(item => item.date);
  return [...new Set(dates)];
}

// the longest run of weeks with at least as many workout days as they planned
function plannedWeeksInARow(workouts: MedalWorkout[], plannedDays: number): number {
  const datesInWeek = new Map<number, Set<string>>();
  for (const item of workouts) {
    const week = weekNumber(item.date);
    const dates = datesInWeek.get(week) ?? new Set<string>();
    dates.add(item.date);
    datesInWeek.set(week, dates);
  }
  const met = [...datesInWeek].filter(([, dates]) => dates.size >= plannedDays);
  return longestRun(met.map(([week]) => week));
}

// "7 of 10 workouts". The number never goes over the target: a medal can be ready but not
// handed out until the next workout is logged, and "12 of 10" would look broken.
function progress(
  current: number,
  target: number | undefined,
  unit: string,
  prefix = ''
): MedalProgress | null {
  if (!target || target < 1) return null;
  const shown = Math.min(Math.max(0, current), target);
  return {
    current: shown,
    target,
    label: `${prefix}${shown} of ${target} ${unit}${target === 1 ? '' : 's'}`,
  };
}

// How far along a medal is, or null when the app has no way to know: the full depth reps
// for Good Form aren't saved anywhere, and a planned weeks medal needs planned days.
export function medalProgress(
  rule: MedalRule | null | undefined,
  workouts: MedalWorkout[],
  streak: StreakInfo
): MedalProgress | null {
  if (!rule) return null;
  const types = rule.types ?? [];

  switch (rule.kind) {
    case 'total_workouts':
      return progress(workouts.length, rule.count, 'workout');

    case 'streak':
      return progress(Math.max(streak.current, streak.best), rule.days, 'day', 'Best streak: ');

    case 'early_bird': {
      const beforeHour = rule.beforeHour;
      if (beforeHour === undefined) return null;
      const early = workouts.filter(
        item => item.startedAt && Number(item.startedAt.slice(0, 2)) < beforeHour
      );
      return progress(early.length, rule.count, 'early workout');
    }

    case 'workout_type':
      return progress(
        workouts.filter(item => item.type && types.includes(item.type)).length,
        rule.count,
        'workout'
      );

    case 'outdoor':
      // a hike is always outside, even without the Outdoors toggle
      return progress(
        workouts.filter(item => item.outdoor === true || item.type === 'hiking').length,
        rule.count,
        'outdoor workout'
      );

    case 'type_days':
      return progress(datesWithType(workouts, types).length, rule.days, 'day');

    // For anything in a row the backend looks at the longest run so far, not the one
    // they're on now, so the label says "best".
    case 'type_days_in_a_row':
      return progress(
        longestRun(datesWithType(workouts, types).map(dayNumber)),
        rule.days,
        'day',
        'Best run: '
      );

    case 'planned_weeks':
      if (streak.plannedDays < 1) return null;
      return progress(
        plannedWeeksInARow(workouts, streak.plannedDays),
        rule.weeks,
        'week',
        'Best run: '
      );

    default:
      return null;
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "Nov 12, 2026" for a saved timestamp, using the date on this device. '' if it can't be read.
export function medalDate(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}
