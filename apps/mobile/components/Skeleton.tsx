import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS } from '@/lib/config';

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

export function ProductCardSkeleton() {
  return (
    <View style={styles.card}>
      <Skeleton height={140} borderRadius={0} />
      <View style={styles.cardBody}>
        <Skeleton height={14} width="80%" />
        <Skeleton height={18} width="50%" style={styles.mt8} />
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
  base: { backgroundColor: COLORS.gray200 },
  card: { flex: 1, margin: 4, backgroundColor: COLORS.white, borderRadius: 12, overflow: 'hidden' },
  cardBody: { padding: 10, gap: 6 },
  detailBody: { padding: 16, gap: 6 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
});
