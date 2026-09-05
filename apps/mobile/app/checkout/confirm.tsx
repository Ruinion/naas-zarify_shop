import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { cartApi, deliveryApi, ordersApi } from '@/lib/api';
import { getUserErrorMessage } from '@/lib/errors';
import { useCartStore } from '@/store/cart';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import { lineTotal } from '@/lib/pricing';
import type { Country, DeliveryType } from '@/types';

const COUNTRIES: readonly Country[] = ['RU', 'BY', 'TR'];
const DELIVERY_TYPES: readonly DeliveryType[] = ['TRUCK', 'RAILWAY', 'AIR'];

const MIN_TOUCH_TARGET = 44;
// The text-only Retry link is a 14pt label; 12pt slop on every side lifts it
// to the 44pt touch-target minimum without inflating the row visually.
const RETRY_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };
const HINT_LINE_HEIGHT = 16;

function isCountry(value: unknown): value is Country {
  return typeof value === 'string' && (COUNTRIES as readonly string[]).includes(value);
}

function isDeliveryType(value: unknown): value is DeliveryType {
  return typeof value === 'string' && (DELIVERY_TYPES as readonly string[]).includes(value);
}

/**
 * Raised when the route params are gone by the time Place Order is tapped.
 * The message is already translated, so the Alert shows it verbatim instead
 * of the generic API-failure text.
 */
class CheckoutParamsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CheckoutParamsError';
  }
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
      // Internal guard only — a calc failure renders the Retry link, never this text.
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
        throw new CheckoutParamsError(t('checkout.missingData'));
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
    onError: (error: unknown) => {
      const body =
        error instanceof CheckoutParamsError
          ? error.message
          : getUserErrorMessage(error, t('common.genericError'));
      Alert.alert(t('checkout.orderFailed'), body);
    },
  });

  if (!paramsValid) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>{t('checkout.invalidSession')}</Text>
        <Text style={styles.errorText}>{t('checkout.restartCheckout')}</Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={() => router.replace('/(tabs)/cart')}
          accessibilityRole="button"
        >
          <Text style={styles.retryBtnText}>{t('checkout.backToCart')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (items.length === 0 && !place.isPending && !place.isSuccess) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>{t('cart.empty')}</Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={() => router.replace('/(tabs)/cart')}
          accessibilityRole="button"
        >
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
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={() => syncQuery.refetch()}
          accessibilityRole="button"
        >
          <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const subtotal = serverCart?.subtotal ?? total();
  const grandTotal = typeof deliveryCost === 'number' ? subtotal + deliveryCost : null;
  const placeDisabled = place.isPending || items.length === 0;

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.sectionTitle}>{t('checkout.orderSummary')}</Text>
        {/* Both sections live in the same card so their label edges line up
            and they read as one component, not two. */}
        <View style={styles.card}>
          {items.map((item) => (
            <View key={item.id} style={styles.row}>
              <Text style={styles.itemName} numberOfLines={1}>{item.product.name}</Text>
              <Text style={styles.itemQty} numberOfLines={1}>×{item.quantity}</Text>
              <Text style={styles.itemPrice} numberOfLines={1}>
                {/* Server-priced line when the cart synced (authoritative);
                    otherwise the same tier rule applied locally. */}
                {formatPrice(
                  serverCart?.items.find((line) => line.product.id === item.product.id)?.total ??
                    lineTotal(item.product, item.quantity),
                )}
              </Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.totalLabel}>{t('checkout.subtotal')}</Text>
            <Text style={styles.totalValue} numberOfLines={1}>{formatPrice(subtotal)}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>{t('checkout.delivery')}</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.totalLabel}>{t('checkout.destination')}</Text>
            <Text style={styles.totalValue} numberOfLines={1}>
              {country ? t(`countries.${country}`) : '—'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.totalLabel}>{t('checkout.method')}</Text>
            <Text style={styles.totalValue} numberOfLines={1}>
              {deliveryType ? t(`checkout.deliveryTypes.${deliveryType.toLowerCase()}`) : '—'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.totalLabel}>{t('checkout.deliveryCost')}</Text>
            <View style={styles.costCell}>
              {calcQuery.isFetching ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : calcQuery.isError ? (
                <TouchableOpacity
                  onPress={() => calcQuery.refetch()}
                  hitSlop={RETRY_HIT_SLOP}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.retry')}
                >
                  <Text style={styles.retryLink}>{t('common.retry')}</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.totalValue} numberOfLines={1}>
                  {typeof deliveryCost === 'number' ? formatPrice(deliveryCost) : '—'}
                </Text>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.footerRow}>
          <Text style={styles.totalLabel}>{t('cart.total')}</Text>
          <Text style={styles.grandTotal} numberOfLines={1}>
            {grandTotal !== null ? formatPrice(grandTotal) : formatPrice(subtotal)}
          </Text>
        </View>
        {/* Always mounted: the footer keeps one height whether or not the
            delivery cost has arrived, so the Place Order button never jumps. */}
        <Text style={styles.totalHint} numberOfLines={2}>
          {grandTotal === null ? t('checkout.deliveryTbd') : ''}
        </Text>
        <TouchableOpacity
          style={[styles.placeBtn, place.isPending && styles.btnDisabled]}
          onPress={() => place.mutate()}
          disabled={placeDisabled}
          accessibilityRole="button"
          accessibilityLabel={t('checkout.placeOrder')}
          accessibilityState={{ disabled: placeDisabled, busy: place.isPending }}
        >
          {place.isPending
            ? <ActivityIndicator color={COLORS.ink} />
            : <Text style={styles.placeBtnText}>{t('checkout.placeOrder')}</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  centered: {
    flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 8,
    backgroundColor: COLORS.surfaceDeep,
  },
  errorTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream, textAlign: 'center' },
  errorText: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim, textAlign: 'center' },
  retryBtn: {
    marginTop: 8, backgroundColor: COLORS.primary, borderRadius: RADIUS.input,
    paddingVertical: 12, paddingHorizontal: 24,
    minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignItems: 'center',
  },
  retryBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
  scroll: { padding: 16, gap: 10 },
  sectionTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream, marginTop: 8 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemName: { flex: 1, fontSize: 14, fontFamily: FONTS.serif, color: COLORS.cream },
  itemQty: {
    fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim,
    minWidth: 48, textAlign: 'right',
  },
  itemPrice: { fontSize: 14, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.cream, flexShrink: 1 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 4 },
  totalLabel: { flex: 1, fontSize: 15, fontFamily: FONTS.serif, color: COLORS.creamDim },
  totalValue: {
    fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.cream,
    flexShrink: 1, textAlign: 'right',
  },
  totalHint: {
    fontSize: 12, lineHeight: HINT_LINE_HEIGHT, minHeight: HINT_LINE_HEIGHT,
    fontFamily: FONTS.serif, color: COLORS.creamDim,
  },
  costCell: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignItems: 'flex-end' },
  retryLink: { fontSize: 14, color: COLORS.primaryLight, fontFamily: FONTS.serifBold },
  footer: {
    padding: 16, gap: 12,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  // 15pt label beside a 22pt total: baseline alignment keeps both on one line.
  footerRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  grandTotal: { fontSize: 22, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.primaryLight, flexShrink: 1 },
  placeBtn: {
    backgroundColor: COLORS.primary, borderRadius: RADIUS.button, padding: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  placeBtnText: { color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold },
});
