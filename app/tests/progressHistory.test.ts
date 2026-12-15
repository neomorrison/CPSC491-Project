import { beforeEach, describe, expect, it, vi } from 'vitest';

// a tiny stand-in for the Supabase query builder: every step returns itself and
// range() hands back that slice of `rows`
const fake = vi.hoisted(() => ({
  rows: [] as unknown[],
  error: null as unknown,
  ranges: [] as [number, number][],
  orders: [] as string[],
}));

vi.mock('../src/lib/supabase', () => {
  const query = {
    select: () => query,
    eq: () => query,
    order: (column: string) => {
      fake.orders.push(column);
      return query;
    },
    range: (from: number, to: number) => {
      fake.ranges.push([from, to]);
      return Promise.resolve(
        fake.error ? { data: null, error: fake.error } : { data: fake.rows.slice(from, to + 1), error: null }
      );
    },
  };
  return {
    supabase: {
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } }, error: null }) },
      from: () => query,
    },
  };
});

import {
  activityBuckets,
  activitySummary,
  bucketLabel,
  bucketNote,
  bucketTitle,
  daysBetween,
  fetchWorkoutRows,
  fetchXpEvents,
  formatDay,
  labelIndexes,
  nearestIndex,
  niceScale,
  shiftDay,
  streakMessage,
  typeCounts,
  xpGained,
  xpPoints,
  xpScale,
  xpSummary,
} from '../src/lib/progressHistory';
import type { StreakCalendar } from '../src/lib/workouts';

const TODAY = '2026-12-14'; // a Monday

// an event made at this local time, saved the way the database gives it back (UTC)
function xpAt(year: number, month: number, day: number, hour: number, amount: number) {
  return { amount, created_at: new Date(year, month - 1, day, hour, 30).toISOString() };
}

describe('dates', () => {
  it('moves across months, years and clock changes', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
    // the US clocks change on 2026-03-08 and 2026-11-01
    expect(shiftDay('2026-03-07', 2)).toBe('2026-03-09');
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2);
  });

  it('only shows the year when it is another year', () => {
    expect(formatDay('2026-12-08', TODAY)).toBe('Dec 8');
    expect(formatDay('2025-12-08', TODAY)).toBe('Dec 8, 2025');
  });
});

describe('activityBuckets', () => {
  it('7 days has one bar a day and ends today', () => {
    const buckets = activityBuckets(
      [
        { date: '2026-12-07', minutes: 99 }, // the day before the range
        { date: '2026-12-08', minutes: 20 },
        { date: TODAY, minutes: 30 },
        { date: TODAY, minutes: 15 },
      ],
      '7d',
      TODAY
    );
    expect(buckets).toHaveLength(7);
    expect(buckets[0]).toEqual({ start: '2026-12-08', end: '2026-12-08', workouts: 1, minutes: 20 });
    expect(buckets[6]).toEqual({ start: TODAY, end: TODAY, workouts: 2, minutes: 45 });
  });

  it('30 days has weeks counting back from today', () => {
    const buckets = activityBuckets([{ date: '2026-11-15', minutes: 10 }], '30d', TODAY);
    expect(buckets.map(bucket => `${bucket.start} ${bucket.end}`)).toEqual([
      '2026-11-15 2026-11-16',
      '2026-11-17 2026-11-23',
      '2026-11-24 2026-11-30',
      '2026-12-01 2026-12-07',
      '2026-12-08 2026-12-14',
    ]);
    expect(buckets[0].workouts).toBe(1);
  });

  it('90 days stays at 13 bars and covers exactly 90 days', () => {
    const buckets = activityBuckets([], '90d', TODAY);
    expect(buckets).toHaveLength(13);
    expect(daysBetween(buckets[0].start, buckets[12].end) + 1).toBe(90);
  });

  it('All gives a new user six months and stops at today', () => {
    const buckets = activityBuckets([{ date: '2026-12-01', minutes: 10 }], 'all', TODAY);
    expect(buckets).toHaveLength(6);
    expect(buckets[0].start).toBe('2026-07-01');
    expect(buckets[5]).toEqual({ start: '2026-12-01', end: TODAY, workouts: 1, minutes: 10 });
    expect(bucketNote(buckets, 'all')).toBe('Each bar is one month.');
  });

  it('All groups months when there is over a year, and never loses a workout', () => {
    const entries = [
      { date: '2024-11-03', minutes: 10 }, // 26 months ago
      { date: '2025-06-01', minutes: 20 },
      { date: '2026-12-02', minutes: 30 },
    ];
    const buckets = activityBuckets(entries, 'all', TODAY);
    expect(buckets.length).toBeLessThanOrEqual(12);
    expect(buckets[0].start <= '2024-11-03').toBe(true);
    expect(buckets.reduce((sum, bucket) => sum + bucket.minutes, 0)).toBe(60);
    expect(bucketNote(buckets, 'all')).toContain('groups 3 months');
  });

  it('names the bars', () => {
    const week = activityBuckets([], '30d', TODAY)[4];
    expect(bucketLabel(week, '30d', TODAY)).toBe('Dec 8');
    expect(bucketTitle(week, '30d', TODAY)).toBe('Dec 8 to Dec 14');
    const day = activityBuckets([], '7d', TODAY)[6];
    expect(bucketLabel(day, '7d', TODAY)).toBe('Mon');
    expect(bucketTitle(day, '7d', TODAY)).toBe('Monday, Dec 14');
    const month = { start: '2025-11-01', end: '2025-11-30', workouts: 0, minutes: 0 };
    expect(bucketLabel(month, 'all', TODAY)).toBe("Nov '25");
    expect(bucketTitle(month, 'all', TODAY)).toBe('Nov 2025');
  });

  it('describes the chart in words', () => {
    const buckets = activityBuckets([{ date: TODAY, minutes: 1 }], '7d', TODAY);
    expect(activitySummary(buckets, 'minutes', '7d', TODAY)).toBe(
      'Bar chart. 1 minute in the last 7 days. Monday, Dec 14: 1 minute.'
    );
  });
});

