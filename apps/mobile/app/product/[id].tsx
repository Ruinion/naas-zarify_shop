import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  type LayoutChangeEvent,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { productsApi } from '@/lib/api';
import { useCartStore } from '@/store/cart';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import { activeTierIndex, isDiscounted, lineTotal, resolveUnitPrice } from '@/lib/pricing';
import { ImageGallery } from '@/components/ImageGallery';
import { QuantitySelector } from '@/components/QuantitySelector';
import { ProductDetailSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

// Stack header height below the status bar; KeyboardAvoidingView needs it so
// the padding it adds matches the real distance to the screen bottom.
const HEADER_HEIGHT = 44;
// Breathing room between the measured sticky footer and the toast pill.
const TOAST_FOOTER_GAP = 8;
// Tier table rows: header and body share one row height so the header never
// reads shorter than the data below it.
const TIER_ROW_MIN_HEIGHT = 36;

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const addItem = useCartStore((s) => s.addItem);
  // The sticky footer is measured on layout (qty row + CTA + safe area) so
  // the toast always clears it — whether the CTA label wraps, the min-qty
  // hint shows, or the user runs a larger accessibility font.
  const [footerHeight, setFooterHeight] = useState(0);
  const { toast, showToast } = useToast(footerHeight + TOAST_FOOTER_GAP);

  const { data: product, isLoading, isError, refetch } = useQuery({
    queryKey: ['product', id],
    queryFn: () => productsApi.get(id),
    enabled: !!id,
  });

  const [quantity, setQuantity] = useState(1);
  const quantityInitializedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!product) return;
    navigation.setOptions({ title: product.name });
    // Initialize quantity once per product id — refetches must not reset it.
    if (quantityInitializedFor.current !== product.id) {
      quantityInitializedFor.current = product.id;
      setQuantity(product.minOrderQty);
    }
  }, [product, navigation]);

  if (isLoading) return <ProductDetailSkeleton />;

  if (isError || !product) {
    return (
      <View style={styles.centered}>
        <Ionicons name="alert-circle-outline" size={44} color={COLORS.textMuted} />
        <Text style={styles.errorText}>{t('common.error')}</Text>
        <Text style={styles.errorHint}>{t('common.genericError')}</Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={() => refetch()}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={t('common.retry')}
        >
          <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const inStock = product.inStock;
  // Volume discount: the unit price follows the selected quantity through
  // the tier table (same rule as the API's cart pricing), so the big price,
  // the highlighted tier row and the CTA total always agree.
  const unitPrice = resolveUnitPrice(product, quantity);
  const discounted = isDiscounted(product, quantity);
  const activeTier = activeTierIndex(product, quantity);
  const sortedTiers = [...(product.priceTiers ?? [])].sort((a, b) => a.minQty - b.minQty);
  const total = lineTotal(product, quantity);

  const handleAddToCart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addItem(product, quantity);
    showToast(t('product.addedToCart'));
  };

  const handleFooterLayout = (event: LayoutChangeEvent) => {
    setFooterHeight(event.nativeEvent.layout.height);
  };

  return (
    // The quantity input sits in the sticky footer; on iOS the number pad
    // would cover it (and the CTA) without this, and the padding behaviour
    // lifts the whole footer instead of scrolling the gallery away.
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + HEADER_HEIGHT}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <ImageGallery images={product.images} />

        <View style={styles.body}>
          <Text style={styles.name}>{product.name}</Text>

          {/* Baseline-aligned so the 13pt stock label sits on the price's
              baseline instead of floating mid-x-height of the 28pt digits. */}
          <View style={styles.priceRow}>
            <Text style={styles.price} numberOfLines={1}>
              {formatPrice(unitPrice)}
            </Text>
            {discounted && (
              <Text style={styles.priceOld} numberOfLines={1}>
                {formatPrice(product.price)}
              </Text>
            )}
            <Text style={[styles.stockLabel, !inStock && styles.outOfStock]}>
              {inStock ? t('product.inStock') : t('product.outOfStock')}
            </Text>
          </View>
          {discounted && (
            <Text style={styles.priceCaption}>
              {t('product.yourPrice')} · {t('product.tierFrom', { count: sortedTiers[activeTier].minQty })}
            </Text>
          )}

          {product.priceTiers && product.priceTiers.length > 0 && (
            <View style={styles.tiersBox}>
              <Text style={styles.sectionTitle}>{t('product.priceTiers')}</Text>
              <View style={styles.tiersTable}>
                <View style={styles.tierHeader}>
                  <Text
                    style={styles.tierHeaderCell}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                  >
                    {t('product.minQty')}
                  </Text>
                  <Text
                    style={styles.tierHeaderCell}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                  >
                    {t('product.unitPrice')}
                  </Text>
                </View>
                {sortedTiers.map((tier, i) => {
                  const active = i === activeTier;
                  return (
                    <View
                      key={tier.minQty}
                      style={[
                        styles.tierRow,
                        i % 2 === 1 && styles.tierRowAlt,
                        active && styles.tierRowActive,
                      ]}
                      accessibilityState={{ selected: active }}
                    >
                      <View style={styles.tierQtyCell}>
                        {active && (
                          <Ionicons name="checkmark-circle" size={16} color={COLORS.primary} />
                        )}
                        <Text style={[styles.tierCell, active && styles.tierCellActive]}>
                          {t('product.tierFrom', { count: tier.minQty })}
                        </Text>
                      </View>
                      <Text style={[styles.tierCell, styles.tierPrice, active && styles.tierCellActive]}>
                        {formatPrice(tier.price)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          <Text style={styles.sectionTitle}>{t('product.description')}</Text>
          <Text style={styles.description}>{product.description}</Text>
        </View>
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}
        onLayout={handleFooterLayout}
      >
        <View style={styles.footerTop}>
          <Text style={styles.qtyLabel}>{t('product.quantity')}</Text>
          <QuantitySelector
            value={quantity}
            onChange={setQuantity}
            min={product.minOrderQty}
          />
        </View>
        {/* Label and price are separate Texts: the label may shrink and
            ellipsize (RU/TR copy is long), the price never does, so the CTA
            stays one line and the footer height stays predictable. */}
        <TouchableOpacity
          style={[
            styles.addBtn,
            !inStock && styles.addBtnDisabled,
            !inStock && styles.addBtnCentered,
          ]}
          onPress={handleAddToCart}
          disabled={!inStock}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={
            inStock
              ? `${t('product.addToCart')}, ${formatPrice(total)}`
              : t('product.outOfStock')
          }
        >
          {inStock ? (
            <>
              <Text style={styles.addBtnText} numberOfLines={1}>
                {t('product.addToCart')}
              </Text>
              <Text style={styles.addBtnPrice} numberOfLines={1}>
                {formatPrice(total)}
              </Text>
            </>
          ) : (
            <Text style={[styles.addBtnText, styles.addBtnTextDisabled]} numberOfLines={1}>
              {t('product.outOfStock')}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {toast}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  scrollContent: { paddingBottom: 24 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 24,
    backgroundColor: COLORS.surfaceDeep,
  },
  body: { padding: 16, gap: 12 },

  // Product info
  name: { fontSize: 20, fontFamily: FONTS.serifBold, color: COLORS.cream },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  price: {
    fontSize: 28,
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    color: COLORS.primaryLight,
    flexShrink: 1,
  },
  stockLabel: {
    fontSize: 13,
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.success,
    flexShrink: 0,
    marginLeft: 12,
  },
  outOfStock: { color: COLORS.error },
  sectionTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream, marginTop: 4 },
  description: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim, lineHeight: 22 },

  // Price tiers
  tiersBox: { gap: 8 },
  tiersTable: {
    borderRadius: RADIUS.input,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tierHeader: { flexDirection: 'row', backgroundColor: COLORS.primary },
  tierHeaderCell: {
    flex: 1,
    minHeight: TIER_ROW_MIN_HEIGHT,
    paddingVertical: 8,
    paddingHorizontal: 8,
    lineHeight: 20,
    color: COLORS.ink,
    fontFamily: FONTS.serifBold,
    fontSize: 13,
    textAlign: 'center',
  },
  tierRow: { flexDirection: 'row', backgroundColor: COLORS.surface },
  tierRowAlt: { backgroundColor: COLORS.surfaceElevated },
  tierCell: {
    flex: 1,
    minHeight: TIER_ROW_MIN_HEIGHT,
    paddingVertical: 8,
    paddingHorizontal: 8,
    lineHeight: 20,
    fontSize: 14,
    fontFamily: FONTS.serif,
    color: COLORS.cream,
    textAlign: 'center',
  },
  tierPrice: { fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.primaryLight },
  // The tier the selected quantity falls into: gold rail + check mark.
  tierRowActive: {
    backgroundColor: COLORS.surfaceElevated,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
  },
  tierQtyCell: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tierCellActive: { color: COLORS.primaryLight, fontFamily: FONTS.serifSemiBold },
  priceOld: {
    fontSize: 16,
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
    marginLeft: 10,
  },
  priceCaption: { fontSize: 12, fontFamily: FONTS.serifMedium, color: COLORS.primaryLight, marginTop: -4 },

  // Footer
  footer: {
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  footerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qtyLabel: { fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.cream, flexShrink: 1 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 52,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  addBtnCentered: { justifyContent: 'center' },
  addBtnDisabled: { backgroundColor: COLORS.surfaceElevated },
  addBtnText: {
    color: COLORS.ink,
    fontSize: 16,
    fontFamily: FONTS.serifBold,
    flexShrink: 1,
  },
  addBtnPrice: {
    color: COLORS.ink,
    fontSize: 16,
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  addBtnTextDisabled: { color: COLORS.textMuted },

  // Error state — mirrors the Home empty state (icon + title + hint).
  errorText: {
    fontSize: 16,
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.creamDim,
    marginTop: 6,
    textAlign: 'center',
  },
  errorHint: {
    fontSize: 13,
    fontFamily: FONTS.serif,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 12,
    minHeight: 44,
    paddingHorizontal: 24,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
});
