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
} from '../lib/challenges';
import type { ChallengeData } from '../lib/challenges';
import MedalArtwork from '../components/MedalArtwork';

type Props = {
  onBack: () => void;
};

export default function AchievementsScreen({ onBack }: Props) {
  const [data, setData] = useState<ChallengeData | null>(null);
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

            return (
              <View key={medal.id} style={styles.card}>
                {/* Challenge covers belong on the Challenges screen.
                    Only regular medals display circular medal artwork. */}
                {medal.category === 'medal' ? (
                  <MedalArtwork
                    medalId={medal.id}
                    width={72}
                    height={72}
                  />
                ) : (
                  <Text style={styles.status}>Challenge</Text>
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

                <Text style={styles.status}>
                  {earned
                    ? medal.category === 'challenge'
                      ? 'Challenge completed'
                      : 'Earned'
                    : 'Not earned yet'}
                </Text>
              </View>
            );
          })}


          {visibleMedals.length === 0 && (
            <Text style={styles.body}>
              No medals have been added yet.
            </Text>
          )}

          {/* Keep future-content messaging separate from collectible medals. */}
        <View style={styles.comingSoonRow}>
           <Text style={styles.comingSoonText}>
               More medals on the way
           </Text>
        </View>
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
  comingSoonRow: {
     width: '100%',
     marginTop: 12,
     paddingHorizontal: 16,
     paddingVertical: 16,
     borderRadius: 14,
     backgroundColor: '#FFFFFF',
     alignItems: 'center',
     justifyContent: 'center',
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
    fontSize: 9,
    color: '#494949',
  },
  comingSoon: {
    width: '48%',
    minHeight: 132,
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    justifyContent: 'flex-end',
  },
  comingSoonText: {
  fontFamily: 'Inter_500Medium',
  fontSize: 12,
  color: '#727272',
  textAlign: 'center',
},
  error: { fontSize: 12, color: '#A32929' },
});