describe('typeCounts', () => {
  const rows = [
    { type: 'cardio', date: '2026-12-13', minutes: 20 },
    { type: 'strength', date: '2026-12-12', minutes: 20 },
    { type: 'strength', date: '2026-12-10', minutes: 20 },
    { type: 'yoga', date: '2026-10-01', minutes: 20 },
  ];

  it('counts the range, biggest first', () => {
    expect(typeCounts(rows, '7d', TODAY)).toEqual([
      { label: 'Strength', count: 2 },
      { label: 'Cardio', count: 1 },
    ]);
    expect(typeCounts(rows, 'all', TODAY)).toHaveLength(3);
  });
});

describe('xpPoints', () => {
  const events = [
    xpAt(2026, 10, 1, 9, 25),
    xpAt(2026, 12, 8, 23, 100), // late at night still counts on that local day
    xpAt(2026, 12, 14, 0, 40),
  ];

  it('starts from the total before the range and ends at the full total', () => {
    const points = xpPoints(events, '7d', TODAY);
    expect(points).toHaveLength(8);
    expect(points[0]).toEqual({ date: '2026-12-07', total: 25 });
    expect(points[1]).toEqual({ date: '2026-12-08', total: 125 });
    expect(points[7]).toEqual({ date: TODAY, total: 165 });
    expect(xpGained(points)).toBe(140);
  });

  it('All starts from zero', () => {
    const points = xpPoints(events, 'all', TODAY);
    expect(points[0]).toEqual({ date: '2026-09-30', total: 0 });
    expect(points[points.length - 1].total).toBe(165);
  });

  it('keeps years of history to about 90 points without losing XP', () => {
    const points = xpPoints([xpAt(2023, 1, 5, 12, 10), ...events], 'all', TODAY);
    expect(points.length).toBeLessThanOrEqual(92);
    expect(points[points.length - 1]).toEqual({ date: TODAY, total: 175 });
  });

  it('puts an event from a clock that is ahead on today', () => {
    const points = xpPoints([xpAt(2026, 12, 15, 1, 50)], '7d', TODAY);
    expect(points[7].total).toBe(50);
  });

  it('is empty with no XP', () => {
    expect(xpPoints([], '30d', TODAY)).toEqual([]);
  });

  it('describes the line in words', () => {
    expect(xpSummary(xpPoints(events, '7d', TODAY), '7d', TODAY)).toBe(
      'Line chart of your total XP. 25 XP on Dec 7, 165 XP today, up 140 XP in the last 7 days.'
    );
  });
});

