import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ordersApi } from '@/lib/api';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import type { OrderStatus } from '@/types';

const STATUS_COLOR: Record<OrderStatus, string> = {
  NEW: COLORS.warning,
  PAID: COLORS.info,
  PROCESSING: COLORS.info,
  SHIPPED: COLORS.accent,
  DELIVERED: COLORS.success,
  CANCELLED: COLORS.error,
};

export default function OrdersScreen() {
  const { t } = useTranslation();
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['orders'],
    queryFn: ordersApi.list,
  });

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <FlatList
      data={orders}
      keyExtractor={(o) => o.id}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          <Ionicons name="cube-outline" size={48} color={COLORS.gray400} />
          <Text style={styles.emptyText}>{t('orders.empty')}</Text>
          <TouchableOpacity style={styles.shopBtn} onPress={() => router.push('/(tabs)')}>
            <Text style={styles.shopBtnText}>{t('cart.continueShopping')}</Text>
          </TouchableOpacity>
        </View>
      }
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.8}
          // Cast: .expo/types typed routes are stale until `expo start` regenerates them.
          onPress={() => router.push(`/orders/${item.id}` as never)}
        >
          <View style={styles.cardTop}>
            <Text style={styles.orderId}>{item.orderNumber}</Text>
            <View style={[styles.badge, { backgroundColor: STATUS_COLOR[item.status] + '22' }]}>
              <Text style={[styles.badgeText, { color: STATUS_COLOR[item.status] }]}>
                {t(`orders.status.${item.status.toLowerCase()}`, { defaultValue: item.status })}
              </Text>
            </View>
          </View>
          <Text style={styles.date}>{new Date(item.createdAt).toLocaleDateString()}</Text>
          <View style={styles.cardBottom}>
            <Text style={styles.itemCount}>{item.itemCount} {t('orders.items')}</Text>
            <Text style={styles.total}>{formatPrice(item.total)}</Text>
          </View>
        </TouchableOpacity>
      )}
    />
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { flexGrow: 1, padding: 12, gap: 10 },
  emptyWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 },
  emptyText: { fontSize: 18, fontFamily: FONTS.serif, color: COLORS.gray600 },
  shopBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 28, paddingVertical: 12, borderRadius: RADIUS.button },
  shopBtnText: { color: COLORS.obsidian, fontFamily: FONTS.serifBold, fontSize: 15 },
  card: {
    backgroundColor: COLORS.white, borderRadius: RADIUS.card, padding: 14, gap: 6,
    elevation: 2, shadowColor: COLORS.black, shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.gray800 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  badgeText: { fontSize: 12, fontFamily: FONTS.serifBold },
  date: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.gray600 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  itemCount: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.gray600 },
  total: { fontSize: 18, fontFamily: FONTS.serifBold, color: COLORS.primary },
});
