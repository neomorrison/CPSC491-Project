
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
} from '../lib/workouts';

export default function StreakCalendar() {
  const [calendar, setCalendar] =
    useState<StreakCalendarData | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);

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
        <View style={{ gap: 8 }}>
          <Text>Current streak: {calendar.current} days</Text>
          <Text>Best streak: {calendar.best} days</Text>
          <Text>Freezes available: {calendar.freezesLeft}</Text>
          <Text>Calendar records: {calendar.days.length}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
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
