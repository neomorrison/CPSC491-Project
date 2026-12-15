import type { WeekCount } from '../lib/workouts';
import StreakCalendar from '../components/StreakCalendar';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator
} from 'react-native';


type ProgressScreenProps = {
    weeklyCounts: WeekCount[];
    weeklyLoading: boolean;
    weeklyError: string | null;
    onRetryWeeklyCounts: () => Promise<void>;
    totalXp: number;
    level: number;
    xpIntoLevel: number;
    xpForNextLevel: number;
    totalWorkouts: number;
    weeklyWorkouts: number;
    totalMinutes: number;
    streak: number;
    workoutDates: string[];
    workouts: {
      date: string;
      minutes: number;
    }[];
  };
  
  export default function ProgressScreen({
      weeklyCounts,
      weeklyLoading,
      weeklyError,
      onRetryWeeklyCounts,
      totalXp,
      level,
      xpIntoLevel,
      xpForNextLevel,
      totalWorkouts,
      weeklyWorkouts,
      totalMinutes,
      streak,
      workoutDates,
      workouts,
  }: ProgressScreenProps) {
    const [chartMetric, setChartMetric] = useState<
    'workouts' | 'minutes'
  >('workouts');
const today = new Date();

// Find the Monday of the current week
const weekStart = new Date(
  today.getFullYear(),
  today.getMonth(),
  today.getDate() - ((today.getDay() + 6) % 7)
);

// Create seven dates, Monday through Sunday
const weekDays = Array.from({ length: 7 }, (_, index) => {
  const date = new Date(weekStart);
  date.setDate(weekStart.getDate() + index);

  return {
    key: `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`,
    label: date.toLocaleDateString('en-US', {
      weekday: 'short',
    }),
    day: date.getDate(),
  };
});

const activeDates = new Set(workoutDates);

      const weeklyMinutes = weekDays.map(day => {
        const minutes = workouts
          .filter(workout => workout.date === day.key)
          .reduce((total, workout) => total + workout.minutes, 0);

        return {
          ...day,
          minutes,
        };
      });

      const maxMinutes = Math.max(
        1,
        ...weeklyMinutes.map(day => day.minutes)
      );
      const maxWeeklyValue = Math.max(
        1,
        ...weeklyCounts.map(week => week[chartMetric])
      );
    return (
    <View style={styles.container}>
      <View style={styles.overviewCard}>
      <Text style={styles.title}>Your Progress</Text>

      <Text style={styles.subtitle}>
        Keep going! Every workout counts.
      </Text>

<View style={styles.xpCard}>
  <Text style={styles.levelText}>
    Level {level}
  </Text>

  <Text style={styles.xpText}>
    {totalXp} Total XP
  </Text>

  <View style={styles.progressTrack}>
    <View
      style={[
        styles.progressFill,
        {
          width: `${
            xpForNextLevel > 0
              ? Math.min(100, Math.max(0,
                  (xpIntoLevel / xpForNextLevel) * 100))
              : 0
          }%`,
        },
      ]}
    />
  </View>

<Text style={styles.subtitle}>
  {xpIntoLevel} of {xpForNextLevel} XP earned at Level {level}
</Text>

<Text style={styles.subtitle}>
  {Math.max(0, xpForNextLevel - xpIntoLevel)} XP remaining
  until Level {level + 1}
</Text>

</View>
</View>

<View style={styles.statsCard}>
  <Text style={styles.levelText}>Workout Statistics</Text>

  <View style={styles.statsGrid}>
    {[
      { label: 'Total Workouts', value: totalWorkouts, color: '#FFAA75' },
      { label: 'This Week', value: weeklyWorkouts, color: '#FFADDD' },
      { label: 'Total Minutes', value: totalMinutes, color: '#B7EFDE' },
      { label: 'Current Streak', value: `${streak} days`, color: '#F1F1F1' },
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

{/* WORKOUT STREAK CALENDAR */}
<View style={styles.calendarCard}>
  <Text style={styles.levelText}>
    Workout Activity
  </Text>

  <Text style={styles.subtitle}>
    Your workouts this week
  </Text>

  <View style={styles.calendarRow}>
    {weekDays.map(day => {
      const completed = activeDates.has(day.key);

      return (
        <View key={day.key} style={styles.calendarDay}>
          <Text style={styles.calendarLabel}>
            {day.label}
          </Text>

          <View
            style={[
              styles.calendarDate,
              completed && styles.completedDate,
            ]}
          >
            <Text style={styles.calendarNumber}>
              {day.day}
            </Text>

            <Text style={styles.calendarCheck}>
              {completed ? '✓' : '·'}
            </Text>
          </View>
        </View>
      );
    })}
  </View>
</View>

{/* WEEKLY WORKOUT MINUTES CHART */}
<View style={styles.chartCard}>
  <Text style={styles.levelText}>
    Weekly Workout Minutes
  </Text>

  <Text style={styles.subtitle}>
    Minutes exercised each day this week
  </Text>

  <View style={styles.chartRow}>
    {weeklyMinutes.map(day => {
      const barHeight =
        day.minutes > 0
          ? Math.max(8, (day.minutes / maxMinutes) * 140)
          : 0;

      return (
  <View
    key={day.key}
    style={styles.chartColumn}
    accessible
    accessibilityLabel={`${day.label}, ${day.minutes} ${
      day.minutes === 1 ? 'minute' : 'minutes'
    } exercised`}
  >
<Text style={styles.chartValue}>
            {day.minutes}
          </Text>

          <View style={styles.chartBarArea}>
            {day.minutes > 0 ? (
              <View
                style={[
                  styles.chartBar,
                  { height: barHeight },
                ]}
              />
            ) : (
              <View style={styles.emptyBar} />
            )}
          </View>

          <Text style={styles.chartLabel}>
            {day.label}
          </Text>
        </View>
      );
    })}
  </View>
</View>

{/* EIGHT-WEEK WORKOUT CHART */}
<View style={styles.chartCard}>
        <Text style={styles.levelText}>
          {'Workout Activity\nLast 8 Weeks'}
        </Text>

        {weeklyLoading ? (
          <View style={styles.chartStatus}>
            <ActivityIndicator size="large" color="#028A8A" />

            <Text style={styles.subtitle}>
              Loading workout activity...
            </Text>
          </View>
        ) : weeklyError ? (
          <View style={styles.chartStatus}>
            <Text style={styles.chartErrorText}>
              {weeklyError}
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void onRetryWeeklyCounts();
              }}
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>
                Try Again
              </Text>
            </Pressable>
          </View>
        ) : (
          <>

        <View style={styles.chartToggle}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              selected: chartMetric === 'workouts',
            }}
            onPress={() => setChartMetric('workouts')}
            style={[
              styles.toggleButton,
              chartMetric === 'workouts' && styles.toggleActive,
            ]}
          >
            <Text style={[
              styles.toggleText,
              chartMetric === 'workouts' && styles.toggleTextActive,
            ]}>
              Workouts
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              selected: chartMetric === 'minutes',
            }}
            onPress={() => setChartMetric('minutes')}
            style={[
              styles.toggleButton,
              chartMetric === 'minutes' && styles.toggleActive,
            ]}
          >
            <Text style={[
              styles.toggleText,
              chartMetric === 'minutes' && styles.toggleTextActive,
            ]}>
              Minutes
            </Text>
          </Pressable>
        </View>

        <Text style={styles.subtitle}>
          {chartMetric === 'workouts'
            ? 'Number of workouts completed each week'
            : 'Total minutes exercised each week'}
        </Text>

  <View style={styles.chartRow}>
  {weeklyCounts.map(week => {
  const value = week[chartMetric];

  const barHeight =
    value > 0
      ? Math.max(8, (value / maxWeeklyValue) * 140)
      : 0;

      const weekDate = new Date(
        `${week.weekStart}T00:00:00`
      );

      return (
        <View
          key={week.weekStart}
          style={styles.chartColumn}
          accessible
          accessibilityLabel={`Week of ${weekDate.toLocaleDateString(
            'en-US',
            { month: 'long', day: 'numeric' }
          )}, ${value} ${
            chartMetric === 'workouts'
              ? value === 1 ? 'workout' : 'workouts'
              : value === 1 ? 'minute' : 'minutes'
          }`}
        >
          <Text style={styles.chartValue}>
            {value}
          </Text>

          <View style={styles.chartBarArea}>
            {value > 0 ? (
              <View
                style={[
                  styles.chartBar,
                  { height: barHeight },
                ]}
              />
            ) : (
              <View style={styles.emptyBar} />
            )}
          </View>

      <Text style={styles.chartLabel}>
        {weekDate.toLocaleDateString('en-US', {
          month: 'short',
        })}
        {'\n'}
        {weekDate.getDate()}
      </Text>
        </View>
      );
    })}
    </View>
    </>
  )}
  </View>
  <StreakCalendar />
      </View>
    );
  }

  const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
    gap: 16,
  },

  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#203535',
  },

  subtitle: {
    fontSize: 14,
    color: '#526666',
  },

