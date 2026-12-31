import { useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ordersApi } from '@/lib/api';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { usePrice } from '@/lib/usePrice';
import { formatDate } from '@/lib/formatters';
import { queryKeys } from '@/lib/queryKeys';
import { useNotificationsStore } from '@/store/notifications';
import type { OrderStatus } from '@/types';

// The list's own gutter; the home-indicator inset is added on top of it at
// the bottom now that this screen is a stack route with no tab bar beneath.
const LIST_GUTTER = 12;

const STATUS_COLOR: Record<OrderStatus, string> = {
  NEW: COLORS.warning,
  CONFIRMED: COLORS.warning,
  PAID: COLORS.info,
  PROCESSING: COLORS.info,
  SHIPPED: COLORS.accent,
  DELIVERED: COLORS.success,
  CANCELLED: COLORS.error,
};

export default function OrdersScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const price = usePrice();
  const { data: orders = [], isLoading } = useQuery({
    queryKey: queryKeys.orders(),
    queryFn: ordersApi.list,
    // Payment stages change on the server; never show a five-minute-old one.
    staleTime: 0,
  });

  // Order-status pushes bump the badge shown on Home (bell + Orders tile);
  // opening this list acknowledges them.
  const clearOrderBadge = useNotificationsStore((s) => s.clearOrderBadge);
  useFocusEffect(
    useCallback(() => {
      clearOrderBadge();
    }, [clearOrderBadge])
  );

  // Orders is a stack route (reached from Home, Profile and order pushes), so
  // the screen opts back into the root Stack's brand header itself.
  const header = <Stack.Screen options={{ headerShown: true, title: t('orders.title') }} />;

  if (isLoading) {
    return (
      <View style={styles.centered}>
        {header}
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <FlatList
      style={styles.screen}
      data={orders}
      keyExtractor={(o) => o.id}
      contentContainerStyle={[styles.list, { paddingBottom: LIST_GUTTER + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          <Ionicons name="cube-outline" size={48} color={COLORS.textMuted} />
          <Text style={styles.emptyText}>{t('orders.empty')}</Text>
          <TouchableOpacity
            style={styles.shopBtn}
            onPress={() => router.push('/(tabs)')}
            accessibilityRole="button"
          >
            <Text style={styles.shopBtnText}>{t('cart.continueShopping')}</Text>
          </TouchableOpacity>
        </View>
      }
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.8}
          accessibilityRole="button"
          // Cast: .expo/types typed routes are stale until `expo start` regenerates them.
          onPress={() => router.push(`/orders/${item.id}` as never)}
        >
          {/* Order number yields to the status chip: the chip keeps its natural
              width (flexShrink 0) while a long number truncates instead of
              forcing a long RU/TR status label onto two lines. */}
          <View style={styles.cardTop}>
            <Text style={styles.orderId} numberOfLines={1}>
              {item.orderNumber}
            </Text>
            <View style={[styles.badge, { backgroundColor: STATUS_COLOR[item.status] + '22' }]}>
              <Text style={[styles.badgeText, { color: STATUS_COLOR[item.status] }]} numberOfLines={1}>
                {t(`orders.status.${item.status.toLowerCase()}`, { defaultValue: item.status })}
              </Text>
            </View>
          </View>
          {/* Dates follow the UI language, not the device locale. */}
          <Text style={styles.date}>{formatDate(item.createdAt, i18n.language)}</Text>
          <View style={styles.cardBottom}>
            <Text style={styles.itemCount}>{t('orders.itemCount', { count: item.itemCount })}</Text>
            <Text style={styles.total}>{price(item.total)}</Text>
          </View>
        </TouchableOpacity>
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceDeep,
  },
  list: { flexGrow: 1, padding: LIST_GUTTER, gap: 10 },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 18,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textAlign: 'center',
  },
  shopBtn: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: RADIUS.button,
  },
  shopBtnText: { color: COLORS.ink, fontFamily: FONTS.serifBold, fontSize: 15 },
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
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: {
    flex: 1,
    marginRight: 8,
    fontSize: 15,
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
  },
  badge: { flexShrink: 0, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  badgeText: { fontSize: 12, fontFamily: FONTS.serifBold },
  date: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim },
  // 13pt count next to an 18pt total: align on the text baseline so the two
  // sizes read as one row instead of a vertically centered mismatch.
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 4,
  },
  itemCount: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim },
  total: { fontSize: 18, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.primaryLight },
});
