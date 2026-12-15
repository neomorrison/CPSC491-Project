import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
} from 'react-native';

import {
    fetchStreakCalendar,
    type StreakCalendar as StreakCalendarData,
    type StreakDayStatus,
  } from '../lib/workouts';
import { formatDay, streakMessage } from '../lib/progressHistory';

  const STATUS_STYLES: Record<
  StreakDayStatus,
  // mark is the small sign in the tile, so the color is never the only clue
  { background: string; color: string; label: string; mark: string }
> = {
  workout: {
    background: '#028A8A',
    color: '#FFFFFF',
    label: 'Workout completed',
    mark: '✓',
  },
  made_up: {
    background: '#B7EFDE',
    color: '#006868',
    label: 'Made up',
    mark: '+',
  },
  frozen: {
    background: '#DCEBFA',
    color: '#245B91',
    label: 'Freeze used',
    mark: '*',
  },
  missed: {
    background: '#FFD5D5',
    color: '#B42318',
    label: 'Missed workout',
    mark: '✕',
  },
  make_up_open: {
    background: '#FFA7D6',
    color: '#80335F',
    label: 'Make-up available',
    mark: '!',
  },
  due: {
    background: '#FFAA75',
    color: '#703A16',
    label: 'Due today',
    mark: '•',
  },
  rest: {
    background: '#EEEEEE',
    color: '#526666',
    label: 'Rest day',
    mark: '·',
  },
};

const WEEKDAYS = [
  'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun',
];