xpCard: {
    backgroundColor: '#F1F1F1',
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },
  
  levelText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#203535',
  },
  
  xpText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#028A8A',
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

  statsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    gap: 12,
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
  fontSize: 13,
  color: '#203535',
},

statValue: {
  fontSize: 24,
  fontWeight: '700',
  color: '#203535',
},

calendarCard: {
  backgroundColor: '#FFFFFF',
  borderRadius: 18,
  padding: 20,
  gap: 12,
},

calendarRow: {
  flexDirection: 'row',
  gap: 4,
},

calendarDay: {
  flex: 1,
  alignItems: 'center',
  gap: 8,
},

calendarLabel: {
  fontSize: 11,
  color: '#526666',
},

calendarDate: {
  width: '100%',
  minHeight: 54,
  borderRadius: 12,
  backgroundColor: '#F1F1F1',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 2,
},

completedDate: {
  backgroundColor: '#B7EFDE',
},

calendarNumber: {
  fontSize: 15,
  fontWeight: '600',
  color: '#203535',
},

calendarCheck: {
  fontSize: 13,
  color: '#087F80',
},

chartCard: {
  backgroundColor: '#FFFFFF',
  borderRadius: 18,
  padding: 20,
  gap: 12,
},

chartRow: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: 4,
},

chartColumn: {
  flex: 1,
  minWidth: 0,
  alignItems: 'center',
  gap: 6,
},

