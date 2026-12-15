import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';

import StreakCalendar from '../components/StreakCalendar';
import XpChart from '../components/XpChart';
import { localToday } from '../lib/challenges';
import {
  HISTORY_RANGES,
  activityBuckets,
  activitySummary,
  bucketLabel,
  bucketNote,
  bucketTitle,
  fetchWorkoutRows,
  fetchXpEvents,
  formatCount,
  labelIndexes,
  labelWidth,
  metricText,
  nearestIndex,
  niceScale,
  typeCounts,
  xpPoints,
} from '../lib/progressHistory';
import type {
  ActivityBucket,
  ActivityMetric,
  HistoryRange,
  TypeCount,
} from '../lib/progressHistory';

type ProgressScreenProps = {
  totalXp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  totalWorkouts: number;
  weeklyWorkouts: number;
  totalMinutes: number;
  streak: number;
  workouts: {
    date: string;
    minutes: number;
  }[];
};

// Loads something for a chart and keeps showing the old data while it loads again.
// load has to be a function from outside the component so it stays the same every render.
function useChartData<Data>(load: () => Promise<Data>, reloadKey: string) {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      setFailed(false);

      try {
        const result = await load();
        if (active) setData(result);
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();

    return () => {
      active = false;
    };
  }, [load, reloadKey, attempt]);

  return { data, loading, failed, retry: () => setAttempt(previous => previous + 1) };
}

