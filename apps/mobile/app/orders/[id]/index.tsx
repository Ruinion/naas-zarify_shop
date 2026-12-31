import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ordersApi } from '@/lib/api';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { queryKeys } from '@/lib/queryKeys';
import { isolateLTR, leading } from '@/lib/rtl';
import { usePrice } from '@/lib/usePrice';
import { formatDate } from '@/lib/formatters';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import { Skeleton } from '@/components/Skeleton';
import { PaymentSummaryCard } from '@/components/payments/PaymentSummaryCard';
import { RateItemsCard } from '@/components/RateItemsCard';
import type { OrderStatus } from '@/types';

const STATUS_COLOR: Record<OrderStatus, string> = {
  NEW: COLORS.warning,
  CONFIRMED: COLORS.warning,
  PAID: COLORS.info,
  PROCESSING: COLORS.info,
  SHIPPED: COLORS.accent,
  DELIVERED: COLORS.success,
  CANCELLED: COLORS.error,
};

export default function OrderDetailScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const price = usePrice();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = typeof params.id === 'string' ? params.id : undefined;

  const { data: order, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.order(id),
    queryFn: () => ordersApi.get(id as string),
    enabled: Boolean(id),
    // A manager may have confirmed the price since the last read.
    staleTime: 0,
  });

  if (!id) {
    return (
      <View style={styles.centered}>
        <Ionicons name="cube-outline" size={44} color={COLORS.textMuted} />
        <Text style={styles.errorText}>{t('orders.notFound')}</Text>
      </View>
    );
  }

  if (isLoading) {
    // Mirrors the loaded layout (three bordered cards, same padding and gap)
    // so nothing shifts when real content replaces the placeholders.
    return (
      <View style={styles.skeletonWrap}>
        <View style={styles.card}>
          {/* Bars stand in for the 16pt order number and 13pt date; the rows
              grow with the Persian leading so nothing shifts on load. */}
          <Skeleton height={leading(16, 18)} width="55%" />
          <Skeleton height={leading(13, 13)} width="35%" />
        </View>
        <View style={styles.card}>
          <Skeleton height={56} borderRadius={RADIUS.input} />
          <Skeleton height={56} borderRadius={RADIUS.input} />
        </View>
        <View style={styles.card}>
          <Skeleton height={leading(14, 14)} />
          <Skeleton height={leading(14, 14)} />
          <Skeleton height={leading(18, 20)} width="60%" />
        </View>
      </View>
    );
  }

  if (isError || !order) {
    return (
      <View style={styles.centered}>
        <Ionicons name="warning-outline" size={44} color={COLORS.textMuted} />
        <Text style={styles.errorText}>{t('orders.loadError')}</Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={() => refetch()}
          accessibilityRole="button"
        >
          <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const statusColor = STATUS_COLOR[order.status];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 32) }]}
    >
      <View style={styles.card}>
        {/* Order number yields to the status chip: the chip keeps its natural
            width (flexShrink 0) while a long number truncates instead of
            forcing a long RU/TR status label onto two lines. */}
        <View style={styles.headerRow}>
          <Text style={styles.orderNumber} numberOfLines={1}>
            {order.orderNumber}
          </Text>
          <View style={[styles.badge, { backgroundColor: statusColor + '22' }]}>
            <Text style={[styles.badgeText, { color: statusColor }]} numberOfLines={1}>
              {t(`orders.status.${order.status.toLowerCase()}`, { defaultValue: order.status })}
            </Text>
          </View>
        </View>
        {/* Dates follow the UI language, not the device locale. */}
        <Text style={styles.date}>{formatDate(order.createdAt, i18n.language)}</Text>
        {order.trackingNumber ? (
          // The label keeps its width; the tracking number takes the rest and
          // wraps rather than clipping — carriers issue 20-30 char codes and
          // the user needs every character (selectable for copy-paste).
          <View style={styles.trackingRow}>
            <Text style={styles.trackingLabel}>{t('orders.tracking')}</Text>
            <Text style={styles.trackingValue} selectable>
              {order.trackingNumber}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Delivered: the buyer rates the products right under the status. */}
      {order.canRate ? <RateItemsCard order={order} /> : null}

      <PaymentSummaryCard
        payment={order.payment}
        estimatedTotal={order.total}
        onPay={() => router.push({ pathname: '/orders/[id]/pay', params: { id: order.id } })}
      />

      <View style={styles.card}>
        {order.items.map((line, index) => (
          <View key={line.id} style={[styles.itemRow, index > 0 && styles.itemRowBorder]}>
            <PlaceholderImage uri={line.thumbnailUrl} style={styles.itemThumb} />
            <View style={styles.itemInfo}>
              <Text style={styles.itemName} numberOfLines={2}>{line.name}</Text>
              {line.variantLabel ? (
                <Text style={styles.itemVariant} numberOfLines={1}>{line.variantLabel}</Text>
              ) : null}
              <Text style={styles.itemQty}>
                {isolateLTR(t('orders.qtyTimesPrice', { qty: line.quantity, price: price(line.unitPrice) }))}
              </Text>
            </View>
            <Text style={styles.itemTotal}>{price(line.total)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>{t('checkout.subtotal')}</Text>
          <Text style={styles.summaryValue}>{price(order.subtotal)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>{t('checkout.delivery')}</Text>
          <Text style={styles.summaryValue}>{price(order.deliveryCost)}</Text>
        </View>
        <View style={[styles.summaryRow, styles.totalRow]}>
          <Text style={styles.totalLabel}>{t('cart.total')}</Text>
          <Text style={styles.totalValue}>{price(order.total)}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  scroll: { padding: 12, gap: 10 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
    backgroundColor: COLORS.surfaceDeep,
  },
  errorText: {
    fontSize: 16,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textAlign: 'center',
  },
  retryBtn: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: RADIUS.button,
    marginTop: 4,
  },
  retryBtnText: { color: COLORS.ink, fontFamily: FONTS.serifBold, fontSize: 15 },
  // Same padding/gap as `scroll` so the skeleton cards sit exactly where the
  // real ones land.
  skeletonWrap: { flex: 1, backgroundColor: COLORS.surfaceDeep, padding: 12, gap: 10 },
  // Shadows vanish on a near-black ground, so the hairline border is what
  // separates the card from the screen.
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 6,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNumber: {
    flex: 1,
    marginRight: 8,
    fontSize: 16,
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
  },
  badge: { flexShrink: 0, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  badgeText: { fontSize: 12, fontFamily: FONTS.serifBold },
  date: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim },
  trackingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 6,
  },
  trackingLabel: {
    flexShrink: 0,
    marginRight: 8,
    fontSize: 13,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
  },
  trackingValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.cream,
  },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  itemRowBorder: { borderTopWidth: 1, borderTopColor: COLORS.border },
  itemThumb: { width: 56, height: 56, borderRadius: RADIUS.input },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { fontSize: 14, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  itemVariant: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim },
  itemQty: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim },
  itemTotal: { flexShrink: 0, fontSize: 14, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.cream },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  summaryLabel: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim },
  summaryValue: { fontSize: 14, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  // 16pt label next to an 18pt total: align on the text baseline so the two
  // sizes read as one row instead of a vertically centered mismatch.
  totalRow: {
    alignItems: 'baseline',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 4,
    paddingTop: 10,
  },
  totalLabel: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  totalValue: { fontSize: 18, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.primaryLight },
});