chartValue: {
  fontSize: 11,
  color: '#526666',
},

chartBarArea: {
  height: 140,
  width: '100%',
  justifyContent: 'flex-end',
  alignItems: 'center',
},

chartBar: {
  width: '65%',
  backgroundColor: '#028A8A',
  borderTopLeftRadius: 6,
  borderTopRightRadius: 6,
},

emptyBar: {
  width: '65%',
  height: 5,
  backgroundColor: '#E4EDED',
  borderWidth: 1,
  borderColor: '#C9DADA',
  borderRadius: 4,
},

chartLabel: {
  fontSize: 11,
  color: '#526666',
  textAlign: 'center',
  width: '100%',
  lineHeight: 15,
},

chartToggle: {
  flexDirection: 'row',
  backgroundColor: '#F1F1F1',
  borderRadius: 12,
  padding: 4,
  gap: 4,
},

toggleButton: {
  flex: 1,
  minHeight: 44,
  paddingVertical: 10,
  borderRadius: 9,
  alignItems: 'center',
  justifyContent: 'center',
},

toggleActive: {
  backgroundColor: '#028A8A',
},

toggleText: {
  fontSize: 14,
  fontWeight: '600',
  color: '#526666',
},

toggleTextActive: {
  color: '#FFFFFF',
},

chartStatus: {
  minHeight: 180,
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  padding: 16,
},

chartErrorText: {
  fontSize: 14,
  color: '#526666',
  textAlign: 'center',
},

retryButton: {
  backgroundColor: '#028A8A',
  paddingVertical: 12,
  paddingHorizontal: 24,
  borderRadius: 10,
  minHeight: 44,
  justifyContent: 'center',
},

retryButtonText: {
  color: '#FFFFFF',
  fontWeight: '600',
  fontSize: 14,
},
overviewCard: {
  backgroundColor: '#FFFFFF',
  borderRadius: 18,
  padding: 20,
  gap: 12,
},
});
