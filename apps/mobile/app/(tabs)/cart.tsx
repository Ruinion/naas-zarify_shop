import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useCartStore } from '@/store/cart';
import { useFavoritesStore } from '@/store/favorites';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { contentFontFamily, isolateContent } from '@/lib/contentLang';
import { isRTL, isolateLTR, leading, tracking } from '@/lib/rtl';
import { maxLotQuantity, stepLot } from '@zarify/shared-types';
import { useCatalogPrice } from '@/lib/usePrice';
import { isDiscounted, lineTotal, resolveUnitPrice } from '@/lib/pricing';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import { useToast } from '@/components/Toast';
import type { CartItem, Product } from '@/types';

// Sticky footer: 12pt padding + 54pt CTA + 12pt padding + 1pt hairline. The
// toast is lifted by this much so it never covers the checkout button.
const FOOTER_HEIGHT = 79;
const STEP_BUTTON_WIDTH = 44;
const STEP_BUTTON_HEIGHT = 40;
// 40pt-tall stepper buttons + 2pt slop reach the 44pt touch-target minimum.
const STEP_HIT_SLOP = { top: 2, bottom: 2 };
const HEART_HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/** Minimum line quantity for a product (B2B lines never drop below it). */
function minQuantity(product: Product): number {
  return Math.max(1, product.minOrderQty ?? 1);
}

/** Volume-tier discount as a whole percent of the base price; 0 when none. */
function discountPercent(product: Product, quantity: number): number {
  if (!product.price || !isDiscounted(product, quantity)) return 0;
  return Math.round((1 - resolveUnitPrice(product, quantity) / product.price) * 100);
}

export default function CartScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // Cart lines are catalog prices (yuan) until the order converts them.
  const price = useCatalogPrice();
  const items = useCartStore((s) => s.items);
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const total = useCartStore((s) => s.total);
  const itemCount = useCartStore((s) => s.itemCount);
  const toggleFavorite = useFavoritesStore((s) => s.toggle);
  const hasItems = items.length > 0;
  const { toast, showToast } = useToast(hasItems ? FOOTER_HEIGHT : 0);

  // At the B2B minimum the "−" becomes a trash can: one more tap removes the
  // line instead of clamping silently.
  const handleDecrement = (item: CartItem) => {
    if (item.quantity <= minQuantity(item.product)) {
      removeItem(item.id);
      return;
    }
    // One lot at a time: a line is always whole lots of the minimum.
    updateQuantity(item.id, stepLot(item.quantity, item.product.minOrderQty, -1));
  };

  const handleIncrement = (item: CartItem) => {
    if (item.quantity >= maxLotQuantity(item.product.minOrderQty)) return;
    updateQuantity(item.id, stepLot(item.quantity, item.product.minOrderQty, 1));
  };

  const handleToggleFavorite = (product: Product, wasFavorite: boolean) => {
    toggleFavorite(product);
    showToast(t(wasFavorite ? 'favorites.removed' : 'favorites.added'));
  };

  return (
    <View style={styles.container}>
      {/* The tab hides the native header: the screen owns its big title,
          padded by the status bar inset like every other tab. */}
      <View style={[styles.titleRow, { paddingTop: insets.top + 10 }]}>
        <Text style={styles.title} numberOfLines={1}>
          {t('cart.title')}
        </Text>
      </View>

      {hasItems ? (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <CartRow
              item={item}
              onRemove={() => removeItem(item.id)}
              onDecrement={() => handleDecrement(item)}
              onIncrement={() => handleIncrement(item)}
              onToggleFavorite={(wasFavorite) => handleToggleFavorite(item.product, wasFavorite)}
            />
          )}
        />
      ) : (
        <View style={styles.empty}>
          <Ionicons name="cart-outline" size={64} color={COLORS.textMuted} />
          <Text style={styles.emptyText}>{t('cart.empty')}</Text>
          <TouchableOpacity
            style={styles.shopBtn}
            onPress={() => router.push('/(tabs)')}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text style={styles.shopBtnText} numberOfLines={1}>
              {t('cart.continueShopping')}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Tab screens sit above the tab bar, which already absorbs the
          home-indicator inset — a flat padding avoids double-counting it. */}
      {hasItems && (
        <View style={styles.footer}>
          <View style={styles.footerSummary}>
            <Text style={styles.footerTotal} numberOfLines={1}>
              {price(total())}
            </Text>
            <Text style={styles.footerMeta} numberOfLines={1}>
              {t('b2b.itemsLine', { items: items.length, units: itemCount() })}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.checkoutBtn}
            onPress={() => router.push('/checkout/address')}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text
              style={styles.checkoutText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {t('cart.checkout')}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {toast}
    </View>
  );
}

