import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useCartStore } from '@/store/cart';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import { isDiscounted, lineTotal, resolveUnitPrice } from '@/lib/pricing';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import { QuantitySelector } from '@/components/QuantitySelector';

// Mirrors the cart store's hard ceiling so the selector can't request more.
const MAX_QUANTITY = 9999;

export default function CartScreen() {
  const { t } = useTranslation();
  const { items, removeItem, updateQuantity, total } = useCartStore();

  if (items.length === 0) {
    return (
      <View style={styles.empty}>
        <Ionicons name="cart-outline" size={48} color={COLORS.textMuted} />
        <Text style={styles.emptyText}>{t('cart.empty')}</Text>
        <TouchableOpacity
          style={styles.shopBtn}
          onPress={() => router.push('/(tabs)')}
        >
          <Text style={styles.shopBtnText}>{t('cart.continueShopping')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Swipeable
            renderRightActions={() => (
              <TouchableOpacity
                style={styles.deleteAction}
                onPress={() => removeItem(item.id)}
              >
                <Ionicons name="trash-outline" size={22} color={COLORS.white} />
                <Text style={styles.deleteActionLabel} numberOfLines={1} adjustsFontSizeToFit>
                  {t('common.delete')}
                </Text>
              </TouchableOpacity>
            )}
          >
            <View style={styles.card}>
              {/* The thumbnail stretches to the info column's height, so a
                  two-line name + selector never leaves a bare strip below it. */}
              <PlaceholderImage
                uri={item.product.images?.[0]}
                style={styles.image}
                resizeMode="cover"
              />
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={2}>
                  {item.product.name}
                </Text>
                {/* Unit price at the line's volume tier; the base price is
                    struck through once a tier applies so the discount is
                    visible right where the quantity is changed. */}
                <View style={styles.priceRow}>
                  <Text style={styles.price} numberOfLines={1}>
                    {formatPrice(resolveUnitPrice(item.product, item.quantity))}
                  </Text>
                  {isDiscounted(item.product, item.quantity) && (
                    <Text style={styles.priceOld} numberOfLines={1}>
                      {formatPrice(item.product.price)}
                    </Text>
                  )}
                </View>
                <Text style={styles.lineTotal} numberOfLines={1}>
                  × {item.quantity} = {formatPrice(lineTotal(item.product, item.quantity))}
                </Text>
                <QuantitySelector
                  value={item.quantity}
                  onChange={(quantity) => updateQuantity(item.id, quantity)}
                  min={item.product.minOrderQty}
                  max={MAX_QUANTITY}
                />
              </View>
            </View>
          </Swipeable>
        )}
      />

      {/* Tab screens sit above the tab bar, which already absorbs the
          home-indicator inset — a flat padding avoids double-counting it. */}
      <View style={styles.footer}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel} numberOfLines={1}>
            {t('cart.total')}
          </Text>
          <Text style={styles.totalValue} numberOfLines={1}>
            {formatPrice(total())}
          </Text>
        </View>
        <TouchableOpacity style={styles.checkoutBtn} onPress={() => router.push('/checkout/address')}>
          <Text style={styles.checkoutText}>{t('cart.checkout')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: COLORS.surfaceDeep,
  },
  emptyText: { fontSize: 18, fontFamily: FONTS.serif, color: COLORS.creamDim },
  shopBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: RADIUS.button,
  },
  shopBtnText: { color: COLORS.ink, fontFamily: FONTS.serifBold, fontSize: 15 },
  // Same 16pt side gutter as the footer, so card edges line up with the
  // total row and the checkout button below them.
  list: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
    elevation: 2,
    shadowColor: COLORS.black,
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  image: { width: 90, minHeight: 90 },
  info: { flex: 1, padding: 10, gap: 4 },
  name: { fontSize: 13, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  price: { fontSize: 15, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.primaryLight },
  priceOld: {
    fontSize: 12, fontFamily: FONTS.price, fontVariant: ['tabular-nums'],
    color: COLORS.textMuted, textDecorationLine: 'line-through',
  },
  lineTotal: { fontSize: 12, fontFamily: FONTS.serif, fontVariant: ['tabular-nums'], color: COLORS.creamDim },
  deleteAction: {
    backgroundColor: COLORS.error,
    justifyContent: 'center',
    alignItems: 'center',
    width: 72,
    paddingHorizontal: 6,
    borderRadius: RADIUS.card,
    marginLeft: 4,
  },
  deleteActionLabel: { fontSize: 11, color: COLORS.white, fontFamily: FONTS.serifSemiBold, marginTop: 2 },
  footer: {
    backgroundColor: COLORS.surface,
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 12,
  },
  totalLabel: { flexShrink: 1, fontSize: 16, fontFamily: FONTS.serif, color: COLORS.creamDim },
  totalValue: { fontSize: 22, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.cream },
  checkoutBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
    padding: 16,
    alignItems: 'center',
  },
  checkoutText: { color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold },
});
