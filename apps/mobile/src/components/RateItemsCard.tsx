import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { productsApi } from '@/lib/api';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { getUserErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/queryKeys';
import { RATING_MAX, rateableProducts } from '@/lib/rating';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import type { OrderDetail } from '@/types';

const STAR_VALUES = Array.from({ length: RATING_MAX }, (_, i) => i + 1);
// 26 pt glyph inside a 44 pt touch target.
const STAR_SIZE = 26;
const STAR_TARGET = 44;

interface RateItemsCardProps {
  order: OrderDetail;
}

/**
 * "Rate the products" card on a delivered order: one row per product (not per
 * variant line), five tappable stars each. A tap saves at once; tapping
 * another star changes the rating. The stars update before the request ends
 * and roll back with an alert if it fails.
 */
export function RateItemsCard({ order }: RateItemsCardProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const products = useMemo(() => rateableProducts(order.items), [order.items]);
  const [ratings, setRatings] = useState<Record<string, number>>(() =>
    Object.fromEntries(products.flatMap((p) => (p.myRating ? [[p.productId, p.myRating]] : []))),
  );

  const rate = useMutation({
    mutationFn: ({ productId, value }: { productId: string; value: number }) => productsApi.rate(productId, value),
    onMutate: ({ productId, value }) => {
      const previous = ratings[productId];
      setRatings((current) => ({ ...current, [productId]: value }));
      return { productId, previous };
    },
    onError: (error, _vars, context) => {
      if (context) {
        setRatings((current) => {
          const next = { ...current };
          if (context.previous) next[context.productId] = context.previous;
          else delete next[context.productId];
          return next;
        });
      }
      Alert.alert(t('rateOrder.error'), getUserErrorMessage(error, t('common.genericError')));
    },
    onSuccess: () => {
      // Cards and product pages show the new score on their next read.
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.order(order.id) });
    },
  });

  const done = products.filter((p) => ratings[p.productId]).length;

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">{t('rateOrder.title')}</Text>
        <Text style={styles.progress}>{t('rateOrder.progress', { done, total: products.length })}</Text>
      </View>
      <Text style={styles.hint}>{t('rateOrder.hint')}</Text>

      {products.map((product) => {
        const value = ratings[product.productId] ?? 0;
        return (
          <View key={product.productId} style={styles.row}>
            <PlaceholderImage uri={product.thumbnailUrl} style={styles.thumb} />
            <View style={styles.body}>
              <Text style={styles.name} numberOfLines={2}>{product.name}</Text>
              <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={product.name}>
                {STAR_VALUES.map((n) => (
                  <Pressable
                    key={n}
                    style={styles.starButton}
                    onPress={() => {
                      if (n === value) return;
                      Haptics.selectionAsync().catch(() => {});
                      rate.mutate({ productId: product.productId, value: n });
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: n === value }}
                    accessibilityLabel={t('rateOrder.star', { n })}
                    testID={`rate-${product.productId}-${n}`}
                  >
                    <Ionicons
                      name={n <= value ? 'star' : 'star-outline'}
                      size={STAR_SIZE}
                      color={n <= value ? COLORS.primary : COLORS.textMuted}
                    />
                  </Pressable>
                ))}
              </View>
              <Text style={[styles.note, value ? styles.noteDone : null]}>
                {value ? t('rateOrder.yours', { n: value }) : t('rateOrder.tap')}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.primaryTintBorder,
    padding: 14,
    gap: 4,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flexShrink: 1, fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  progress: { flexShrink: 0, fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim },
  hint: { fontSize: 13, lineHeight: 18, fontFamily: FONTS.serif, color: COLORS.creamDim, marginBottom: 6 },
  row: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  thumb: { width: 56, height: 56, borderRadius: RADIUS.input },
  body: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 14, lineHeight: 19, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  // The first target's padding would push the stars off the text edge: pull it back.
  stars: { flexDirection: 'row', marginStart: -(STAR_TARGET - STAR_SIZE) / 2 },
  starButton: { width: STAR_TARGET, height: STAR_TARGET, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim },
  noteDone: { color: COLORS.success },
});
