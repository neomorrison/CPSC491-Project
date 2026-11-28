import { Image, StyleSheet, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';

type Props = {
  challengeId: string;
  width?: number;
  height?: number;
};

// These illustrations identify challenges.
// They are always visible, regardless of completion or unlock status.
const CHALLENGE_COVERS: Record<string, ImageSourcePropType> = {
  firestarter: require('../../assets/Firestarter artwork.png'),
  expeditionist: require('../../assets/Expeditionist artwork.png'),
  harmonious: require('../../assets/Harmonious artwork.png'),
  breezy: require('../../assets/Breezy artwork.png'),
  go_getter: require('../../assets/Go-Getter artwork.png'),
};

export default function ChallengeCover({
  challengeId,
  width = 110,
  height = 180,
}: Props) {
  const source = CHALLENGE_COVERS[challengeId];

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
      // Preserve the full cover and its border without cropping.
      resizeMode="contain"
      // The adjacent challenge title already identifies the cover.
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