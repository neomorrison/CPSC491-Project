// Bottom of the homescreen summary 

import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { HOME_CARD_IDS } from '../lib/homeWidgets';
import type { HomeCardId, HomeLayout } from '../lib/homeWidgets';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import XpIcon from '../../assets/XP Icon.svg';
import FlameIcon from '../../assets/Flame Icon.svg';
// Share the unlock levels with Appearance so the caption follows its catalog.
import { AVATARS, AVATAR_LEVELS, FRAMES, FRAME_LEVELS } from '../theme/profileRewards';
import { PROFILE_THEMES } from '../theme/profileThemes';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgGradient,
  Path,
  Stop,
} from 'react-native-svg';

type Props = {
    layout: HomeLayout;
    workout: (compact: boolean) => ReactNode;
    weeklyWorkouts: number; 
    weeklyTarget: number; 
    totalXp: number; 
    level: number; 
    xpIntoLevel: number; 
    xpForNextLevel: number; 
    rank: string; 
    streak: number; 


    // Connect these when the reward/history data is available 
    bestStreak?: number; 
    weeklyRewardXp?: number; 
    frameUnlockXp?: number;
}; 


function MilestoneRing({
    value, 
    total, 
}: {
    value: number;
    total: number; 
}) {

    const gradientId = `milestone${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const gradient = `url(#${gradientId})`;
    const radius = 35;
    const fraction = total > 0 ? Math.min(1, Math.max(0, value / total)) : 0;

    // Keep the original starting angle and locate the moving tip from earned XP.
    const startAngle = (-90 + 8.35) * Math.PI / 180;
    const endAngle = startAngle + fraction * 2 * Math.PI;
    const startX = 40 + radius * Math.cos(startAngle);
    const startY = 40 + radius * Math.sin(startAngle);
    const endX = 40 + radius * Math.cos(endAngle);
    const endY = 40 + radius * Math.sin(endAngle);
    const arc = `M ${startX} ${startY} A ${radius} ${radius} 0 ${fraction > 0.5 ? 1 : 0} 1 ${endX} ${endY}`;

    return (
        <View 
        style={styles.ringContainer}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="XP toward the next level"
        accessibilityValue={{
            min: 0, 
            max: Math.max(1, total), 
            now: Math.max(0, Math.min(value, Math.max(1, total))), 
        }}
    > 
          <Svg width={80} height={80} viewBox="0 0 80 80">
        <Defs>
          <SvgGradient
            id={gradientId}
            gradientUnits="userSpaceOnUse"
            x1={0}
            y1={0}
            x2={0}
            y2={80}
          >
            <Stop offset="0%" stopColor="#B7EFDE" />
            <Stop offset="65%" stopColor="#B7EFDE" />
            <Stop offset="100%" stopColor="#CEFF32" />
          </SvgGradient>
        </Defs>

       {/* Dark teal shows the XP still needed for the next level. */}
        <Circle cx={40} cy={40} r={radius} fill="none" stroke="#028A8A" strokeWidth={10} />

      {/* At full XP, the light green gradient covers the whole ring. */}
        {fraction === 1 && (
          <>
            <Circle cx={40} cy={40} r={radius} fill="none" stroke="#06C38B" strokeWidth={10} />
            <Circle cx={40} cy={40} r={radius} fill="none" stroke={gradient} strokeWidth={8} />
          </>
        )}

        {/* Fill the earned arc with the gradient and round only its moving tip. */}
        {fraction > 0 && fraction < 1 && (
          <>
            <Path d={arc} fill="none" stroke="#06C38B" strokeWidth={10} strokeLinecap="butt" />
            <Circle cx={endX} cy={endY} r={5} fill="#06C38B" />
            <Path d={arc} fill="none" stroke={gradient} strokeWidth={8} strokeLinecap="butt" />
            <Circle cx={endX} cy={endY} r={4} fill={gradient} />
          </>
        )}
      </Svg>

      <View style={styles.ringLabels} pointerEvents="none">
        <Text style={styles.ringValue}>
          {value.toLocaleString()}/
        </Text>
        <Text style={styles.ringTotal}>
          {total.toLocaleString()}
        </Text>
        <Text style={styles.ringTotal}>XP</Text>
      </View>
    </View>
  );
}

function StreakValue({ days }: { days: number }) {
  return (
    <View style={styles.streakValueRow}>
      <FlameIcon width={22} height={26} />
      <Text style={styles.streakCount}>
        {days}
        <Text style={styles.streakUnit}> {days === 1 ? 'day' : 'days'}</Text>
      </Text>
    </View>
  );
}

// Read the same reward tables that Appearance uses.
const appearanceRewards = [
  ...PROFILE_THEMES.map(theme => ({
    level: theme.minimumLevel,
    label: `${theme.name} theme`,
  })),
  ...AVATARS.map(avatar => ({
    level: AVATAR_LEVELS[avatar.id] ?? 1,
    label: `${avatar.name} avatar`,
  })),
  ...FRAMES.map(frame => ({
    level: FRAME_LEVELS[frame.id] ?? 1,
    label: `${frame.name} frame`,
  })),
].sort((a, b) => a.level - b.level);



export default function HomeSummary({
  layout, 
  workout,
  weeklyWorkouts,
  weeklyTarget,
  totalXp,
  level,
  xpIntoLevel,
  xpForNextLevel,
  rank,
  streak,
  bestStreak,
  weeklyRewardXp,
}: Props) {
  const target = Math.max(0, weeklyTarget);
  const remaining = Math.max(0, target - weeklyWorkouts);
  const progress =
    target > 0
      ? Math.min(1, Math.max(0, weeklyWorkouts / target))
      : 0;

  const goalCaption =
    target === 0
      ? 'Set a weekly target in your profile'
      : remaining === 0
        ? 'Weekly goal completed!'
        : `${remaining} more ${
            remaining === 1 ? 'workout' : 'workouts'
          } to complete`;

    // Use the Appearance unlock levels and the same cumulative XP curve as leveling.
  const nextReward = appearanceRewards.find(reward => reward.level > level);
  const rewardCaption = nextReward
    ? `${Math.max(0, 50 * nextReward.level * (nextReward.level - 1) - totalXp).toLocaleString()} XP to unlock the ${nextReward.label}`
    : 'All appearance rewards unlocked';
    // Measure the Home content area so the compact card only appears in a real pair.
    const [layoutWidth, setLayoutWidth] = useState(0);
    const classic =
    layout.workoutSize === 'original' &&
    layout.goalStyle === 'bar' &&
    layout.cards.length === HOME_CARD_IDS.length &&
    HOME_CARD_IDS.every((id, index) => layout.cards[index] === id);

  const weeklyGradientId = `weeklyGoal${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const circumference = 2 * Math.PI * 40;

  const weeklyRing = (
    <View style={{ alignItems: 'center', gap: 7 }}>
      <Text style={styles.weeklyTitle}>Weekly Goal</Text>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Weekly workout goal"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
        style={{ width: 116, height: 116 }}
      >
        <Svg width={116} height={116} viewBox="0 0 100 100">
          <Defs>
            <SvgGradient id={weeklyGradientId} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#FF72BE" />
              <Stop offset="100%" stopColor="#EF6006" />
            </SvgGradient>
          </Defs>
          <Circle cx={50} cy={50} r={40} stroke="#FFE5D4" strokeWidth={16} fill="none" />
          {progress > 0 && (
            <Circle
              cx={50} cy={50} r={40} fill="none"
              stroke={`url(#${weeklyGradientId})`}
              strokeWidth={16}
              strokeDasharray={[circumference, circumference]}
              strokeDashoffset={circumference * (1 - progress)}
              transform="rotate(-90 50 50)"
            />
          )}
        </Svg>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={[styles.smallText, { fontSize: 10, textAlign: 'center' }]}>
            {target > 0 ? `${weeklyWorkouts} of ${target}\nworkouts` : 'Set a goal'}
          </Text>
        </View>
      </View>
      {weeklyRewardXp !== undefined && <Text style={styles.smallText}>+{weeklyRewardXp} XP</Text>}
      <Text style={[styles.smallText, { textAlign: 'center' }]}>{goalCaption}</Text>
    </View>
  );

  const weeklyGoal = (
        <View style={styles.weeklySection}>
          <Text style={styles.weeklyTitle}>Weekly Goal</Text>

          <Text style={styles.weeklyAmount}>
            {target > 0
              ? `${weeklyWorkouts} of ${target} workouts`
              : 'Set your weekly goal'}
          </Text>

          <View style={styles.progressRow}>
            <View
              style={styles.track}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel="Weekly workout goal"
              accessibilityValue={{
                min: 0,
                max: 100,
                now: Math.round(progress * 100),
              }}
            >
              {progress > 0 && (
                <LinearGradient
                  colors={['#FF72BE', '#E8742B']}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={[
                    styles.goalFill,
                    { width: `${progress * 100}%` },
                  ]}
                />
              )}
            </View>

            {weeklyRewardXp !== undefined && (
              <Text style={styles.smallText}>
                +{weeklyRewardXp} XP
              </Text>
            )}
          </View>

          <Text style={styles.smallText}>{goalCaption}</Text>
        </View>
        );

  // Build each card once so both the original and custom layouts can use it.
  const milestone = (
    <View style={[styles.milestoneCard, !classic && { flex: 0 }]}>
      <Text style={styles.milestoneTitle}>Next Milestone</Text>
      <Text style={styles.levelTitle}>Level {level + 1}</Text>

      <View style={styles.centered}>
        <MilestoneRing value={xpIntoLevel} total={xpForNextLevel} />
        <Text style={styles.rankText}>
          Current Rank:{'\n'}{rank}
        </Text>
      </View>

      <Text style={styles.unlockText}>{rewardCaption}</Text>
    </View>
  );

  const streakCard = (
    <LinearGradient
      colors={['#06C38B', '#A3FBA4']}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={styles.streakCard}
    >
      <Text style={styles.streakTitle}>Current Streak</Text>
      <StreakValue days={streak} />
      {/* Give the wide streak card a little encouragement. */}
      {!classic && (
        <Text style={[styles.smallText, { fontSize: 10, color: '#223423', marginTop: 4 }]}>
          {streak > 0 ? 'You’re building momentum. Keep it going!' : 'Your next workout starts a new streak.'}
        </Text>
      )}
      <View style={styles.bestPill}>
        <Text style={styles.bestText}>Best {bestStreak ?? '—'}</Text>
      </View>
    </LinearGradient>
  );

  const xpCard = (
    <LinearGradient
      colors={['#EF6006', '#EF6006', '#F3A7EF']}
      locations={[0, 0.28, 1]}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={[styles.totalCard, !classic && { paddingHorizontal: 24, paddingVertical: 16 }]}
    >
      <View style={styles.xpIconPlaceholder}>
        <Svg width={20} height={24} viewBox="0 0 20 24">
          <Path d="M12 1 4 14h6l-2 9 8-13h-6l2-9Z" fill="#006868" />
        </Svg>
      </View>
      <Text style={styles.totalAmount}>{totalXp.toLocaleString()}</Text>
            <Text style={styles.totalLabel}>Total XP</Text>
    {/* Show next-level progress only on the wide XP card. */}
      {!classic && (
        <Text style={[styles.totalLabel, { marginTop: 8, color: '#422734' }]}>
          {Math.max(0, xpForNextLevel - xpIntoLevel).toLocaleString()} XP to level {level + 1}
        </Text>
      )}
    </LinearGradient>
  );

  // Keep the current composition for the default order and display settings.
  if (classic) {
    return (
      <>
        {workout(false)}
        <View style={styles.container}>
          {weeklyGoal}
          <View style={styles.cards}>
            {milestone}
            <View style={styles.rightColumn}>{streakCard}{xpCard}</View>
          </View>
        </View>
      </>
    );
  }

    // Two 145-point cards plus the 12-point gap need 302 points of space.
  const pairIndex =
    layoutWidth >= 302 && layout.workoutSize === 'compact' && layout.goalStyle === 'ring'
      ? layout.cards.findIndex((id, index) => {
          const next = layout.cards[index + 1];
          return (id === 'workout' && next === 'weekly_goal') ||
            (id === 'weekly_goal' && next === 'workout');
        })
      : -1;

  const cards: Record<HomeCardId, ReactNode> = {
    workout: workout(pairIndex !== -1),
    weekly_goal: layout.goalStyle === 'ring' ? weeklyRing : weeklyGoal,
    level: milestone,
    streak: streakCard,
    xp: xpCard,
  };

  if (layout.cards.length === 0) return null;

  return (
        <View
      style={{ gap: 18 }}
      onLayout={event => setLayoutWidth(event.nativeEvent.layout.width)}
    >
      {layout.cards.map((id, index) => {
        if (pairIndex !== -1 && index === pairIndex + 1) return null;
        if (index === pairIndex) {
          const next = layout.cards[index + 1];
          return (
            <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {/* Center the goal ring vertically beside the workout card. */}
              {[id, next].map(cardId => (
                <View key={cardId} style={{ flexGrow: 1, flexBasis: 145, minWidth: 0 }}>
                  {cards[cardId]}
                </View>
              ))}
            </View>
          );
        }
        return (
          <View key={id} style={id === 'level' ? { width: '100%', maxWidth: 280, alignSelf: 'center' } : undefined}>
            {cards[id]}
          </View>
        );
      })}
    </View>
  )
};

