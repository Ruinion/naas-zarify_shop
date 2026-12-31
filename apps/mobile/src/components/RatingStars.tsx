import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS } from '@/lib/config';
import { starFill } from '@/lib/rating';

const STARS = [0, 1, 2, 3, 4] as const;

interface RatingStarsProps {
  /** Score 1–5; fractions fill the last star partly (4.8 = four and 80 % of the fifth). */
  value: number;
  size?: number;
}

/**
 * Five read-only stars for a product's score. Each star is a grey glyph with
 * a gold copy clipped to the filled share on top. Decorative: the caller
 * prints the number next to it and carries the accessibility label.
 */
export function RatingStars({ value, size = 16 }: RatingStarsProps) {
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {STARS.map((index) => (
        <View key={index} style={{ width: size, height: size }}>
          <Ionicons name="star" size={size} color={COLORS.borderStrong} style={StyleSheet.absoluteFill} />
          <View style={[styles.clip, { width: size * starFill(value, index), height: size }]}>
            <Ionicons name="star" size={size} color={COLORS.primary} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2 },
  clip: { position: 'absolute', top: 0, start: 0, overflow: 'hidden' },
});
