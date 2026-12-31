import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, ViewStyle, useWindowDimensions } from 'react-native';
import { COLORS } from '@/lib/config';
import { GALLERY_ASPECT } from '@/components/ImageGallery';
import { CARD_LINE } from '@/components/ProductCard';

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

// ProductCard text-block geometry (see the ProductCard doc comment): each
// text line owns a fixed height, so the skeleton reserves the same rows and
// nothing shifts when real cards replace it. CARD_LINE is imported from the
// card itself — LTR numbers that grow via leading() in Persian sessions — so
// the two cannot drift apart.

interface SkeletonLineProps {
  /** Height the real text line occupies in the card. */
  rowHeight: number;
  /** Height of the shimmering bar, centred inside the row. */
  barHeight: number;
  width: number | string;
}

function SkeletonLine({ rowHeight, barHeight, width }: SkeletonLineProps) {
  return (
    <View style={[styles.line, { height: rowHeight }]}>
      <Skeleton height={barHeight} width={width} />
    </View>
  );
}

interface ProductCardSkeletonProps {
  /** Mirrors ProductCard's variant: 'compact' has no category line. */
  variant?: 'home' | 'compact';
}

// Mirrors ProductCard geometry — portrait image (aspect 0.86, 14pt radius,
// 1pt border) and the fixed text block under it (CARD_LINE rows: price 20,
// min-qty 14, name 2 × 19, category 14 in LTR, taller via leading() in
// Persian sessions; 6pt top pad, 2pt gaps) — so the grid does not shift when
// real cards replace skeletons.
export function ProductCardSkeleton({ variant = 'home' }: ProductCardSkeletonProps) {
  return (
    <View style={styles.card}>
      <View style={styles.cardImage}>
        <Skeleton height={0} borderRadius={0} style={styles.fill} />
      </View>
      <View style={styles.cardBody}>
        <SkeletonLine rowHeight={CARD_LINE.price} barHeight={14} width="60%" />
        <SkeletonLine rowHeight={CARD_LINE.minQty} barHeight={10} width="40%" />
        {/* The card's name is one 2-line Text (2 × CARD_LINE.name), so its
            two rows share a block without the body gap between them. */}
        <View style={styles.nameBlock}>
          <SkeletonLine rowHeight={CARD_LINE.name} barHeight={12} width="90%" />
          <SkeletonLine rowHeight={CARD_LINE.name} barHeight={12} width="70%" />
        </View>
        {variant === 'home' ? (
          <SkeletonLine rowHeight={CARD_LINE.meta} barHeight={10} width="50%" />
        ) : null}
      </View>
    </View>
  );
}

export function ProductDetailSkeleton() {
  // Hero reserves the gallery's portrait height so the page does not jump
  // when the real images land.
  const { width } = useWindowDimensions();
  const heroHeight = Math.round(width / GALLERY_ASPECT);

  return (
    <View>
      <Skeleton height={heroHeight} borderRadius={0} />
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
  // Same wrapper as ProductCard: no background or radius of its own.
  card: { flexDirection: 'column' },
  cardImage: {
    width: '100%',
    aspectRatio: 0.86,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, height: 'auto' },
  cardBody: { paddingTop: 6, gap: 2 },
  line: { justifyContent: 'center' },
  nameBlock: { flexDirection: 'column' },
  detailBody: { padding: 16, gap: 6 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
});
