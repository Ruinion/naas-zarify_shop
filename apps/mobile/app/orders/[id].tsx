import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ordersApi } from '@/lib/api';
import { COLORS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import { Skeleton } from '@/components/Skeleton';
import type { OrderStatus } from '@/types';

const STATUS_COLOR: Record<OrderStatus, string> = {
  NEW: '#F59E0B',
  PAID: '#3B82F6',
  PROCESSING: '#3B82F6',
  SHIPPED: '#8B5CF6',
  DELIVERED: COLORS.success,
  CANCELLED: COLORS.error,
};

export default function OrderDetailScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = typeof params.id === 'string' ? params.id : undefined;

  const { data: order, isLoading, isError, refetch } = useQuery({
    queryKey: ['order', id],
    queryFn: () => ordersApi.get(id as string),
    enabled: Boolean(id),
  });

  if (!id) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorIcon}>📦</Text>
        <Text style={styles.errorText}>{t('orders.notFound')}</Text>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={styles.skeletonWrap}>
        <Skeleton height={22} width="55%" />
        <Skeleton height={14} width="35%" style={styles.skeletonGap} />
        <Skeleton height={72} borderRadius={14} style={styles.skeletonBlock} />
        <Skeleton height={72} borderRadius={14} style={styles.skeletonGap} />
        <Skeleton height={130} borderRadius={14} style={styles.skeletonBlock} />
      </View>
    );
  }

  if (isError || !order) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorIcon}>⚠️</Text>
        <Text style={styles.errorText}>{t('orders.loadError')}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => refetch()}>
          <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const statusColor = STATUS_COLOR[order.status];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scroll}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.orderNumber}>{order.orderNumber}</Text>
          <View style={[styles.badge, { backgroundColor: statusColor + '22' }]}>
            <Text style={[styles.badgeText, { color: statusColor }]}>
              {t(`orders.status.${order.status.toLowerCase()}`, { defaultValue: order.status })}
            </Text>
          </View>
        </View>
        <Text style={styles.date}>{new Date(order.createdAt).toLocaleDateString()}</Text>
        {order.trackingNumber ? (
          <View style={styles.trackingRow}>
            <Text style={styles.trackingLabel}>{t('orders.tracking')}</Text>
            <Text style={styles.trackingValue}>{order.trackingNumber}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        {order.items.map((line, index) => (
          <View key={line.id} style={[styles.itemRow, index > 0 && styles.itemRowBorder]}>
            <PlaceholderImage uri={line.thumbnailUrl} style={styles.itemThumb} />
            <View style={styles.itemInfo}>
              <Text style={styles.itemName} numberOfLines={2}>{line.name}</Text>
              {line.variantLabel ? (
                <Text style={styles.itemVariant}>{line.variantLabel}</Text>
              ) : null}
              <Text style={styles.itemQty}>
                {line.quantity} × {formatPrice(line.unitPrice)}
              </Text>
            </View>
            <Text style={styles.itemTotal}>{formatPrice(line.total)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>{t('checkout.subtotal')}</Text>
          <Text style={styles.summaryValue}>{formatPrice(order.subtotal)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>{t('checkout.delivery')}</Text>
          <Text style={styles.summaryValue}>{formatPrice(order.deliveryCost)}</Text>
        </View>
        <View style={[styles.summaryRow, styles.totalRow]}>
          <Text style={styles.totalLabel}>{t('cart.total')}</Text>
          <Text style={styles.totalValue}>{formatPrice(order.total)}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray100 },
  scroll: { padding: 12, gap: 10, paddingBottom: 32 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, backgroundColor: COLORS.gray100 },
  errorIcon: { fontSize: 48 },
  errorText: { fontSize: 16, color: COLORS.gray600 },
  retryBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 12, marginTop: 4 },
  retryBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: 15 },
  skeletonWrap: { flex: 1, backgroundColor: COLORS.gray100, padding: 16 },
  skeletonGap: { marginTop: 10 },
  skeletonBlock: { marginTop: 20 },
  card: {
    backgroundColor: COLORS.white, borderRadius: 14, padding: 14, gap: 6,
    elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNumber: { fontSize: 16, fontWeight: 'bold', color: COLORS.gray800 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  date: { fontSize: 13, color: COLORS.gray600 },
  trackingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  trackingLabel: { fontSize: 13, color: COLORS.gray600 },
  trackingValue: { fontSize: 13, fontWeight: '600', color: COLORS.gray800 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  itemRowBorder: { borderTopWidth: 1, borderTopColor: COLORS.gray200 },
  itemThumb: { width: 56, height: 56, borderRadius: 10 },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { fontSize: 14, fontWeight: '600', color: COLORS.gray800 },
  itemVariant: { fontSize: 12, color: COLORS.gray600 },
  itemQty: { fontSize: 13, color: COLORS.gray600 },
  itemTotal: { fontSize: 14, fontWeight: 'bold', color: COLORS.gray800 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  summaryLabel: { fontSize: 14, color: COLORS.gray600 },
  summaryValue: { fontSize: 14, fontWeight: '600', color: COLORS.gray800 },
  totalRow: { borderTopWidth: 1, borderTopColor: COLORS.gray200, marginTop: 4, paddingTop: 10 },
  totalLabel: { fontSize: 16, fontWeight: 'bold', color: COLORS.gray800 },
  totalValue: { fontSize: 18, fontWeight: 'bold', color: COLORS.primary },
});
