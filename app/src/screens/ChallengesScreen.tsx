import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  challengeRequirement,
  currentEnrollment,
  errorMessage,
  fetchChallenges,
  joinChallenge,
  leaveChallenge,
  localToday,
} from '../lib/challenges';
import type { ChallengeData } from '../lib/challenges';

import ChallengeCover from '../components/ChallengeCover';
import MedalArtwork from '../components/MedalArtwork';

// Each background reverses the colors used on its cover's border.
// Array order is top color, then bottom color.
const challengeGradients: Record<string, [string, string]> = {
  breezy: [
    '#082054', // Temporary: replace with the bright-blue bottom-border hex.
    '#082054',
  ],
  firestarter: ['#FF3117', '#800E00'],
  expeditionist: ['#EF6006', '#004A4A'],
  go_getter: ['#FFF71C', '#51A5C5'],
  harmonious: ['#06C38B', '#004A4A'],
}; 
type Props = {
  onBack: () => void;
  onViewMedals: () => void;
};

export default function ChallengesScreen({
  onBack,
  onViewMedals,
}: Props) {
  const [data, setData] = useState<ChallengeData | null>(null);
  const [index, setIndex] = useState(0);
  const [medalIndex, setMedalIndex] = useState(0);
    // Automatic and joinable challenges have independent carousel positions.
  const [questIndex, setQuestIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const joiningRef = useRef(false);
  // Web hover feedback for the Join button
  const [joinHovered, setJoinHovered] = useState(false); 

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


    // Automatic challenge medals share the achievements catalog.
  // Filter by category rather than hardcoding Firestarter or other names.
  const quests = data?.medals.filter(
    item => item.category === 'challenge'
  ) ?? [];

  // Keep the selected index valid if the catalog changes after a refresh.
  const currentQuestIndex = quests.length
    ? questIndex % quests.length
    : 0;

  const quest = quests[currentQuestIndex];

  // The backend's saved unlock record is the source of truth.
  const questEarned = Boolean(
    quest &&
    data?.earnedMedals.some(
      item => item.achievement_id === quest.id
    )
  );

  function moveQuest(direction: number) {
    if (quests.length < 2) return;

    setQuestIndex(
      (currentQuestIndex + direction + quests.length) % quests.length
    );
  }

  const challenges = data?.challenges ?? [];
  const currentIndex = challenges.length
    ? index % challenges.length
    : 0;
  const challenge = challenges[currentIndex];

  // Only this day's/week's row counts, so a finished daily or weekly challenge can be joined again.
  const enrollment = challenge
    ? currentEnrollment(data?.enrollments ?? [], challenge.id, localToday())
    : undefined;

  const completed = enrollment?.status === 'completed';
  const enrolled = enrollment?.status === 'active';

  // Browse every regular medal, independently of challenge covers.
const medals = data?.medals.filter(
  item => item.category === 'medal'
) ?? [];

const currentMedalIndex = medals.length
  ? medalIndex % medals.length
  : 0;

const medal = medals[currentMedalIndex];

// Only saved backend unlocks reveal the actual medal artwork.
const medalEarned = Boolean(
  medal &&
  data?.earnedMedals.some(
    item => item.achievement_id === medal.id
  )
);

  async function join() {
    if (!challenge || joiningRef.current || enrolled || completed) {
      return;
    }

    joiningRef.current = true;
    setJoining(true);
    setError('');
    setNotice('');

    try {
      await joinChallenge(challenge.id);
    } catch (caught: unknown) {
      setError(errorMessage(caught));
      joiningRef.current = false;
      setJoining(false);
      return;
    }

    // Joining succeeded. A refresh failure must not imply it failed.
    setNotice('Challenge joined.');

    try {
      setData(await fetchChallenges());
    } catch (caught: unknown) {
      setError(
        `You joined successfully, but progress could not refresh. ${
          errorMessage(caught)
        }`
      );
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  }

  async function leave() {
    if (!challenge || joiningRef.current || !enrolled) return;

    joiningRef.current = true;
    setJoining(true);
    setError('');
    setNotice('');

    try {
      await leaveChallenge(challenge.id);
      setNotice('You left the challenge.');
      setData(await fetchChallenges());
    } catch (caught: unknown) {
      setError(errorMessage(caught));
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  }

  function moveChallenge(direction: number) {
    if (!challenges.length) return;

    setIndex(
      (currentIndex + direction + challenges.length) %
        challenges.length
    );
    setError('');
    setNotice('');
  }

  function moveMedal(direction: number) {
  if (medals.length < 2) return;

  setMedalIndex(
    (currentMedalIndex + direction + medals.length) %
      medals.length
  );
}

  return (
    <View style={styles.screen}>
      <View style={styles.heading}>
        <Text style={styles.eyebrow}>Join a quest</Text>
        <Text style={styles.title}>Challenges & Medals</Text>
      </View>

      {loading ? (
        <ActivityIndicator color="#006868" />
      ) : (
        <>
          {!!error && (
            <View style={{ gap: 8 }}>
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setReload(value => value + 1)}
                style={styles.back}
              >
                <Text style={styles.body}>Refresh</Text>
              </Pressable>
            </View>
          )}

          {!!notice && (
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              {notice}
            </Text>
          )}

          {data && (
            <>

                          {/* Named challenges unlock automatically.
                  They are achievement records, not joinable enrollments. */}
              <View style={styles.challengePanel}>
                <Text style={styles.panelTitle}>Challenges</Text>

                <Text style={styles.subtitle}>
                  An exciting way to stay consistent
                </Text>

                {quest ? (
                  <>
                    <View style={styles.carousel}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Previous automatic challenge"
                        disabled={quests.length < 2}
                        onPress={() => moveQuest(-1)}
                        style={styles.arrowButton}
                      >
                        <Text style={styles.arrow}>←</Text>
                      </Pressable>

                      <LinearGradient
                         colors={
                           challengeGradients[quest.id] ??
                           ['#006868', '#004A4A']
                         }
                         start={{ x: 0.5, y: 0 }}
                         end={{ x: 0.5, y: 1 }}
                         style={styles.challengeCard}
                      >
                       {/* Challenge covers remain visible regardless of completion. */}
                        <ChallengeCover
                           challengeId={quest.id}
                           width={110}
                           height={180}
                        />

                       {/* A dark backing keeps light text readable on bright gradients. */}
                        <View style={styles.questTextPanel}>
                          <Text style={styles.questName}>
                             {quest.name}
                          </Text>

                          <Text style={styles.questDescription}>
                             {quest.description}
                          </Text>

                          <Text style={styles.questReward}>
                             {quest.xp_reward} XP reward
                          </Text>
                        </View>
                     </LinearGradient>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Next automatic challenge"
                        disabled={quests.length < 2}
                        onPress={() => moveQuest(1)}
                        style={styles.arrowButton}
                      >
                        <Text style={styles.arrow}>→</Text>
                      </Pressable>
                    </View>

                    {/* Display backend unlock status without a Join button.
                        No numerical progress is invented for these rules. */}
                    {/* These challenges award XP; their artwork is only a cover. */}
                  <Text style={styles.panelTitle}>
                    {questEarned ? 'Completed' : 'Automatically tracked'}
                  </Text>

                  <Text style={styles.progress}>
                    {questEarned
                       ? 'Challenge completed.'
                       : 'Complete the requirements to earn XP.'}
                  </Text>
                  </>
                ) : (
                  <Text style={styles.body}>
                    No automatic challenges are available yet.
                  </Text>
                )}
              </View>

              {!!quests.length && (
                <Text style={styles.position}>
                  {currentQuestIndex + 1} / {quests.length}
                </Text>
              )}

 {/* Full-width gradient matches the updated daily/weekly mockup. */}
<View style={styles.dailyPanel}>
  <LinearGradient
    colors={['#F3A7EF', '#FFAA75']}
    start={{ x: 0.5, y: 0 }}
    end={{ x: 0.5, y: 1 }}
    style={styles.weeklyGradient}
  >
    <Text style={styles.dailyTitle}>
      Daily / Weekly Challenges
    </Text>

    <Text style={styles.weeklySubtitle}>
      An exciting way to stay consistent
    </Text>

    {challenge ? (
      <View style={styles.weeklyCarousel}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous challenge"
          disabled={joining || challenges.length < 2}
          onPress={() => moveChallenge(-1)}
          style={styles.arrowButton}
        >
          <Text style={styles.arrow}>←</Text>
        </Pressable>

        <View style={styles.weeklyDetails}>
          <Text style={styles.weeklyName}>
            {challenge.name}
          </Text>

          <Text style={styles.weeklyDescription}>
            {challenge.description ||
              challengeRequirement(challenge)}
          </Text>

          <Text style={styles.weeklyReward}>
            {challenge.xp_reward} XP reward
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next challenge"
          disabled={joining || challenges.length < 2}
          onPress={() => moveChallenge(1)}
          style={styles.arrowButton}
        >
          <Text style={styles.arrow}>→</Text>
        </Pressable>
      </View>
    ) : (
      <Text style={styles.weeklyDescription}>
        No challenges are available yet.
      </Text>
    )}
  </LinearGradient>

  {challenge && (
    <View style={styles.weeklyFooter}>
      {/* Preserve the existing backend enrollment action. */}
      <Pressable
  accessibilityRole="button"
  accessibilityState={{
    disabled: joining || enrolled || completed,
    busy: joining,
  }}
  disabled={joining || enrolled || completed}
  onPress={join}
  onHoverIn={() => setJoinHovered(true)}
  onHoverOut={() => setJoinHovered(false)}
  style={({ pressed }) => [
    styles.weeklyJoin,
    joinHovered &&
      !joining &&
      !enrolled &&
      !completed &&
      styles.weeklyJoinHovered,
    pressed && styles.weeklyJoinPressed,
    (joining || enrolled || completed) &&
      styles.weeklyJoinDisabled,
  ]}
>
  <Text style={styles.weeklyJoinText}>
    {joining
      ? 'Joining…'
      : completed
        ? 'Completed'
        : enrolled
          ? 'Joined'
          : 'Join challenge'}
  </Text>
</Pressable>

      {enrolled && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: joining }}
          disabled={joining}
          onPress={leave}
        >
          <Text style={[styles.progress, styles.leaveLink]}>Leave challenge</Text>
        </Pressable>
      )}

      <Text style={styles.progress}>
        {completed
          ? 'Challenge completed'
          : 'Complete this challenge to earn XP'}
      </Text>

      {/* Show saved progress separately from the challenge description. */}
      {enrollment && (
        <>
          <Text style={styles.weeklyProgress}>
            {enrollment.progress} / {challenge.target}
          </Text>

          <Text style={styles.progress}>
            {enrollment.start_date} → {enrollment.end_date}
          </Text>

          {!completed && (
            <Text style={styles.progress}>
              Status: {enrollment.status}
            </Text>
          )}
        </>
      )}

      <Text style={styles.progress}>
        Level {challenge.min_level}+ • {challenge.difficulty}
      </Text>
    </View>
  )}
</View>


{!!challenges.length && (
  <View
    accessibilityLabel={`Challenge ${currentIndex + 1} of ${challenges.length}`}
    style={styles.pagination}
  >
    {challenges.map((item, dotIndex) => (
      <View
        key={item.id}
        style={[
          styles.dot,
          dotIndex === currentIndex && styles.activeDot,
        ]}
      />
    ))}
  </View>
)}

              <View style={styles.medalHeading}>
                <Text style={styles.sectionTitle}>Medals</Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={onViewMedals}
                  style={styles.back}
                >
                  <Text style={styles.body}>View all →</Text>
                </Pressable>
              </View>

              <View style={styles.carousel}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous medal"
                  disabled={medals.length < 2}
                  onPress={() => moveMedal(-1)}
                  style={styles.arrowButton}
                >
                  <Text style={styles.arrow}>←</Text>
                </Pressable>

                  {/* Keep the artwork and description inside one medal card.
                    This opening View matches the closing View below. */}
                <View style={styles.medalCard}>
  {medal && medalEarned ? (
    <MedalArtwork
      medalId={medal.id}
      width={60}
      height={60}
    />
  ) : (
    // Unearned medals use a white circle with a centered lock.
    <View style={styles.lockCircle}>
      <View accessible={false} style={styles.lockShackle} />
      <View accessible={false} style={styles.lockBody}>
        <View style={styles.lockKeyhole} />
      </View>
    </View>
  )}

  <View style={{ flex: 1, gap: 5 }}>
    <Text style={styles.medalName}>
      {medal?.name ?? 'Medals'}
    </Text>

    <Text style={styles.medalDescription}>
      {medal?.description ?? 'No medals are available yet.'}
    </Text>

    {medal && (
      <Text style={styles.medalStatus}>
        {medalEarned ? 'Earned' : 'Not earned yet'}
      </Text>
    )}
  </View>
</View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next medal"
                  disabled={medals.length < 2}
                  onPress={() => moveMedal(1)}
                  style={styles.arrowButton}
                >
                  <Text style={styles.arrow}>→</Text>
                </Pressable>
              </View>

              {/* Pagination includes every regular medal. */}
{!!medals.length && (
  <View style={styles.pagination}>
    {medals.map((item, dotIndex) => (
      <View
        key={item.id}
        style={[
          styles.dot,
          dotIndex === currentMedalIndex && styles.activeDot,
        ]}
      />
    ))}
  </View>
)}
            </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({

  screen: { 
    gap: 10, 
    paddingBottom: 20,
  },
  back: { 
    minHeight: 44, 
    justifyContent: 'center' 
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#494949',
  },
  heading: { 
    gap: 8, 
    marginBottom: 6, 
  },
  // The gradient holds the title and challenge;
// enrollment information stays in the white footer.
weeklyGradient: {
  paddingTop: 16,
  paddingBottom: 14,
  gap: 8, 
},
weeklySubtitle: {
  fontFamily: 'Inter_500Medium',
  fontSize: 13,
  lineHeight: 19,
  color: '#494949',
  textAlign: 'center',
  paddingHorizontal: 16,
},
weeklyCarousel: {
  flexDirection: 'row',
  alignItems: 'center',
  marginTop: 6,
},
weeklyDetails: {
  flex: 1,
  minWidth: 0,
  alignItems: 'center',
  paddingVertical: 14,
  gap: 12,
},
weeklyName: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 20,
  lineHeight: 27,
  color: '#494949',
  textAlign: 'center',
},
weeklyDescription: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 13,
  lineHeight: 20,
  color: '#FFFFFF',
  textAlign: 'center',
  paddingHorizontal: 8,
},
weeklyReward: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 12,
  color: '#494949',
  textAlign: 'center',
},
weeklyFooter: {
  backgroundColor: '#FFFFFF',
  paddingHorizontal: 16,
  paddingVertical: 12,
  alignItems: 'center',
  gap: 5,
},
weeklyJoin: {
  minHeight: 44,
  minWidth: 160,
  paddingHorizontal: 24,
  paddingVertical: 11,
  borderRadius: 24,
  backgroundColor: '#006868',
  alignItems: 'center',
  justifyContent: 'center',
  marginBottom: 4,
},
weeklyJoinText: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 14,
  color: '#FFFFFF',
},
// Feedback for mouse hover and touch/click.
weeklyJoinHovered: {
  backgroundColor: '#004A4A',
},
weeklyJoinPressed: {
  backgroundColor: '#003D3D',
  transform: [{ scale: 0.97 }],
},
weeklyJoinDisabled: {
  backgroundColor: '#657D7D',
},
weeklyProgress: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 12,
  color: '#006868',
  textAlign: 'center',
},
  eyebrow: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    letterSpacing: 1,
    color: '#111111',
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    color: '#494949',
  },
  challengePanel: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingTop: 24,
    paddingBottom: 20, 
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 8,
  },
  panelTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 20,
    color: '#494949',
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#494949',
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  carousel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  arrowButton: {
    width: 34,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: { 
    fontSize: 24, 
    color: '#494949' 
  },
  challengeCard: {
    width: '64%', 
    minHeight: 280,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 16, 
    alignItems: 'center',
    gap: 8,
  },
  challengeArtwork: {
    width: 86,
    height: 110,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    marginTop: 8,
    marginBottom: 2,
  },
  // Separate styles keep the main challenge's light text
// independent of the daily/weekly challenge styles.
questTextPanel: {
  alignSelf: 'stretch',
  paddingHorizontal: 10,
  paddingVertical: 12,
  borderRadius: 14,
  backgroundColor: 'rgba(0, 0, 0, 0.55)',
  gap: 8,
},
questName: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 20,
  lineHeight: 26,
  color: '#FFFFFF',
  textAlign: 'center',
},
questDescription: {
  fontFamily: 'Inter_500Medium',
  fontSize: 12,
  lineHeight: 18,
  color: '#F3F4F6',
  textAlign: 'center',
},
questReward: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 11,
  lineHeight: 16,
  color: '#FFFFFF',
  textAlign: 'center',
},
  challengeName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 20,
    color: '#494949',
    textAlign: 'center',
  },
  challengeDescription: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    lineHeight: 16, 
    color: '#494949',
    textAlign: 'center',
  },
  requirement: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    color: '#494949',
    textAlign: 'center',
  },
  joinButton: {
    marginTop: 18,
    minHeight: 44,
    minWidth: 150,
    padding: 8, 
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinedButton: { backgroundColor: '#CEFF32' },
  progress: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    lineHeight: 17,
    color: '#727272',
    textAlign: 'center',
  },
  leaveLink: {
    textDecorationLine: 'underline',
  },
  position: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    color: '#494949',
    textAlign: 'center',
  },
  medalHeading: {
    marginTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 18,
    color: '#494949',
  },
  medalCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 94,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  medalArtwork: { 
    width: 54, 
    height: 54, 
    borderRadius: 10 
  },
  medalName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: '#494949',
  },
  medalDescription: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#727272',
  },
  // Compact white challenge panel with a full-width action footer.
