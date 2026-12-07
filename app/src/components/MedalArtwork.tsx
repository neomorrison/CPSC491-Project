import { Image, StyleSheet, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';

type Props = {
  medalId: string;
  width?: number;
  height?: number;
};

// Only actual circular medal illustrations belong in this mapping.
// Backend IDs stay stable even if display names change.
const MEDAL_IMAGES: Record<string, ImageSourcePropType> = {
  first_workout: require('../../assets/First Step Medal.png'),
  workouts_10: require('../../assets/First 10 Medal.png'),
  workouts_100: require('../../assets/Century Club Medal.png'),
  streak_12: require('../../assets/On Fire Medal.png'),
  early_bird: require('../../assets/Early Bird Medal.png'),
  fresh_air: require('../../assets/Fresh Air Medal.png'),
  finding_balance: require('../../assets/Finding Balance Medal.png'),
  good_form: require('../../assets/Good Form Medal.png'),
};

export default function MedalArtwork({
  medalId,
  width = 64,
  height = 64,
}: Props) {
  const source = MEDAL_IMAGES[medalId];

  // Some backend achievements have no medal illustration yet.
  // Preserve their space without substituting a challenge cover.
  if (!source) {
    return (
      <View
        accessible={false}
        style={[styles.placeholder, { width, height }]}
      />
    );
  }

  return (
    <Image
      source={source}
      resizeMode="contain"
      accessible={false}
      style={{ width, height }}
    />
  );
}

const styles = StyleSheet.create({
  placeholder: {
    borderRadius: 12,
    backgroundColor: '#E8EEEE',
  },
});