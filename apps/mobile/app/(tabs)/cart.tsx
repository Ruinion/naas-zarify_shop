import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Image,
  StyleSheet,
} from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useCartStore } from '@/store/cart';
import { COLORS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';

export default function CartScreen() {
  const { t } = useTranslation();
  const { items, removeItem, updateQuantity, total } = useCartStore();

  if (items.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyIcon}>🛒</Text>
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
        renderItem={({ item }) => (
          <Swipeable
            renderRightActions={() => (
              <TouchableOpacity
                style={styles.deleteAction}
                onPress={() => removeItem(item.id)}
              >
                <Text style={styles.deleteActionText}>🗑</Text>
                <Text style={styles.deleteActionLabel}>Delete</Text>
              </TouchableOpacity>
            )}
          >
            <View style={styles.card}>
              <Image
                source={{ uri: item.product.images[0] }}
                style={styles.image}
                resizeMode="cover"
              />
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={2}>
                  {item.product.name}
                </Text>
                <Text style={styles.price}>{formatPrice(item.product.price)}</Text>
                <View style={styles.qtyRow}>
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() => updateQuantity(item.id, item.quantity - 1)}
                  >
                    <Text style={styles.qtyBtnText}>−</Text>
                  </TouchableOpacity>
                  <Text style={styles.qtyText}>{item.quantity}</Text>
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() => updateQuantity(item.id, item.quantity + 1)}
                  >
                    <Text style={styles.qtyBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Swipeable>
        )}
      />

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
  emptyIcon: { fontSize: 64 },
  emptyText: { fontSize: 18, color: COLORS.gray600 },
  shopBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 12,
  },
  shopBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: 15 },
  list: { padding: 12, gap: 10 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    flexDirection: 'row',
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  image: { width: 90, height: 90 },
  info: { flex: 1, padding: 10, gap: 4 },
  name: { fontSize: 13, fontWeight: '600', color: COLORS.gray800 },
  price: { fontSize: 15, fontWeight: 'bold', color: COLORS.primary },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  qtyBtn: {
    backgroundColor: COLORS.gray100,
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: { fontSize: 16, fontWeight: 'bold', color: COLORS.gray800 },
  qtyText: { fontSize: 15, fontWeight: 'bold', color: COLORS.gray800 },
  deleteAction: {
    backgroundColor: COLORS.error,
    justifyContent: 'center',
    alignItems: 'center',
    width: 72,
    marginVertical: 4,
    borderRadius: 12,
    marginLeft: 4,
  },
  deleteActionText: { fontSize: 22 },
  deleteActionLabel: { fontSize: 11, color: COLORS.white, fontWeight: '600', marginTop: 2 },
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
  totalLabel: { fontSize: 16, color: COLORS.gray600 },
  totalValue: { fontSize: 22, fontWeight: 'bold', color: COLORS.gray800 },
  checkoutBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  checkoutText: { color: COLORS.white, fontSize: 16, fontWeight: 'bold' },
});