dailyPanel: {
  backgroundColor: '#FFFFFF',
  borderRadius: 20,
  overflow: 'hidden',
},
dailyHeader: {
  paddingTop: 20,
  paddingHorizontal: 16,
  gap: 7,
},
dailyTitle: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 18,
  lineHeight: 24,
  color: '#494949',
  textAlign: 'center',
},
dailySubtitle: {
  fontFamily: 'Inter_500Medium',
  fontSize: 12,
  lineHeight: 18,
  color: '#727272',
  textAlign: 'center',
},
dailyContent: {
  flex: 1,
  minWidth: 0,
  paddingVertical: 22,
  gap: 10,
},
dailyNameRow: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 10,
  marginBottom: 4,
},
dailyIcon: {
  width: 40,
  height: 40,
  borderRadius: 20,
  backgroundColor: '#B5EDDD',
  borderWidth: 2,
  borderColor: '#06C38B',
  alignItems: 'center',
  justifyContent: 'center',
},
dailyIconText: {
  fontSize: 20,
},
dailyName: {
  flex: 1,
  minWidth: 0,
  fontFamily: 'Inter_600SemiBold',
  fontSize: 16,
  lineHeight: 22,
  color: '#494949',
},
dailyDescription: {
  fontFamily: 'Inter_400Regular',
  fontSize: 12,
  lineHeight: 18,
  color: '#727272',
  textAlign: 'center',
},
dailyReward: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 12,
  color: '#006868',
  textAlign: 'center',
},
dailyFooterButton: {
  alignSelf: 'stretch',
},
dailyFooter: {
  minHeight: 64,
  paddingHorizontal: 16,
  paddingVertical: 12,
  alignItems: 'center',
  justifyContent: 'center',
  gap: 4,
},
dailyFooterTitle: {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 17,
  color: '#FFFFFF',
},
dailyFooterCaption: {
  fontFamily: 'Inter_400Regular',
  fontSize: 11,
  color: '#FFFFFF',
  textAlign: 'center',
},
pagination: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 7,
  paddingVertical: 7,
},
dot: {
  width: 6,
  height: 6,
  borderRadius: 3,
  backgroundColor: '#CFD8D8',
},
activeDot: {
  backgroundColor: '#006868',
},

// Draw a simple lock without adding an icon dependency.
lockCircle: {
  width: 60,
  height: 60,
  borderRadius: 30,
  backgroundColor: '#FFFFFF',
  borderWidth: 1,
  borderColor: '#E8EEEE',
  alignItems: 'center',
  justifyContent: 'center',
},
lockShackle: {
  width: 16,
  height: 15,
  borderWidth: 2,
  borderColor: '#727272',
  borderTopLeftRadius: 8,
  borderTopRightRadius: 8,
},
lockBody: {
  width: 24,
  height: 19,
  marginTop: -3,
  borderWidth: 2,
  borderRadius: 4,
  borderColor: '#727272',
  backgroundColor: '#FFFFFF',
  alignItems: 'center',
  justifyContent: 'center',
},
lockKeyhole: {
  width: 3,
  height: 7,
  borderRadius: 2,
  backgroundColor: '#727272',
},
medalStatus: {
  fontFamily: 'Inter_500Medium',
  fontSize: 10,
  color: '#006868',
},
  error: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#A32929',
  },
});