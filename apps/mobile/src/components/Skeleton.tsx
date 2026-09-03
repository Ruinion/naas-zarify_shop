import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, RADIUS } from '@/lib/config';

interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function Skeleton({ width = '100%', height = 16, borderRadius = 8, style }: SkeletonProps) {
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[styles.base, { width: width as number, height, borderRadius, opacity }, style]}
    />
  );
}

// Mirrors ProductCard geometry (square image, 36px title block, price line,
// 36px button) so the grid does not shift when real cards replace skeletons.
export function ProductCardSkeleton() {
  return (
    <View style={styles.card}>
      <View style={styles.cardImage}>
        <Skeleton height={0} borderRadius={0} style={styles.fill} />
      </View>
      <View style={styles.cardBody}>
        <Skeleton height={14} width="90%" />
        <Skeleton height={14} width="60%" />
        <Skeleton height={18} width="50%" style={styles.mt8} />
        <Skeleton height={40} borderRadius={RADIUS.input} style={styles.mt8} />
      </View>
    </View>
  );
}

export function ProductDetailSkeleton() {
  return (
    <View>
      <Skeleton height={300} borderRadius={0} />
      <View style={styles.detailBody}>
        <Skeleton height={24} width="70%" />
        <Skeleton height={20} width="40%" style={styles.mt8} />
        <Skeleton height={16} width="30%" style={styles.mt8} />
        <Skeleton height={14} style={styles.mt16} />
        <Skeleton height={14} width="90%" style={styles.mt8} />
        <Skeleton height={14} width="75%" style={styles.mt8} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: COLORS.surfaceElevated },
  card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.card, overflow: 'hidden' },
  cardImage: { width: '100%', aspectRatio: 1 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, height: 'auto' },
  cardBody: { padding: 10, gap: 4 },
  detailBody: { padding: 16, gap: 6 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
});
