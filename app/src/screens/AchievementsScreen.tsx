import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  errorMessage,
  fetchChallenges,
  fetchMedalStats,
} from '../lib/challenges';
import type { ChallengeData, MedalStats } from '../lib/challenges';
import { medalDate, medalProgress } from '../lib/medalProgress';
import MedalArtwork from '../components/MedalArtwork';
import ChallengeCover from '../components/ChallengeCover';

const CATEGORIES = [
  { id: 'medal', label: 'Medals' },
  { id: 'challenge', label: 'Challenges' },
] as const;

type Props = {
  onBack: () => void;
};

export default function AchievementsScreen({ onBack }: Props) {
  const [data, setData] = useState<ChallengeData | null>(null);
  // Workouts and streak for the progress hints. null until they load, or if they can't.
  const [stats, setStats] = useState<MedalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  // Start with regular milestones; users can switch to challenge rewards.
  const [category, setCategory] =
    useState<'medal' | 'challenge'>('medal');

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError('');

    fetchChallenges()
      .then(result => {
        if (active) setData(result);
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    // Loads at the same time. If this one fails the medals still show, without hints.
    fetchMedalStats()
      .then(result => {
        if (active) setStats(result);
      })
      .catch(() => {
        if (active) setStats(null);
      });

    return () => {
      active = false;
    };
  }, [reload]);

// Category comes directly from the backend, so renamed rewards need no edits.
  const visibleMedals = data?.medals.filter(
    medal => medal.category === category
  ) ?? [];


  return (
    <View style={styles.screen}>
      <Pressable
        accessibilityRole="button"
        onPress={onBack}
        style={styles.button}
      >
        <Text style={styles.body}>← Back</Text>
      </Pressable>

      <Text style={styles.eyebrow}>Badge Collection</Text>
      <Text style={styles.title}>Achievements</Text>

      <View accessibilityRole="tablist" style={styles.tabs}>
        {CATEGORIES.map(item => (
          <Pressable
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: item.id === category }}
            onPress={() => setCategory(item.id)}
            style={[styles.tab, item.id === category && styles.selectedTab]}
          >
            <Text style={styles.tabText}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color="#006868" />
      ) : error ? (
        <View>
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
          <Pressable
            accessibilityRole="button"
            style={styles.button}
            onPress={() => setReload(value => value + 1)}
          >
            <Text style={styles.body}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.grid}>
          {visibleMedals.map(medal => {
            // Each card needs its own medal and earned record.
            // These variables exist only inside this map callback.
            const earned = data?.earnedMedals.find(
              item => item.achievement_id === medal.id
            );
            const earnedOn = earned ? medalDate(earned.unlocked_at) : '';
            const hint =
              !earned && stats
                ? medalProgress(medal.rule, stats.workouts, stats.streak)
                : null;

            return (
              <View key={medal.id} style={styles.card}>
                {/* Medals have round artwork, challenges use their tall cover. */}
                {medal.category === 'medal' ? (
                  <MedalArtwork
                    medalId={medal.id}
                    width={72}
                    height={72}
                  />
                ) : (
                  <ChallengeCover
                    challengeId={medal.id}
                    width={66}
                    height={108}
                  />
                )}

                <Text style={styles.name}>{medal.name}</Text>

                {!!medal.description && (
                  <Text style={styles.body}>
                    {medal.description}
                  </Text>
                )}

                {/* Display the configured reward without granting XP here. */}
                <Text style={styles.body}>
                  {medal.xp_reward} XP reward
                </Text>

                {/* Keeps the status at the bottom when two cards in a row differ. */}
                <View style={styles.spacer} />

                {hint ? (
                  <View style={styles.progress}>
                    <View
                      accessibilityRole="progressbar"
                      accessibilityLabel={`${medal.name} progress`}
                      accessibilityValue={{
                        min: 0,
                        max: hint.target,
                        now: hint.current,
                        text: hint.label,
                      }}
                      style={styles.track}
                    >
                      <View
                        style={[
                          styles.fill,
                          { width: `${(hint.current / hint.target) * 100}%` },
                        ]}
                      />
                    </View>
                    <Text style={styles.status}>{hint.label}</Text>
                  </View>
                ) : (
                  <Text style={styles.status}>
                    {earned
                      ? `${medal.category === 'challenge' ? 'Completed' : 'Earned'} ${earnedOn}`.trim()
                      : 'Not earned yet'}
                  </Text>
                )}
              </View>
            );
          })}


          {visibleMedals.length === 0 && (
            <Text style={styles.body}>
              {category === 'medal'
                ? 'No medals to show right now.'
                : 'No challenges to show right now.'}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({

      // Both categories share the existing compact reward grid.
  tabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D4E7E7',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedTab: {
    backgroundColor: '#FFC29E',
    borderColor: '#FFC29E',
  },
  tabText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: '#494949',
    textAlign: 'center',
  },
  screen: { 
    gap: 12, 
    paddingBottom: 24, 
},
  button: { 
    minHeight: 44, 
    alignSelf: 'flex-start', 
    justifyContent: 'center', 
},
  eyebrow: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    letterSpacing: 1,
    color: '#111111',
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    color: '#494949',
    marginBottom: 16,
  },
  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: '#494949',
    paddingHorizontal: 18,
    marginTop: 8,
    marginBottom: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 18, 
    rowGap: 12,
  },
  card: {
    width: '48%',
    minHeight: 132,
    paddingHorizontal: 8,
    paddingVertical: 12, 
    borderRadius: 16,
    backgroundColor: '#FFC29E',
    alignItems: 'center',
    gap: 5,
  },
  artwork: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  name: {
    fontFamily: 'Inter_500Medium',
    fontSize: 15,
    color: '#494949',
    textAlign: 'center',
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    lineHeight: 14, 
    color: '#494949',
    textAlign: 'center',
  },
  status: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    lineHeight: 15,
    color: '#494949',
    textAlign: 'center',
  },
  spacer: {
    flexGrow: 1,
  },
  progress: {
    width: '100%',
    gap: 4,
  },
  track: {
    height: 6,
    marginHorizontal: 8,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#006868',
  },
  error: { fontSize: 12, color: '#A32929' },
});