const styles = StyleSheet.create({
  container: {
    marginTop: 26,
    gap: 30,
  },

  weeklySection: {
    paddingHorizontal: 14,
    gap: 7,
  },

  weeklyTitle: {
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
    color: '#494949',
    letterSpacing: 1,
  },

  weeklyAmount: {
    fontFamily: 'Inter_500Medium',
    fontSize: 20,
    color: '#494949',
  },

  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },

  track: {
    flex: 1,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#D9D9D9',
    overflow: 'hidden',
  },

  goalFill: {
    height: '100%',
    borderRadius: 5,
  },

  smallText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 8,
    color: '#000000',
  },

  cards: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 18,
  },

  milestoneCard: {
    flex: 1.35,
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    minHeight: 230,
  },

  milestoneTitle: {
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
    color: '#727272',
    letterSpacing: 1,
  },

  levelTitle: {
    fontFamily: 'Inter_500Medium',
    fontSize: 20,
    color: '#494949',
    marginTop: 10,
  },

  centered: {
    alignItems: 'center',
    marginTop: 8,
  },

  ringContainer: {
    width: 80,
    height: 80,
    position: 'relative',
  },

  ringLabels: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },

  ringValue: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 8,
    color: '#000000',
  },

  ringTotal: {
    fontFamily: 'Inter_500Medium',
    fontSize: 8,
    color: '#000000',
  },

  rankText: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 8,
    color: '#000000',
    textAlign: 'center',
    marginTop: 12,
  },

  unlockText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 8,
    color: '#727272',
    textAlign: 'center',
    marginTop: 'auto',
    paddingTop: 16,
  },

  rightColumn: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'space-between',
    gap: 18,
  },

    streakCard: {
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 7,
    minHeight: 92,
  },

  streakTitle: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: '#223423',
  },

  // Tighten the gap between the streak count and the Best pill.
  streakValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
    marginBottom: 3,
  },

  streakCount: {
    flexShrink: 1, 
    fontFamily: 'Inter_700Bold', 
    fontSize: 30, 
    color: '#223423', 
  }, 

  streakUnit: {
    fontSize: 12,
  }, 

    // Let the pill sit at the bottom right if the card has extra height.
  bestPill: {
    alignSelf: 'flex-end',
    marginTop: 'auto',
    backgroundColor: '#CBF7EA',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },

  bestText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
    color: '#005151',
  },

  totalCard: {
    borderRadius: 18,
    padding: 12,
    minHeight: 106,
  },

  xpIconPlaceholder: {
    width: 31,
    height: 31,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  totalAmount: {
    fontFamily: 'Inter_500Medium',
    fontSize: 20,
    color: '#FFFFFF',
  },

  totalLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
    color: '#FFFFFF',
    marginTop: 3,
  },
});



