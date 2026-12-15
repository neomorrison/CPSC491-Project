import { useEffect, useState } from 'react';
import { AccessibilityInfo, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { Action } from './AccountUI';
import ChallengeCover from './ChallengeCover';
import MedalArtwork from './MedalArtwork';
import { levelUpDetails, medalLines, noXpReason, xpLines } from '../lib/workoutResult';
import type { RewardNames, WorkoutReward } from '../lib/workouts';

export type SavedResult = {
  workoutName: string;
  minutes: number;
  reward: WorkoutReward;
  names: RewardNames;
};

type Props = {
  result: SavedResult | null; // null = closed
  onDone: () => void;
};

// Pops up after a new workout is saved: the XP first, then a level up page if there was one.
export default function WorkoutResult({ result, onDone }: Props) {
  const [page, setPage] = useState<'saved' | 'level'>('saved');
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => { if (active) setReduceMotion(enabled); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  if (!result) return null;

  const { reward, names } = result;
  const showLevelUp = page === 'level' && reward.leveledUp;
  const hasNextPage = reward.leveledUp && !showLevelUp;
  const goOn = () => {
    if (hasNextPage) {
      setPage('level');
      return;
    }
    setPage('saved'); // the next workout starts on the first page again
    onDone();
  };

  return (
    // the Android back button does the same as the button on the page
    <Modal transparent visible animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={goOn}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.popup}>
          <ScrollView
            key={page}
            style={styles.scroll}
            contentContainerStyle={styles.content}
          >
            {showLevelUp
              ? <LevelUpPage reward={reward} />
              : <SavedPage result={result} reward={reward} names={names} />}
          </ScrollView>
          <Action title={hasNextPage ? 'Next' : 'Done'} onPress={goOn} />
        </View>
      </View>
    </Modal>
  );
}

function SavedPage({ result, reward, names }: { result: SavedResult; reward: WorkoutReward; names: RewardNames }) {
  const lines = xpLines(reward, names);
  const medals = medalLines(reward.newAchievements, names);
  const reason = noXpReason(reward.earnedXp, result.minutes);

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>Workout saved</Text>
      <Text style={styles.caption}>{result.workoutName}, {result.minutes} min</Text>

      <View style={styles.xpBox}>
        <Text style={styles.xpTotal}>{reward.xpGained > 0 ? '+' : ''}{reward.xpGained} XP</Text>
        {reward.totalXp !== undefined && (
          <Text style={styles.xpCaption}>
            {reward.totalXp.toLocaleString()} XP in total, level {reward.level}
          </Text>
        )}
      </View>

      {lines.map((line, index) => (
        // the same kind of bonus can be there twice, so the label alone isn't a safe key
        <View key={`${line.label}-${index}`} style={styles.row}>
          <Text style={styles.rowLabel}>{line.label}</Text>
          <Text style={styles.rowValue}>{line.amount > 0 ? '+' : ''}{line.amount} XP</Text>
        </View>
      ))}

      {reason && <Text style={styles.reason}>{reason}</Text>}

      <View style={[styles.row, styles.streakRow]}>
        <Text style={styles.rowLabel}>Current streak</Text>
        <Text style={styles.streakValue}>{reward.streak} {reward.streak === 1 ? 'day' : 'days'}</Text>
      </View>

      {medals.length > 0 && (
        <>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {medals.length === 1 ? 'New medal' : 'New medals'}
          </Text>
          <View style={styles.medals}>
            {medals.map(medal => (
              <View key={medal.id} style={styles.medal}>
                {/* the long challenges have a cover picture instead of a round medal */}
                {medal.isChallenge
                  ? <ChallengeCover challengeId={medal.id} width={84} height={84} />
                  : <MedalArtwork medalId={medal.id} width={84} height={84} />}
                <Text style={styles.medalName}>{medal.name}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </>
  );
}

function LevelUpPage({ reward }: { reward: WorkoutReward }) {
  const { level, newRank, unlocked, next } = levelUpDetails(reward.levelBefore, reward.level);

  return (
    <>
      <View style={styles.levelHero}>
        <LinearGradient colors={['#06C38B', '#006868']} style={styles.levelCircle}>
          <Text style={styles.levelNumber}>{level}</Text>
        </LinearGradient>
        <Text style={styles.caption}>You leveled up</Text>
        <Text accessibilityRole="header" style={styles.levelTitle}>Level {level}</Text>
        {newRank && <Text style={styles.rank}>New rank: {newRank}</Text>}
      </View>

      {unlocked.length > 0 && (
        <>
          <Text accessibilityRole="header" style={styles.sectionTitle}>You unlocked</Text>
          {unlocked.map(unlock => (
            <View key={unlock.key} style={styles.unlockRow}>
              <LinearGradient colors={unlock.colors} style={styles.swatch} />
              <Text style={styles.rowLabel}>{unlock.label}</Text>
            </View>
          ))}
          <Text style={styles.caption}>
            Try {unlocked.length === 1 ? 'it' : 'them'} on in Appearance, on your profile.
          </Text>
        </>
      )}
      {next && <Text style={styles.nextUnlock}>{next}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 48, backgroundColor: 'rgba(0,0,0,0.4)' },
  // 358 = the 390 column on web minus the space on both sides
  popup: { width: '100%', maxWidth: 358, maxHeight: '100%', flexShrink: 1, padding: 20, gap: 16, borderRadius: 20, backgroundColor: '#FFFFFF' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: 10 },
  title: { fontFamily: 'Inter_700Bold', fontSize: 24, color: '#203535' },
  caption: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: '#526666' },
  xpBox: { paddingVertical: 18, paddingHorizontal: 16, borderRadius: 16, backgroundColor: '#B7EFDE', alignItems: 'center', gap: 4, marginTop: 4 },
  xpTotal: { fontFamily: 'Inter_700Bold', fontSize: 34, color: '#006868' },
  xpCaption: { fontFamily: 'Inter_500Medium', fontSize: 13, color: '#006868', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 28 },
  rowLabel: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 14, lineHeight: 20, color: '#203535' },
  rowValue: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#006868' },
  reason: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: '#203535', backgroundColor: '#F1F1F1', borderRadius: 12, padding: 12 },
  streakRow: { borderTopWidth: 1, borderTopColor: '#E2EAEA', paddingTop: 12, marginTop: 2 },
  streakValue: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#203535' },
  sectionTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: '#203535', marginTop: 6 },
  medals: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  medal: { width: 96, alignItems: 'center', gap: 6 },
  medalName: { fontFamily: 'Inter_500Medium', fontSize: 12, color: '#203535', textAlign: 'center' },
  levelHero: { alignItems: 'center', gap: 6, paddingTop: 8, paddingBottom: 6 },
  levelCircle: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#B7EFDE', marginBottom: 6 },
  levelNumber: { fontFamily: 'Inter_700Bold', fontSize: 36, color: '#FFFFFF' },
  levelTitle: { fontFamily: 'Inter_700Bold', fontSize: 28, color: '#203535' },
  rank: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#203535', backgroundColor: '#FFADDD', borderRadius: 14, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 6 },
  unlockRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  swatch: { width: 36, height: 36, borderRadius: 18 },
  nextUnlock: { fontFamily: 'Inter_500Medium', fontSize: 14, lineHeight: 20, color: '#203535', backgroundColor: '#F1F1F1', borderRadius: 12, padding: 14, textAlign: 'center' },
});