interface CartRowProps {
  item: CartItem;
  onRemove: () => void;
  onDecrement: () => void;
  onIncrement: () => void;
  onToggleFavorite: (wasFavorite: boolean) => void;
}

function CartRow({ item, onRemove, onDecrement, onIncrement, onToggleFavorite }: CartRowProps) {
  const { t } = useTranslation();
  const price = useCatalogPrice();
  const { product, quantity } = item;
  const isFavorite = useFavoritesStore((s) => s.items.some((p) => p.id === product.id));
  const atMin = quantity <= minQuantity(product);
  const atMax = quantity >= maxLotQuantity(product.minOrderQty);
  const pct = discountPercent(product, quantity);
  const nameFont = contentFontFamily(product.nameLang);

  // Destructive swipe actions live on the trailing edge. The gesture handler
  // keeps "left"/"right" physical even in RTL, so the delete pane goes into
  // the physically-left slot when the layout is mirrored.
  const renderDelete = () => (
    <TouchableOpacity
      style={styles.deleteAction}
      onPress={onRemove}
      accessibilityRole="button"
      accessibilityLabel={t('common.delete')}
    >
      <Ionicons name="trash-outline" size={22} color={COLORS.white} />
      <Text style={styles.deleteActionLabel} numberOfLines={1} adjustsFontSizeToFit>
        {t('common.delete')}
      </Text>
    </TouchableOpacity>
  );

  return (
    <Swipeable
      renderLeftActions={isRTL() ? renderDelete : undefined}
      renderRightActions={isRTL() ? undefined : renderDelete}
    >
      <View style={styles.row}>
        <TouchableOpacity
          onPress={() => router.push(`/product/${product.id}`)}
          activeOpacity={0.85}
          accessibilityRole="imagebutton"
          accessibilityLabel={product.name}
        >
          <PlaceholderImage uri={product.images?.[0]} style={styles.image} resizeMode="cover" />
        </TouchableOpacity>

        <View style={styles.info}>
          {/* Line total leads: the number a buyer scans first when comparing
              lines, priced at the volume tier that applies to this quantity. */}
          <Text style={styles.lineTotal} numberOfLines={1}>
            {price(lineTotal(product, quantity))}
          </Text>
          {/* Cart lines are snapshots taken when the item was added, so the
              marker describes the stored string, not the current session. */}
          <Text
            style={[styles.name, nameFont ? { fontFamily: nameFont } : null]}
            numberOfLines={2}
          >
            {isolateContent(product.name, product.nameLang)}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.meta} numberOfLines={1}>
              {t('b2b.unitLine', {
                price: price(resolveUnitPrice(product, quantity)),
                perUnit: t('b2b.perUnit'),
                units: t('b2b.units', { count: quantity }),
              })}
            </Text>
            {pct > 0 && (
              <View style={styles.chip}>
                <Text style={styles.chipText} numberOfLines={1}>
                  {isolateLTR(t('b2b.discountPct', { pct }))}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.heartBtn}
              onPress={() => onToggleFavorite(isFavorite)}
              hitSlop={HEART_HIT_SLOP}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={t(isFavorite ? 'favorites.removeLabel' : 'favorites.addLabel')}
              accessibilityState={{ selected: isFavorite }}
            >
              <Ionicons
                name={isFavorite ? 'heart' : 'heart-outline'}
                size={22}
                color={isFavorite ? COLORS.primaryLight : COLORS.cream}
              />
            </TouchableOpacity>

            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={onDecrement}
                hitSlop={STEP_HIT_SLOP}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityLabel={atMin ? t('cart.remove') : t('common.decrease')}
              >
                {atMin ? (
                  <Ionicons name="trash-outline" size={18} color={COLORS.cream} />
                ) : (
                  <Ionicons name="remove" size={20} color={COLORS.cream} />
                )}
              </TouchableOpacity>
              <Text style={styles.stepValue} numberOfLines={1}>
                {quantity}
              </Text>
              <TouchableOpacity
                style={[styles.stepBtn, atMax && styles.stepBtnDisabled]}
                onPress={onIncrement}
                disabled={atMax}
                hitSlop={STEP_HIT_SLOP}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityLabel={t('common.increase')}
              >
                <Ionicons name="add" size={20} color={COLORS.cream} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },

  // Title
  titleRow: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  title: {
    fontSize: 28,
    lineHeight: leading(28, 34),
    letterSpacing: tracking(-0.5),
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
  },

  // Empty state
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 30,
    paddingVertical: 80,
  },
  emptyText: {
    fontSize: 18,
    fontFamily: FONTS.serifMedium,
    color: COLORS.creamDim,
    textAlign: 'center',
  },
  shopBtn: {
    height: 52,
    justifyContent: 'center',
    paddingHorizontal: 28,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
  },
  shopBtnText: { color: COLORS.ink, fontFamily: FONTS.serifBold, fontSize: 15 },

  // Rows — flat list rows on the screen ground with hairline separators, as
  // in the prototype; an opaque row background keeps the swipe action hidden
  // until the row actually slides.
  list: { flex: 1 },
  listContent: { paddingBottom: 12 },
  row: {
    flexDirection: 'row',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surfaceDeep,
  },
  image: { width: 96, height: 120, borderRadius: 12 },
  info: { flex: 1, minWidth: 0 },
  lineTotal: {
    fontSize: 20,
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    color: COLORS.primaryLight,
  },
  // Two Persian lines grow to 48pt; the 120pt image row absorbs the extra 8pt.
  name: {
    fontSize: 15,
    lineHeight: leading(15, 20),
    fontFamily: FONTS.serif,
    color: COLORS.cream,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 3,
  },
  meta: {
    flexShrink: 1,
    fontSize: 13,
    fontFamily: FONTS.serif,
    fontVariant: ['tabular-nums'],
    color: COLORS.creamDim,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surfaceElevated,
  },
  chipText: {
    fontSize: 12,
    fontFamily: FONTS.serifSemiBold,
    fontVariant: ['tabular-nums'],
    color: COLORS.primaryLight,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  // The glyph hugs the column's left edge; the 44pt box extends to the right
  // so the target stays finger-sized without shifting the icon.
  heartBtn: {
    width: 44,
    height: STEP_BUTTON_HEIGHT,
    // Hug the leading edge on both platforms (Yoga reverses the cross axis in RTL).
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.card,
    overflow: 'hidden',
  },
  stepBtn: {
    width: STEP_BUTTON_WIDTH,
    height: STEP_BUTTON_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnDisabled: { opacity: 0.4 },
  stepValue: {
    minWidth: 34,
    textAlign: 'center',
    fontSize: 16,
    fontFamily: FONTS.serifMedium,
    fontVariant: ['tabular-nums'],
    color: COLORS.cream,
  },
  deleteAction: {
    width: 80,
    backgroundColor: COLORS.error,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
  },
  deleteActionLabel: { fontSize: 12, color: COLORS.white, fontFamily: FONTS.serifMedium },

  // Footer
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  footerSummary: { flexShrink: 1, minWidth: 0 },
  footerTotal: {
    fontSize: 20,
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    color: COLORS.primaryLight,
  },
  footerMeta: {
    fontSize: 13,
    fontFamily: FONTS.serif,
    fontVariant: ['tabular-nums'],
    color: COLORS.creamDim,
    marginTop: 2,
  },
  checkoutBtn: {
    flex: 1,
    minWidth: 140,
    height: 54,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
  },
  checkoutText: { color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold },
});
