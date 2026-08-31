import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
import { cartApi, deliveryApi, ordersApi } from '@/lib/api';
import i18n from '@/lib/i18n';
import { useCartStore } from '@/store/cart';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import type { Country, DeliveryType } from '@/types';

const COUNTRIES: readonly Country[] = ['RU', 'BY', 'TR'];
const DELIVERY_TYPES: readonly DeliveryType[] = ['TRUCK', 'RAILWAY', 'AIR'];

function isCountry(value: unknown): value is Country {
  return typeof value === 'string' && (COUNTRIES as readonly string[]).includes(value);
}

function isDeliveryType(value: unknown): value is DeliveryType {
  return typeof value === 'string' && (DELIVERY_TYPES as readonly string[]).includes(value);
}

function getApiErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const message = (error.response?.data as { message?: string | string[] } | undefined)?.message;
    if (Array.isArray(message)) return message.join('\n');
    if (typeof message === 'string') return message;
  }
  if (error instanceof Error && error.message) return error.message;
  return i18n.t('common.genericError');
}

export default function ConfirmScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ addressId?: string; country?: string; deliveryType?: string }>();
  const addressId =
    typeof params.addressId === 'string' && params.addressId.length > 0 ? params.addressId : null;
  const country = isCountry(params.country) ? params.country : null;
  const deliveryType = isDeliveryType(params.deliveryType) ? params.deliveryType : null;
  const paramsValid = addressId !== null && country !== null && deliveryType !== null;

  const qc = useQueryClient();
  const { items, total, clearCart } = useCartStore();

  // Fresh server-cart sync on mount (shared key with the delivery step, so a
  // straight-through flow reuses the same cache entry) — gives the authoritative
  // subtotal plus the weight/volume needed to price delivery.
  const syncQuery = useQuery({
    queryKey: ['checkout', 'cart-sync'],
    queryFn: () => cartApi.syncFromLocal(useCartStore.getState().items),
    enabled: paramsValid && items.length > 0,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const serverCart = syncQuery.data;

  const calcQuery = useQuery({
    queryKey: ['delivery-calc', country, deliveryType, serverCart?.totalWeight, serverCart?.totalVolume],
    queryFn: () => {
      if (!country || !deliveryType || !serverCart) throw new Error('Delivery calculation is not ready');
      return deliveryApi.calculate({
        country,
        deliveryType,
        totalWeightKg: serverCart.totalWeight,
        totalVolumeM3: serverCart.totalVolume,
      });
    },
    enabled: paramsValid && serverCart !== undefined,
    retry: false,
  });
  const deliveryCost = calcQuery.data?.cost;

  const place = useMutation({
    mutationFn: async () => {
      if (!addressId || !country || !deliveryType) {
        throw new Error('Checkout parameters are missing');
      }
      // Re-sync right before ordering: the local cart is the source of truth
      // and may have changed since the delivery step, and POST /orders builds
      // the order from the SERVER-side cart.
      await cartApi.syncFromLocal(useCartStore.getState().items);
      return ordersApi.create({ addressId, country, deliveryType });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      router.replace('/(tabs)/orders');
      clearCart();
    },
    onError: (error: unknown) => Alert.alert(t('checkout.orderFailed'), getApiErrorMessage(error)),
  });

  if (!paramsValid) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>{t('checkout.invalidSession')}</Text>
        <Text style={styles.errorText}>{t('checkout.restartCheckout')}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => router.replace('/(tabs)/cart')}>
          <Text style={styles.retryBtnText}>{t('checkout.backToCart')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (items.length === 0 && !place.isPending && !place.isSuccess) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>{t('cart.empty')}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => router.replace('/(tabs)/cart')}>
          <Text style={styles.retryBtnText}>{t('checkout.backToCart')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (syncQuery.isError) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>{t('checkout.syncFailed')}</Text>
        <Text style={styles.errorText}>{t('checkout.checkConnection')}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => syncQuery.refetch()}>
          <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const subtotal = serverCart?.subtotal ?? total();
  const grandTotal = typeof deliveryCost === 'number' ? subtotal + deliveryCost : null;

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.sectionTitle}>{t('checkout.orderSummary')}</Text>
        {items.map((item) => (
          <View key={item.id} style={styles.row}>
            <Text style={styles.itemName} numberOfLines={1}>{item.product.name}</Text>
            <Text style={styles.itemQty}>×{item.quantity}</Text>
            <Text style={styles.itemPrice}>{formatPrice(item.product.price * item.quantity)}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.totalLabel}>{t('checkout.subtotal')}</Text>
          <Text style={styles.totalValue}>{formatPrice(subtotal)}</Text>
        </View>

        <Text style={styles.sectionTitle}>{t('checkout.delivery')}</Text>
        <View style={styles.deliveryBox}>
          <View style={styles.row}>
            <Text style={styles.totalLabel}>{t('checkout.destination')}</Text>
            <Text style={styles.totalValue}>{country ? t(`countries.${country}`) : '—'}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.totalLabel}>{t('checkout.method')}</Text>
            <Text style={styles.totalValue}>
              {deliveryType ? t(`checkout.deliveryTypes.${deliveryType.toLowerCase()}`) : '—'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.totalLabel}>{t('checkout.deliveryCost')}</Text>
            <View style={styles.costCell}>
              {calcQuery.isFetching ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : calcQuery.isError ? (
                <TouchableOpacity onPress={() => calcQuery.refetch()}>
                  <Text style={styles.retryLink}>{t('common.retry')}</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.totalValue}>
                  {typeof deliveryCost === 'number' ? formatPrice(deliveryCost) : '—'}
                </Text>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.row}>
          <Text style={styles.totalLabel}>{t('cart.total')}</Text>
          <Text style={styles.grandTotal}>
            {grandTotal !== null ? formatPrice(grandTotal) : formatPrice(subtotal)}
          </Text>
        </View>
        {grandTotal === null && (
          <Text style={styles.totalHint}>{t('checkout.deliveryTbd')}</Text>
        )}
        <TouchableOpacity
          style={[styles.placeBtn, place.isPending && styles.btnDisabled]}
          onPress={() => place.mutate()}
          disabled={place.isPending || items.length === 0}
        >
          {place.isPending
            ? <ActivityIndicator color={COLORS.obsidian} />
            : <Text style={styles.placeBtnText}>{t('checkout.placeOrder')}</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 8 },
  errorTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.gray800, textAlign: 'center' },
  errorText: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.gray600, textAlign: 'center' },
  retryBtn: {
    marginTop: 8, backgroundColor: COLORS.primary, borderRadius: RADIUS.input,
    paddingVertical: 12, paddingHorizontal: 24,
  },
  retryBtnText: { color: COLORS.obsidian, fontSize: 15, fontFamily: FONTS.serifBold },
  scroll: { padding: 16, gap: 10 },
  sectionTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.gray800, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemName: { flex: 1, fontSize: 14, fontFamily: FONTS.serif, color: COLORS.gray800 },
  itemQty: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.gray600, minWidth: 40 },
  itemPrice: { fontSize: 14, fontFamily: FONTS.serifSemiBold, color: COLORS.gray800 },
  divider: { height: 1, backgroundColor: COLORS.gray200, marginVertical: 4 },
  totalLabel: { flex: 1, fontSize: 15, fontFamily: FONTS.serif, color: COLORS.gray600 },
  totalValue: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.gray800 },
  totalHint: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.gray600 },
  deliveryBox: { backgroundColor: COLORS.white, borderRadius: RADIUS.card, padding: 14, gap: 10 },
  costCell: { minHeight: 20, justifyContent: 'center', alignItems: 'flex-end' },
  retryLink: { fontSize: 14, color: COLORS.primary, fontFamily: FONTS.serifBold },
  footer: { padding: 16, gap: 12, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.gray200 },
  grandTotal: { fontSize: 22, fontFamily: FONTS.serifBold, color: COLORS.primary },
  placeBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.button, padding: 16, alignItems: 'center' },
  btnDisabled: { opacity: 0.6 },
  placeBtnText: { color: COLORS.obsidian, fontSize: 16, fontFamily: FONTS.serifBold },
});