export default function ProgressScreen({
  totalXp,
  level,
  xpIntoLevel,
  xpForNextLevel,
  totalWorkouts,
  weeklyWorkouts,
  totalMinutes,
  streak,
  workouts,
}: ProgressScreenProps) {
  const [range, setRange] = useState<HistoryRange>('30d');
  const [metric, setMetric] = useState<ActivityMetric>('workouts');

  // load again when a workout was added, edited or deleted
  const history = useChartData(fetchWorkoutRows, `${totalWorkouts}-${totalMinutes}-${totalXp}`);
  const xp = useChartData(fetchXpEvents, String(totalXp));

  const today = localToday();
  const phrase = HISTORY_RANGES.find(item => item.id === range)?.phrase ?? '';

  // The bars and the types count the same rows, so they always agree.
  // The workouts App already has fill the bars until those rows are here.
  const activity = history.data ?? workouts;
  // App only loads the newest 500 workouts, so use every row once it's here
  const allWorkouts = history.data?.length ?? totalWorkouts;
  const allMinutes = history.data?.reduce((sum, row) => sum + row.minutes, 0) ?? totalMinutes;
  const buckets = activityBuckets(activity, range, today);
  const types = typeCounts(history.data ?? [], range, today);
  const points = xpPoints(xp.data ?? [], range, today);

  const hasWorkoutsInRange = buckets.some(bucket => bucket.workouts > 0);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Your Progress</Text>

        <Text style={styles.body}>
          Keep going! Every workout counts.
        </Text>

        <View style={styles.xpCard}>
          <Text style={styles.cardTitle}>Level {level}</Text>

          <Text style={styles.xpText}>{formatCount(totalXp)} Total XP</Text>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${
                    xpForNextLevel > 0
                      ? Math.min(100, Math.max(0, (xpIntoLevel / xpForNextLevel) * 100))
                      : 0
                  }%`,
                },
              ]}
            />
          </View>

          <Text style={styles.body}>
            {xpIntoLevel} of {xpForNextLevel} XP earned at Level {level}
          </Text>

          <Text style={styles.body}>
            {Math.max(0, xpForNextLevel - xpIntoLevel)} XP remaining until Level {level + 1}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Workout Statistics</Text>

        <View style={styles.statsGrid}>
          {[
            { label: 'Total Workouts', value: formatCount(allWorkouts), color: '#FFAA75' },
            { label: 'This Week', value: weeklyWorkouts, color: '#FFADDD' },
            { label: 'Total Minutes', value: formatCount(allMinutes), color: '#B7EFDE' },
            { label: 'Current Streak', value: `${streak} ${streak === 1 ? 'day' : 'days'}`, color: '#F1F1F1' },
          ].map(stat => (
            <View
              key={stat.label}
              style={[styles.statBox, { backgroundColor: stat.color }]}
            >
              <Text style={styles.statLabel}>{stat.label}</Text>
              <Text style={styles.statValue}>{stat.value}</Text>
            </View>
          ))}
        </View>
      </View>

      {activity.length > 0 ? (
        <>
          {/* controls every chart below it, up to the streak calendar */}
          <View style={styles.rangeCard}>
            <Segments
              label="Time range for your charts"
              options={HISTORY_RANGES}
              value={range}
              onChange={setRange}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Activity</Text>

            <Segments
              label="What the activity chart counts"
              options={METRICS}
              value={metric}
              onChange={setMetric}
            />

            {hasWorkoutsInRange ? (
              <ActivityChart
                // a picked bar means nothing once the bars change
                key={`${range}-${metric}`}
                buckets={buckets}
                metric={metric}
                range={range}
                phrase={phrase}
                today={today}
              />
            ) : (
              <Text style={styles.body}>
                No workouts {phrase}. Pick a longer range to see your earlier ones.
              </Text>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>XP over time</Text>

            {points.length > 0 ? (
              <>
                <XpChart key={range} points={points} range={range} today={today} />
                <Text style={styles.note}>
                  XP counts on the day you log a workout. Tap the line to see your total on a day.
                </Text>
              </>
            ) : xp.loading ? (
              <Loading text="Loading your XP" />
            ) : xp.failed ? null : (
              <Text style={styles.body}>Your XP will show up here after your next workout.</Text>
            )}

            {xp.failed && (
              <LoadError text="We couldn't load your XP history." onRetry={xp.retry} />
            )}
          </View>

          {(types.length > 0 || history.failed || (history.loading && !history.data)) && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Workout types</Text>

              {types.length > 0 ? (
                <TypeBars types={types} phrase={phrase} />
              ) : history.loading ? (
                <Loading text="Loading your workout types" />
              ) : null}

              {history.failed && (
                <LoadError text="We couldn't load your workout types." onRetry={history.retry} />
              )}
            </View>
          )}
        </>
      ) : (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Activity</Text>

          {history.loading ? (
            <Loading text="Loading your workouts" />
          ) : history.failed ? (
            <LoadError text="We couldn't load your workouts." onRetry={history.retry} />
          ) : (
            <Text style={styles.body}>
              Log your first workout and your activity and XP charts will start here.
            </Text>
          )}
        </View>
      )}

      <StreakCalendar />
    </View>
  );
}

const METRICS: { id: ActivityMetric; label: string }[] = [
  { id: 'workouts', label: 'Workouts' },
  { id: 'minutes', label: 'Minutes' },
];

// A row of choices where one is picked
function Segments<Id extends string>({ label, options, value, onChange }: {
  label: string;
  options: { id: Id; label: string }[];
  value: Id;
  onChange: (id: Id) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.segments}>
      {options.map(option => {
        const picked = option.id === value;

        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            // aria-checked works on phones and on the web, accessibilityState doesn't reach the web
            aria-checked={picked}
            onPress={() => onChange(option.id)}
            style={[styles.segment, picked && styles.segmentPicked]}
          >
            <Text style={[styles.segmentText, picked && styles.segmentTextPicked]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const CHART_HEIGHT = 190;
const CHART_TOP = 20; // room for the number on the tallest bar
const CHART_BOTTOM = 24; // room for the dates

// Workouts or minutes as bars. Tap or drag across the chart to read one bar.
function ActivityChart({ buckets, metric, range, phrase, today }: {
  buckets: ActivityBucket[];
  metric: ActivityMetric;
  range: HistoryRange;
  phrase: string;
  today: string;
}) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  const values = buckets.map(bucket => bucket[metric]);
  const total = values.reduce((sum, value) => sum + value, 0);
  const highest = Math.max(...values);
  const scale = niceScale(0, highest);

  const left = Math.max(...scale.ticks.map(tick => labelWidth(formatCount(tick)))) + 8;
  const slot = Math.max(0, width - left) / buckets.length;
  const barWidth = Math.min(24, slot * 0.65);
  const plotHeight = CHART_HEIGHT - CHART_TOP - CHART_BOTTOM;
  const base = CHART_TOP + plotHeight;
  const centers = buckets.map((_, index) => left + slot * (index + 0.5));
  // a tiny value next to a big one still gets a visible bar
  const barHeight = (value: number) =>
    value === 0 ? 0 : Math.max(3, (value / scale.max) * plotHeight);

  const labels = buckets.map(bucket => bucketLabel(bucket, range, today));
  const shownLabels = labelIndexes(labels, slot);
  // keeps the text of the last bars inside the chart
  const textX = (index: number, text: string) =>
    Math.min(centers[index], width - labelWidth(text) / 2 - 1);

  // the bars can change under a selection when the workouts are loaded again
  const active = selected !== null && selected < buckets.length ? selected : null;
  const picked = active === null ? null : buckets[active];

  // every bar gets its number when they all fit, otherwise only the picked or highest one does
  const allFit = values.every(value => labelWidth(formatCount(value)) + 4 <= slot);
  const showValue = (index: number) =>
    values[index] > 0 && (allFit || index === (active ?? values.indexOf(highest)));

  return (
    <View style={styles.chart}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={activitySummary(buckets, metric, range, today)}
        style={styles.chart}
      >
        <View>
          <Text style={styles.chartValue}>
            {metricText(picked ? picked[metric] : total, metric)}
          </Text>
          <Text style={styles.chartCaption}>
            {picked ? bucketTitle(picked, range, today) : phrase}
          </Text>
        </View>

        <View
          style={styles.plot}
          onLayout={event => setWidth(event.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onResponderGrant={event => setSelected(nearestIndex(centers, event.nativeEvent.locationX))}
          onResponderMove={event => setSelected(nearestIndex(centers, event.nativeEvent.locationX))}
        >
          {width > 0 && (
            // the touches belong to the View, so locationX is always measured from its left edge
            <View style={styles.drawing}>
              <Svg width={width} height={CHART_HEIGHT}>
                {scale.ticks.map(tick => (
                  <Line
                    key={tick}
                    x1={left}
                    x2={width}
                    y1={base - barHeight(tick)}
                    y2={base - barHeight(tick)}
                    stroke={tick === 0 ? '#B9C9C9' : '#E3EAEA'}
                    strokeWidth={1}
                  />
                ))}
                {scale.ticks.map(tick => (
                  <SvgText
                    key={`label-${tick}`}
                    x={left - 8}
                    y={base - barHeight(tick) + 4}
                    textAnchor="end"
                    fontFamily="Inter_400Regular"
                    fontSize={11}
                    fill="#526666"
                  >
                    {formatCount(tick)}
                  </SvgText>
                ))}

                {buckets.map((bucket, index) => {
                  if (values[index] === 0) return null;

                  const height = barHeight(values[index]);
                  const corner = Math.min(4, barWidth / 2, height);
                  const x = centers[index] - barWidth / 2;

                  // rounded on top, flat on the baseline
                  return (
                    <Path
                      key={bucket.start}
                      d={
                        `M${x} ${base}v${corner - height}q0 ${-corner} ${corner} ${-corner}` +
                        `h${barWidth - 2 * corner}q${corner} 0 ${corner} ${corner}v${height - corner}z`
                      }
                      fill="#028A8A"
                      opacity={active === null || active === index ? 1 : 0.45}
                    />
                  );
                })}

                {buckets.map((bucket, index) => {
                  if (!showValue(index)) return null;

                  const text = formatCount(values[index]);
                  return (
                    <SvgText
                      key={`value-${bucket.start}`}
                      x={textX(index, text)}
                      y={base - barHeight(values[index]) - 5}
                      textAnchor="middle"
                      fontFamily="Inter_600SemiBold"
                      fontSize={11}
                      fill="#203535"
                    >
                      {text}
                    </SvgText>
                  );
                })}

                {shownLabels.map(index => (
                  <SvgText
                    key={`date-${buckets[index].start}`}
                    x={textX(index, labels[index])}
                    y={CHART_HEIGHT - 6}
                    textAnchor="middle"
                    fontFamily="Inter_400Regular"
                    fontSize={11}
                    fill="#526666"
                  >
                    {labels[index]}
                  </SvgText>
                ))}
              </Svg>
            </View>
          )}
        </View>
      </View>

      <Text style={styles.note}>
        {bucketNote(buckets, range)} Tap a bar to see its dates.
      </Text>
    </View>
  );
}

function TypeBars({ types, phrase }: { types: TypeCount[]; phrase: string }) {
  const most = types[0].count; // sorted, so the first one is the biggest

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        `Bar chart. Your workout types ${phrase}: ` +
        `${types.map(type => `${type.label} ${type.count}`).join(', ')}.`
      }
      style={styles.types}
    >
      <Text style={styles.chartCaption}>Workouts of each type {phrase}</Text>

      {types.map(type => (
        <View key={type.label} style={styles.typeRow}>
          <Text style={styles.typeLabel}>{type.label}</Text>
          <View style={styles.typeBarArea}>
            <View style={[styles.typeBar, { width: `${(type.count / most) * 100}%` }]} />
          </View>
          <Text style={styles.typeCount}>{type.count}</Text>
        </View>
      ))}
    </View>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <View style={styles.status}>
      <ActivityIndicator size="large" color="#028A8A" />
      <Text style={styles.body}>{text}</Text>
    </View>
  );
}

function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={styles.loadError}>
      <Text style={styles.body}>{text}</Text>

      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryButton}>
        <Text style={styles.retryText}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
    gap: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    gap: 12,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 26,
    color: '#203535',
  },
  cardTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    color: '#203535',
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: '#526666',
  },
  note: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 17,
    color: '#526666',
  },

  xpCard: {
    backgroundColor: '#F1F1F1',
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  xpText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: '#006868',
  },
  progressTrack: {
    height: 12,
    backgroundColor: '#D9E5E5',
    borderRadius: 6,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#028A8A',
    borderRadius: 6,
  },

  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statBox: {
    width: '48%',
    padding: 14,
    borderRadius: 14,
    gap: 8,
  },
  statLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: '#203535',
  },
  statValue: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    color: '#203535',
  },

  rangeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 8,
  },
  segments: {
    flexDirection: 'row',
    backgroundColor: '#F1F1F1',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentPicked: {
    backgroundColor: '#006868',
  },
  segmentText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#526666',
  },
  segmentTextPicked: {
    color: '#FFFFFF',
  },

  chart: {
    gap: 8,
  },
  chartValue: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    color: '#203535',
  },
  chartCaption: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: '#526666',
  },
  plot: {
    height: CHART_HEIGHT,
    width: '100%',
  },
  drawing: {
    pointerEvents: 'none',
  },

  types: {
    gap: 12,
  },
  typeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  typeLabel: {
    width: 74,
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    color: '#203535',
  },
  typeBarArea: {
    flex: 1,
    height: 16,
  },
  typeBar: {
    height: '100%',
    minWidth: 4,
    backgroundColor: '#028A8A',
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  typeCount: {
    minWidth: 24,
    textAlign: 'right',
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: '#203535',
  },

  status: {
    minHeight: 140,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadError: {
    gap: 10,
    alignItems: 'flex-start',
  },
  retryButton: {
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    backgroundColor: '#006868',
    justifyContent: 'center',
  },
  retryText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#FFFFFF',
  },
});
