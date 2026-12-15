import { localToday } from './challenges';
import { supabase } from './supabase';
import type { StreakCalendar } from './workouts';

// The data behind the charts on the Progress screen.
// The fetches are at the bottom, everything above them is plain math so it can be tested.
// Every date here is a local calendar day written YYYY-MM-DD.

export type HistoryRange = '7d' | '30d' | '90d' | 'all';

// phrase finishes a sentence like "12 workouts ..."
export const HISTORY_RANGES: {
  id: HistoryRange;
  label: string;
  days: number | null; // null = everything
  phrase: string;
}[] = [
  { id: '7d', label: '7 days', days: 7, phrase: 'in the last 7 days' },
  { id: '30d', label: '30 days', days: 30, phrase: 'in the last 30 days' },
  { id: '90d', label: '90 days', days: 90, phrase: 'in the last 90 days' },
  { id: 'all', label: 'All', days: null, phrase: 'since you started' },
];

export type ActivityEntry = { date: string; minutes: number };
export type WorkoutRow = ActivityEntry & { type: string };
export type XpEvent = { amount: number; created_at: string };

export type ActivityBucket = {
  start: string;
  end: string; // the last day in the bar, never after today
  workouts: number;
  minutes: number;
};
export type XpPoint = { date: string; total: number }; // total at the end of that day
export type TypeCount = { label: string; count: number };

// ---- Dates ----

function toDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

export function shiftDay(day: string, amount: number): string {
  const date = toDate(day);
  date.setDate(date.getDate() + amount);
  return localToday(date);
}

// Math.round because a day is 23 or 25 hours long when the clocks change
export function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86400000);
}