describe('chart helpers', () => {
  it('uses round gridlines that cover the data', () => {
    expect(niceScale(0, 1).ticks).toEqual([0, 1]);
    expect(niceScale(0, 3).ticks).toEqual([0, 1, 2, 3]);
    expect(niceScale(0, 130).ticks).toEqual([0, 50, 100, 150]);
    for (const high of [1, 2, 7, 12, 45, 99, 101, 640, 3300, 12345]) {
      const scale = niceScale(0, high);
      expect(scale.max).toBeGreaterThanOrEqual(high);
      expect(scale.ticks.length).toBeLessThanOrEqual(5);
      expect(scale.ticks.every(Number.isInteger)).toBe(true);
    }
  });

  it('gives a flat XP line room above and below', () => {
    const scale = xpScale([{ date: TODAY, total: 500 }, { date: TODAY, total: 500 }]);
    expect(scale.min).toBeLessThan(500);
    expect(scale.max).toBeGreaterThan(500);
    expect(xpScale([{ date: TODAY, total: 0 }]).min).toBe(0);
  });

  it('skips labels that would touch and always keeps the newest', () => {
    const labels = Array.from({ length: 13 }, () => 'Dec 8');
    const shown = labelIndexes(labels, 20);
    expect(shown[shown.length - 1]).toBe(12);
    expect(shown[1] - shown[0]).toBe(2);
    expect(labelIndexes(['Mon', 'Tue', 'Wed'], 40)).toEqual([0, 1, 2]);
  });

  it('finds the closest bar', () => {
    expect(nearestIndex([10, 30, 50], 38)).toBe(1);
    expect(nearestIndex([10, 30, 50], -5)).toBe(0);
    expect(nearestIndex([10, 30, 50], 500)).toBe(2);
  });
});

describe('streakMessage', () => {
  function calendar(changes: Partial<StreakCalendar>): StreakCalendar {
    return {
      today: TODAY,
      current: 3,
      best: 5,
      freezesLeft: 1,
      atRisk: false,
      pendingMissedDay: null,
      days: [],
      ...changes,
    };
  }

  it('asks for a make-up workout first', () => {
    const message = streakMessage(calendar({ atRisk: true, pendingMissedDay: '2026-12-13' }));
    expect(message.warning).toBe(true);
    expect(message.text).toContain('Sunday, Dec 13');
  });

  it('warns only when there is a streak to lose', () => {
    expect(streakMessage(calendar({ atRisk: true })).warning).toBe(true);
    expect(streakMessage(calendar({ atRisk: true, current: 0 })).text).toBe('Work out today to start a streak.');
    expect(streakMessage(calendar({ atRisk: true, current: 0, pendingMissedDay: '2026-12-13' })).text)
      .toBe('Work out today to start a streak.');
  });

  it('knows when today is done', () => {
    const message = streakMessage(calendar({ days: [{ date: TODAY, status: 'workout' }] }));
    expect(message.text).toBe('You worked out today. Nice work.');
  });
});

describe('fetches', () => {
  beforeEach(() => {
    fake.rows = [];
    fake.error = null;
    fake.ranges = [];
    fake.orders = [];
  });

  it('keeps asking until every XP event is loaded', async () => {
    fake.rows = Array.from({ length: 2300 }, (_, index) => ({ amount: index, created_at: '2026-12-01T10:00:00Z' }));
    const events = await fetchXpEvents();
    expect(events).toHaveLength(2300);
    expect(fake.ranges).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
    expect(fake.orders.slice(0, 2)).toEqual(['created_at', 'id']);
  });

  it('stops after an exactly full last page', async () => {
    fake.rows = Array.from({ length: 1000 }, () => ({ amount: 1, created_at: '2026-12-01T10:00:00Z' }));
    expect(await fetchXpEvents()).toHaveLength(1000);
  });

  it('passes on errors so the screen can offer Try again', async () => {
    fake.error = new Error('offline');
    await expect(fetchXpEvents()).rejects.toThrow('offline');
  });

  it('renames the workout columns', async () => {
    fake.rows = [{ type: 'yoga', workout_date: '2026-12-01', minutes: 30 }];
    expect(await fetchWorkoutRows()).toEqual([{ type: 'yoga', date: '2026-12-01', minutes: 30 }]);
  });
});
