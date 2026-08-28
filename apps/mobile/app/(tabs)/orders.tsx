import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ordersApi } from '@/lib/api';
import { COLORS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import type { OrderStatus } from '@/types';

const STATUS_COLOR: Record<OrderStatus, string> = {
  NEW: '#F59E0B',
  PAID: '#3B82F6',
  PROCESSING: '#3B82F6',
  SHIPPED: '#8B5CF6',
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
      contentContainerStyle={orders.length === 0 ? styles.centered : styles.list}
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyIcon}>📦</Text>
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
  list: { padding: 12, gap: 10 },
  emptyWrap: { alignItems: 'center', gap: 16, paddingTop: 60 },
  emptyIcon: { fontSize: 64 },
  emptyText: { fontSize: 18, color: COLORS.gray600 },
  shopBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 12 },
  shopBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: 15 },
  card: {
    backgroundColor: COLORS.white, borderRadius: 14, padding: 14, gap: 6,
    elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { fontSize: 15, fontWeight: 'bold', color: COLORS.gray800 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  date: { fontSize: 13, color: COLORS.gray600 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  itemCount: { fontSize: 13, color: COLORS.gray600 },
  total: { fontSize: 18, fontWeight: 'bold', color: COLORS.primary },
});
