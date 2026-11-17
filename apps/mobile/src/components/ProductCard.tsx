import { memo } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { contentFontFamily, isolateContent } from '@/lib/contentLang';
import { resolveAppLanguage } from '@/lib/language';
import { minUnitPrice } from '@/lib/pricing';
import { formatRating } from '@/lib/rating';
import { leading } from '@/lib/rtl';
import { useCatalogPrice } from '@/lib/usePrice';
import { useFavoritesStore } from '@/store/favorites';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import type { Product } from '@/types';

interface ProductCardProps {
  product: Product;
  onPress: () => void;
  onQuickAdd: () => void;
  /** 'home' shows the category line under the name; 'compact' hides it. */
  variant?: 'home' | 'compact';
}

/**
 * Row height of every line in the card's text block. The numbers are the
 * LTR (Inter) values; leading() grows them in Persian sessions, where
 * Vazirmatn needs ~1.6× the font size (price 26, min-qty 18, name 22,
 * category 18). Exported so ProductCardSkeleton reserves exactly these rows
 * and the two can never drift apart.
 */
export const CARD_LINE = {
  price: leading(16, 20),
  minQty: leading(11, 14),
  name: leading(14, 19),
  meta: leading(11, 14),
} as const;

/**
 * Catalog card, mirroring the prototype: portrait image (aspect 0.86) with a
 * round gold quick-add button and a heart in the corners; under it
 * "from {best tier price}", then "from {minQty} pcs", the name, and a muted
 * category line.
 *
 * The text block is fixed-height so 2-column grid rows never jump — every
 * line owns an explicit height and `numberOfLines`, all taken from
 * CARD_LINE. In LTR sessions that is price 20, min-qty 14, name 38 (2 × 19),
 * category 14, with a 6pt top pad and 2pt gaps = 98pt for 'home' and 82pt
 * for 'compact'; Persian sessions grow each row via leading(). FONTS.price
 * and the serif scale already swap to Vazirmatn there, so only the geometry
 * changes. ProductCardSkeleton imports CARD_LINE for the same rows.
 */
export const ProductCard = memo(function ProductCard({
  product,
  onPress,
  onQuickAdd,
  variant = 'home',
}: ProductCardProps) {
  const { t, i18n } = useTranslation();
  // A catalog price: yuan.
  const price = useCatalogPrice();
  const isFavorite = useFavoritesStore((s) => s.items.some((p) => p.id === product.id));
  const toggleFavorite = useFavoritesStore((s) => s.toggle);
  const hasTiers = (product.priceTiers?.length ?? 0) > 0;
  // The name can come back in a language the session neither reads in nor has
  // glyphs for — an untranslated Russian row in a Persian session, or a
  // Persian row served to an English one.
  const nameFont = contentFontFamily(product.nameLang);
  // Products cached before ratings existed (favorites, cart) carry none: no chip.
  const rating =
    typeof product.rating === 'number' ? formatRating(product.rating, resolveAppLanguage(i18n.language)) : null;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      accessibilityRole="button"
      accessibilityLabel={rating ? `${product.name}, ${t('rating.a11y', { value: rating })}` : product.name}
    >
      <View style={styles.imageWrap}>
        <PlaceholderImage uri={product.images?.[0]} style={styles.image} />
        <TouchableOpacity
          style={styles.heart}
          onPress={() => toggleFavorite(product)}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel={t(isFavorite ? 'favorites.removeLabel' : 'favorites.addLabel')}
          accessibilityState={{ selected: isFavorite }}
        >
          <Ionicons
            name={isFavorite ? 'heart' : 'heart-outline'}
            size={20}
            color={isFavorite ? COLORS.primary : COLORS.cream}
          />
        </TouchableOpacity>
        {rating ? (
          // Bottom start corner: the heart and the cart button own the other two.
          <View style={styles.ratingChip} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Ionicons name="star" size={12} color={COLORS.primaryLight} />
            <Text style={styles.ratingChipText}>{rating}</Text>
          </View>
        ) : null}
        <Pressable
          style={({ pressed }) => [
            styles.quickAdd,
            !product.inStock && styles.quickAddDisabled,
            pressed && product.inStock && styles.quickAddPressed,
          ]}
          onPress={onQuickAdd}
          disabled={!product.inStock}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          accessibilityRole="button"
          accessibilityLabel={t('product.addToCart')}
        >
          <Ionicons name="cart-outline" size={20} color={product.inStock ? COLORS.ink : COLORS.textMuted} />
        </Pressable>
      </View>

      <View style={styles.body}>
        <Text style={styles.priceText} numberOfLines={1}>
          {hasTiers ? <Text style={styles.from}>{t('b2b.from')} </Text> : null}
          {price(minUnitPrice(product))}
        </Text>
        <Text style={styles.minQty} numberOfLines={1}>
          {t('b2b.fromUnits', { units: t('b2b.units', { count: product.minOrderQty }) })}
        </Text>
        <Text style={[styles.name, nameFont ? { fontFamily: nameFont } : null]} numberOfLines={2}>
          {isolateContent(product.name, product.nameLang)}
        </Text>
        {variant === 'home' ? (
          <Text style={styles.meta} numberOfLines={1}>
            {product.category || ' '}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { flexDirection: 'column' },
  cardPressed: { opacity: 0.92, transform: [{ scale: 0.985 }] },
  imageWrap: {
    width: '100%',
    aspectRatio: 0.86,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  image: { width: '100%', height: '100%' },
  heart: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.overlay,
  },
  quickAdd: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 42,
    height: 42,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  quickAddDisabled: { backgroundColor: COLORS.surfaceElevated, shadowOpacity: 0, elevation: 0 },
  quickAddPressed: { transform: [{ scale: 0.9 }], opacity: 0.9 },
  ratingChip: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    height: 24,
    paddingStart: 6,
    paddingEnd: 8,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.overlay,
  },
  ratingChipText: {
    fontSize: 12,
    fontFamily: FONTS.serifSemiBold,
    fontVariant: ['tabular-nums'],
    color: COLORS.cream,
  },
  body: { paddingTop: 6, gap: 2 },
  from: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim },
  // Price and min-qty are two stacked single lines with fixed heights: a
  // long price never has to share its row, so it cannot clip. Line height and
  // row height are the same CARD_LINE value, so they grow together in Persian.
  priceText: {
    fontSize: 16,
    lineHeight: CARD_LINE.price,
    height: CARD_LINE.price,
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    color: COLORS.primaryLight,
  },
  minQty: {
    fontSize: 11,
    lineHeight: CARD_LINE.minQty,
    height: CARD_LINE.minQty,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
  },
  name: {
    fontSize: 14,
    lineHeight: CARD_LINE.name,
    height: CARD_LINE.name * 2,
    fontFamily: FONTS.serifMedium,
    color: COLORS.cream,
  },
  meta: {
    fontSize: 11,
    lineHeight: CARD_LINE.meta,
    height: CARD_LINE.meta,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
  },
});