// "Dec 8", with the year only when it isn't this year
export function formatDay(day: string, today: string): string {
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return toDate(day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

function rangeDays(range: HistoryRange): number | null {
  return HISTORY_RANGES.find(item => item.id === range)?.days ?? null;
}

// The first day of the range, or null for All
function rangeStart(range: HistoryRange, today: string): string | null {
  const days = rangeDays(range);
  return days === null ? null : shiftDay(today, 1 - days);
}

// ---- Activity bars ----

const MAX_MONTH_BARS = 12;
const MIN_MONTHS = 6; // so a new user doesn't get one lonely bar

function monthNumber(day: string): number {
  return Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
}

function monthStart(month: number): string {
  return localToday(new Date(Math.floor(month / 12), month % 12, 1));
}

// Empty bars, oldest first: days for 7 days, 7 day groups for 30 and 90, months for All
function emptyBuckets(entries: ActivityEntry[], range: HistoryRange, today: string): ActivityBucket[] {
  const buckets: ActivityBucket[] = [];
  const start = rangeStart(range, today);

  if (start !== null) {
    const size = range === '7d' ? 1 : 7;
    // count back from today so the newest bar is always a full week
    for (let end = today; end >= start; end = shiftDay(end, -size)) {
      const first = shiftDay(end, 1 - size);
      buckets.unshift({ start: first < start ? start : first, end, workouts: 0, minutes: 0 });
    }
    return buckets;
  }

  const thisMonth = monthNumber(today);
  const firstMonth = entries.reduce((first, entry) => Math.min(first, monthNumber(entry.date)), thisMonth);
  const months = Math.max(MIN_MONTHS, thisMonth - firstMonth + 1);
  // With more than a year of history every bar covers the same number of months.
  // One big "older" bar would squash all the others.
  const perBar = Math.ceil(months / MAX_MONTH_BARS);
  const bars = Math.ceil(months / perBar);

  for (let i = bars; i >= 1; i--) {
    const month = thisMonth + 1 - i * perBar;
    const end = shiftDay(monthStart(month + perBar), -1);
    buckets.push({ start: monthStart(month), end: end > today ? today : end, workouts: 0, minutes: 0 });
  }
  return buckets;
}

export function activityBuckets(
  entries: ActivityEntry[],
  range: HistoryRange,
  today: string
): ActivityBucket[] {
  const buckets = emptyBuckets(entries, range, today);

  for (const entry of entries) {
    // the last bar that starts on or before this workout
    for (let i = buckets.length - 1; i >= 0; i--) {
      if (entry.date >= buckets[i].start) {
        buckets[i].workouts++;
        buckets[i].minutes += entry.minutes;
        break;
      }
    }
  }
  return buckets;
}

function monthsInBucket(bucket: ActivityBucket): number {
  return monthNumber(bucket.end) - monthNumber(bucket.start) + 1;
}

// Says what one bar stands for, including when months are grouped
export function bucketNote(buckets: ActivityBucket[], range: HistoryRange): string {
  if (range === '7d') return 'Each bar is one day.';
  if (range !== 'all') return 'Each bar is 7 days, counting back from today. The first one is shorter.';

  const months = buckets.length > 0 ? monthsInBucket(buckets[0]) : 1;
  return months === 1
    ? 'Each bar is one month.'
    : `You have over a year of workouts, so each bar groups ${months} months.`;
}

// Short text for under a bar
export function bucketLabel(bucket: ActivityBucket, range: HistoryRange, today: string): string {
  const date = toDate(bucket.start);
  if (range === '7d') return date.toLocaleDateString('en-US', { weekday: 'short' });
  if (range !== 'all') return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const month = date.toLocaleDateString('en-US', { month: 'short' });
  return bucket.start.slice(0, 4) === today.slice(0, 4) ? month : `${month} '${bucket.start.slice(2, 4)}`;
}

// The full dates of a bar, for the line above the chart and for screen readers
export function bucketTitle(bucket: ActivityBucket, range: HistoryRange, today: string): string {
  if (range === 'all') {
    const name = (day: string) =>
      toDate(day).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    const first = name(bucket.start);
    const last = name(bucket.end);
    return first === last ? first : `${first} to ${last}`;
  }
  if (bucket.start === bucket.end) {
    const weekday = toDate(bucket.start).toLocaleDateString('en-US', { weekday: 'long' });
    return `${weekday}, ${formatDay(bucket.start, today)}`;
  }
  return `${formatDay(bucket.start, today)} to ${formatDay(bucket.end, today)}`;
}

export type ActivityMetric = 'workouts' | 'minutes';

export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

export function metricText(value: number, metric: ActivityMetric): string {
  return `${formatCount(value)} ${value === 1 ? metric.slice(0, -1) : metric}`;
}

// The whole bar chart in words
export function activitySummary(
  buckets: ActivityBucket[],
  metric: ActivityMetric,
  range: HistoryRange,
  today: string
): string {
  const phrase = HISTORY_RANGES.find(item => item.id === range)?.phrase ?? '';
  const total = buckets.reduce((sum, bucket) => sum + bucket[metric], 0);
  const bars = buckets
    .filter(bucket => bucket[metric] > 0)
    .map(bucket => `${bucketTitle(bucket, range, today)}: ${metricText(bucket[metric], metric)}.`);

  return [`Bar chart. ${metricText(total, metric)} ${phrase}.`, ...bars].join(' ');
}

// ---- Workout types ----

export function typeCounts(rows: WorkoutRow[], range: HistoryRange, today: string): TypeCount[] {
  const start = rangeStart(range, today);
  const counts = new Map<string, number>();

  for (const row of rows) {
    if (start !== null && row.date < start) continue;
    const label = row.type.charAt(0).toUpperCase() + row.type.slice(1);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

// ---- XP line ----

const MAX_XP_POINTS = 90;

// Total XP at the end of each day. The first point is the day before the range starts,
// so the line begins at what they already had. The last point is today and equals the
// total of every event.
export function xpPoints(events: XpEvent[], range: HistoryRange, today: string): XpPoint[] {
  if (events.length === 0) return [];

  const byDay = new Map<string, number>();
  let firstDay = today;
  for (const event of events) {
    // the server's clock can be a little ahead, so nothing lands after today
    const created = localToday(new Date(event.created_at));
    const day = created > today ? today : created;
    byDay.set(day, (byDay.get(day) ?? 0) + event.amount);
    if (day < firstDay) firstDay = day;
  }

  const start = rangeStart(range, today) ?? firstDay;
  let total = 0;
  for (const [day, amount] of byDay) {
    if (day < start) total += amount;
  }

  const points: XpPoint[] = [{ date: shiftDay(start, -1), total }];
  const days = daysBetween(start, today) + 1;
  // years of history don't need a point for every day
  const step = Math.ceil(days / MAX_XP_POINTS);

  for (let left = days - 1; left >= 0; left--) {
    const day = shiftDay(today, -left);
    total += byDay.get(day) ?? 0;
    if (left % step === 0) points.push({ date: day, total });
  }
  return points;
}

export function xpGained(points: XpPoint[]): number {
  return points.length === 0 ? 0 : points[points.length - 1].total - points[0].total;
}

// The whole line chart in words
export function xpSummary(points: XpPoint[], range: HistoryRange, today: string): string {
  if (points.length === 0) return 'Line chart of your total XP. No XP yet.';

  const phrase = HISTORY_RANGES.find(item => item.id === range)?.phrase ?? '';
  const first = points[0];
  const last = points[points.length - 1];
  const gained = xpGained(points);
  const change = gained < 0 ? `down ${formatCount(-gained)} XP` : `up ${formatCount(gained)} XP`;

  return `Line chart of your total XP. ${formatCount(first.total)} XP on ${formatDay(first.date, today)}, ` +
    `${formatCount(last.total)} XP today, ${change} ${phrase}.`;
}

// ---- Chart helpers ----

export type Scale = { min: number; max: number; ticks: number[] };

// Round numbers for the gridlines (0, 5, 10 and not 0, 3.7, 7.4). Whole numbers only.
export function niceScale(low: number, high: number): Scale {
  const range = Math.max(1, high - low);
  const rough = range / 3;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = Math.max(1, ([1, 2, 5, 10].find(size => size * power >= rough) ?? 10) * power);

  const min = Math.floor(low / step) * step;
  const max = Math.max(min + step, Math.ceil(high / step) * step);
  const ticks: number[] = [];
  for (let tick = min; tick <= max; tick += step) ticks.push(tick);

  return { min, max, ticks };
}

// XP totals don't start the axis at 0, or a week of progress would look like a flat line
export function xpScale(points: XpPoint[]): Scale {
  const totals = points.map(point => point.total);
  const low = Math.min(...totals);
  const high = Math.max(...totals);
  // nothing earned in this range: leave room around the flat line
  return low === high ? niceScale(Math.max(0, low - 50), high + 50) : niceScale(low, high);
}

// About how wide a label is at font size 11, to keep labels from touching
export function labelWidth(text: string): number {
  return text.length * 6.4;
}

// Which bars get a label, counting back from the newest one
export function labelIndexes(labels: string[], slot: number): number[] {
  const widest = Math.max(0, ...labels.map(labelWidth));
  const every = Math.max(1, Math.ceil((widest + 6) / Math.max(1, slot)));
  return labels.map((_, index) => index).filter(index => (labels.length - 1 - index) % every === 0);
}

// The bar or point closest to where they tapped
export function nearestIndex(positions: number[], x: number): number {
  let best = 0;
  positions.forEach((position, index) => {
    if (Math.abs(position - x) < Math.abs(positions[best] - x)) best = index;
  });
  return best;
}

// ---- Streak ----

// One sentence about today, shown under the streak calendar
export function streakMessage(calendar: StreakCalendar): { text: string; warning: boolean } {
  if (calendar.pendingMissedDay && calendar.current > 0) {
    const weekday = toDate(calendar.pendingMissedDay).toLocaleDateString('en-US', { weekday: 'long' });
    return {
      text: `You missed ${weekday}, ${formatDay(calendar.pendingMissedDay, calendar.today)}. ` +
        'Work out today to make it up and keep your streak.',
      warning: true,
    };
  }

  const today = calendar.days.find(day => day.date === calendar.today)?.status;
  if (today === 'workout') return { text: 'You worked out today. Nice work.', warning: false };
  // there is nothing to protect yet, so don't talk about risk
  if (calendar.current === 0) return { text: 'Work out today to start a streak.', warning: false };
  if (calendar.atRisk) return { text: 'Work out today to keep your streak going.', warning: true };
  return { text: 'Your streak is safe today.', warning: false };
}

// ---- Fetches ----

const PAGE_SIZE = 1000; // the API never returns more rows than this at once

async function fetchAllPages<Row>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>
): Promise<Row[]> {
  const rows: Row[] = [];

  while (true) {
    const { data, error } = await fetchPage(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE_SIZE) return rows;
  }
}

async function signedInUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();

  if (error) throw error;
  if (!data.user) throw new Error('Please sign in again.');

  return data.user.id;
}

// Every XP event, oldest first
export async function fetchXpEvents(): Promise<XpEvent[]> {
  const userId = await signedInUserId();

  return fetchAllPages<XpEvent>((from, to) =>
    supabase
      .from('xp_events')
      .select('amount, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      // one workout saves several events at the same time. without a tie breaker
      // a row could be on two pages or on none
      .order('id', { ascending: true })
      .range(from, to)
  );
}

// The date, minutes and type of every workout, oldest first
export async function fetchWorkoutRows(): Promise<WorkoutRow[]> {
  const userId = await signedInUserId();

  const rows = await fetchAllPages<{ type: string; workout_date: string; minutes: number }>((from, to) =>
    supabase
      .from('workouts')
      .select('type, workout_date, minutes')
      .eq('user_id', userId)
      .order('workout_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
  );

  return rows.map(row => ({ type: row.type, date: row.workout_date, minutes: row.minutes }));
}