export default function StreakCalendar() {
  const [calendar, setCalendar] =
    useState<StreakCalendarData | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadCalendar() {
      setLoading(true);
      setError(null);

      try {
        const data = await fetchStreakCalendar(366);

        if (active) {
          setCalendar(data);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not load your streak calendar.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadCalendar();

    return () => {
      active = false;
    };
  }, [requestId]);

const [year, month] = (calendar?.today ?? '2000-01-01')
.split('-')
.map(Number);

const displayedMonth = new Date(
year,
month - 1 + monthOffset,
1
);

const displayedYear = displayedMonth.getFullYear();
const displayedMonthIndex = displayedMonth.getMonth();

const monthLabel = displayedMonth.toLocaleDateString(
'en-US',
{ month: 'long', year: 'numeric' }
);

const firstWeekday = (displayedMonth.getDay() + 6) % 7;

const daysInMonth = new Date(
displayedYear,
displayedMonthIndex + 1,
0
).getDate();

const statusByDate = new Map(
calendar?.days.map(day => [day.date, day.status]) ?? []
);

const calendarDays = [
...Array.from({ length: firstWeekday }, () => null),
...Array.from({ length: daysInMonth }, (_, index) => {
  const day = index + 1;

  const date = `${displayedYear}-${String(
    displayedMonthIndex + 1
  ).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    day,
    date,
    status: statusByDate.get(date),
    isToday: date === calendar?.today,
    isFuture: calendar ? date > calendar.today : false,
  };
}),
];

  const message = calendar ? streakMessage(calendar) : null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Streak Calendar</Text>

      {loading ? (
        <ActivityIndicator
          color="#028A8A"
          accessibilityLabel="Loading your streak calendar"
        />
      ) : error ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.error}>{error}</Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => setRequestId(previous => previous + 1)}
            style={styles.retryButton}
          >
            <Text style={styles.retry}>Try again</Text>
          </Pressable>
        </View>

) : calendar ? (
    <View style={{ gap: 16 }}>
      <View style={styles.statsRow}>
        {[
          { label: 'Current streak', value: calendar.current },
          { label: 'Best streak', value: calendar.best },
          { label: 'Freezes left', value: calendar.freezesLeft },
        ].map(item => (
          <View key={item.label} style={styles.statBox}>
            <Text style={styles.statValue}>{item.value}</Text>
            <Text style={styles.statLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

<View style={styles.monthNavigation}>
  <Pressable
    accessibilityRole="button"
    accessibilityLabel="Previous month"
    disabled={monthOffset <= -11}
    onPress={() =>
      setMonthOffset(previous => Math.max(-11, previous - 1))
    }
    style={[
      styles.navButton,
      monthOffset <= -11 && styles.navDisabled,
    ]}
  >
    <Text style={styles.navArrow}>‹</Text>
  </Pressable>

  <Text style={styles.monthTitle}>{monthLabel}</Text>

  <Pressable
    accessibilityRole="button"
    accessibilityLabel="Next month"
    disabled={monthOffset >= 0}
    onPress={() =>
      setMonthOffset(previous => Math.min(0, previous + 1))
    }
    style={[
      styles.navButton,
      monthOffset >= 0 && styles.navDisabled,
    ]}
  >
    <Text style={styles.navArrow}>›</Text>
  </Pressable>
</View>


      <View style={styles.calendarGrid}>
        {WEEKDAYS.map(day => (
          <View key={day} style={styles.dayCell}>
            <Text style={styles.weekday}>{day}</Text>
          </View>
        ))}

        {calendarDays.map((item, index) => {
          if (!item) {
            return (
              <View
                key={`empty-${index}`}
                style={styles.dayCell}
              />
            );
          }

          const status = item.status
            ? STATUS_STYLES[item.status]
            : undefined;

          return (
            <View key={item.date} style={styles.dayCell}>
              <View
                accessible
                accessibilityLabel={`${formatDay(item.date, calendar.today)}, ${
                  item.isFuture
                    ? 'Future date'
                    : status?.label ?? 'No recorded status'
                }${item.isToday ? ', today' : ''}`}
                style={[
                  styles.dayTile,
                  {
                    backgroundColor:
                      status?.background ?? '#F5F5F5',
                    borderColor: item.isToday
                      ? '#006868'
                      : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayNumber,
                    {
                      color: item.isFuture
                        ? '#999999'
                        : status?.color ?? '#526666',
                    },
                  ]}
                >
                  {item.day}
                </Text>

                {status && (
                  <Text style={[styles.dayMark, { color: status.color }]}>
                    {status.mark}
                  </Text>
                )}
              </View>
            </View>
          );
        })}
      </View>

<View style={styles.legend}>
  {Object.entries(STATUS_STYLES).map(([key, status]) => (
    <View key={key} style={styles.legendItem}>
      <View
        style={[
          styles.legendColor,
          { backgroundColor: status.background },
        ]}
      >
        <Text style={[styles.legendMark, { color: status.color }]}>
          {status.mark}
        </Text>
      </View>
      <Text style={styles.legendLabel}>
        {status.label}
      </Text>
    </View>
  ))}
</View>

<View style={styles.protectionCard}>
  <Text style={styles.protectionTitle}>
    Streak Protection
  </Text>

  <Text style={styles.protectionText}>
    Weekly freezes available: {calendar.freezesLeft} of 1
  </Text>


  {message && (
    <Text style={message.warning ? styles.warningText : styles.protectionText}>
      {message.text}
    </Text>
  )}

</View>

    </View>
  ) : null}

    </View>
  );
}

const styles = StyleSheet.create({
    protectionCard: {
        backgroundColor: '#E4F5EF',
        borderRadius: 12,
        padding: 12,
        gap: 6,
      },
      protectionTitle: {
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
        color: '#006868',
      },
      protectionText: {
        fontFamily: 'Inter_400Regular',
        fontSize: 12,
        color: '#526666',
      },
      warningText: {
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
        color: '#B42318',
      },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
  },
  legendItem: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 6,
  },
  legendColor: {
    width: 18,
    height: 18,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendMark: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    lineHeight: 12,
  },
  legendLabel: {
    fontFamily: 'Inter_400Regular',
    flex: 1,
    fontSize: 11,
    color: '#526666',
  },

  monthNavigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#E4F5EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrow: {
    fontSize: 28,
    fontFamily: 'Inter_600SemiBold',
    color: '#006868',
  },
  navDisabled: {
    opacity: 0.35,
  },

  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#B7EFDE',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 22,
    fontFamily: 'Inter_700Bold',
    color: '#006868',
  },
  statLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#203535',
    textAlign: 'center',
    marginTop: 4,
  },
  monthTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: '#203535',
    textAlign: 'center',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    padding: 3,
  },
  weekday: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: '#526666',
    textAlign: 'center',
    paddingVertical: 6,
  },
  dayTile: {
    aspectRatio: 1,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNumber: {
    fontSize: 13,
    lineHeight: 15,
    fontFamily: 'Inter_600SemiBold',
  },
  dayMark: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    lineHeight: 12,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: '#203535',
  },
  error: {
    fontFamily: 'Inter_400Regular',
    color: '#B42318',
    fontSize: 14,
  },
  retryButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  retry: {
    color: '#006868',
    fontFamily: 'Inter_600SemiBold',
  },
});
