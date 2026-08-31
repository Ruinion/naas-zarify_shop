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
        <Ionicons name="cart-outline" size={48} color={COLORS.gray400} />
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
                <Text style={styles.deleteActionLabel}>{t('common.delete')}</Text>
              </TouchableOpacity>
            )}
          >
            <View style={styles.card}>
              <PlaceholderImage
                uri={item.product.images?.[0]}
                style={styles.image}
                resizeMode="cover"
              />
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={2}>
                  {item.product.name}
                </Text>
                <Text style={styles.price}>{formatPrice(item.product.price)}</Text>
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
          <Text style={styles.totalLabel}>{t('cart.total')}</Text>
          <Text style={styles.totalValue}>{formatPrice(total())}</Text>
        </View>
        <TouchableOpacity style={styles.checkoutBtn} onPress={() => router.push('/checkout/address')}>
          <Text style={styles.checkoutText}>{t('cart.checkout')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray100 },
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 24,
  },
  emptyText: { fontSize: 18, fontFamily: FONTS.serif, color: COLORS.gray600 },
  shopBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: RADIUS.button,
  },
  shopBtnText: { color: COLORS.obsidian, fontFamily: FONTS.serifBold, fontSize: 15 },
  list: { padding: 12, gap: 10 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    flexDirection: 'row',
    alignItems: 'flex-start',
    overflow: 'hidden',
    elevation: 2,
    shadowColor: COLORS.black,
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  image: { width: 90, height: 90 },
  info: { flex: 1, padding: 10, gap: 4 },
  name: { fontSize: 13, fontFamily: FONTS.serifSemiBold, color: COLORS.gray800 },
  price: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.primary },
  deleteAction: {
    backgroundColor: COLORS.error,
    justifyContent: 'center',
    alignItems: 'center',
    width: 72,
    borderRadius: RADIUS.card,
    marginLeft: 4,
  },
  deleteActionLabel: { fontSize: 11, color: COLORS.white, fontFamily: FONTS.serifSemiBold, marginTop: 2 },
  footer: {
    backgroundColor: COLORS.white,
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray200,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: { fontSize: 16, fontFamily: FONTS.serif, color: COLORS.gray600 },
  totalValue: { fontSize: 22, fontFamily: FONTS.serifBold, color: COLORS.gray800 },
  checkoutBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
    padding: 16,
    alignItems: 'center',
  },
  checkoutText: { color: COLORS.obsidian, fontSize: 16, fontFamily: FONTS.serifBold },
});
