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

  const STATUS_STYLES: Record<
  StreakDayStatus,
  { background: string; color: string; label: string }
> = {
  workout: {
    background: '#028A8A',
    color: '#FFFFFF',
    label: 'Workout completed',
  },
  made_up: {
    background: '#B7EFDE',
    color: '#006868',
    label: 'Made up',
  },
  frozen: {
    background: '#DCEBFA',
    color: '#245B91',
    label: 'Freeze used',
  },
  missed: {
    background: '#FFD5D5',
    color: '#B42318',
    label: 'Missed workout',
  },
  make_up_open: {
    background: '#FFA7D6',
    color: '#80335F',
    label: 'Make-up available',
  },
  due: {
    background: '#FFAA75',
    color: '#703A16',
    label: 'Due today',
  },
  rest: {
    background: '#EEEEEE',
    color: '#526666',
    label: 'Rest day',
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

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Streak Calendar</Text>

      {loading ? (
        <ActivityIndicator color="#028A8A" />
      ) : error ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.error}>{error}</Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => setRequestId(previous => previous + 1)}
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
                accessibilityLabel={`${item.date}, ${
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
      />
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


  {calendar.pendingMissedDay ? (
  <Text style={styles.warningText}>
    You missed your workout on {calendar.pendingMissedDay}.
    Complete a workout today to make it up and protect
    your streak.
  </Text>
) : calendar.atRisk ? (
  <Text style={styles.warningText}>
    Complete a workout today to protect your streak.
  </Text>
) : (
  <Text style={styles.protectionText}>
    Your streak is not currently at risk.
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
        fontWeight: '700',
        color: '#006868',
      },
      protectionText: {
        fontSize: 12,
        color: '#526666',
      },
      warningText: {
        fontSize: 12,
        fontWeight: '600',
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
    width: 12,
    height: 12,
    borderRadius: 4,
  },
  legendLabel: {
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
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#E4F5EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrow: {
    fontSize: 28,
    fontWeight: '600',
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
    fontWeight: '700',
    color: '#006868',
  },
  statLabel: {
    fontSize: 12,
    color: '#203535',
    textAlign: 'center',
    marginTop: 4,
  },
  monthTitle: {
    fontSize: 18,
    fontWeight: '700',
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
    fontWeight: '600',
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
    fontSize: 14,
    fontWeight: '600',
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#203535',
  },
  error: {
    color: '#B42318',
    fontSize: 14,
  },
  retry: {
    color: '#028A8A',
    fontWeight: '600',
    paddingVertical: 8,
  },
});
