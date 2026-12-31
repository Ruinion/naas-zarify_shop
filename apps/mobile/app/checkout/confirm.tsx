import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert,
  type StyleProp, type TextStyle,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { addressApi, cartApi, deliveryApi, ordersApi } from '@/lib/api';
import { checkoutErrorKey, getUserErrorMessage } from '@/lib/errors';
import { useCartStore } from '@/store/cart';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { queryKeys } from '@/lib/queryKeys';
import { isolateLTR, leading } from '@/lib/rtl';
import { useCatalogPrice, usePrice } from '@/lib/usePrice';
import { lineTotal, roundMoney } from '@/lib/pricing';
import { DELIVERY_META, transitDaysLabel } from '@/lib/delivery';
import { formatCityLine, formatStreetLine } from '@/lib/address';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import type { Address, Country, DeliveryType } from '@/types';

const COUNTRIES: readonly Country[] = ['RU', 'BY', 'TR'];
const DELIVERY_TYPES: readonly DeliveryType[] = ['TRUCK', 'RAILWAY', 'AIR'];

const MIN_TOUCH_TARGET = 44;
// The text-only Retry link is a 14pt label; 14pt slop on every side lifts it
// to the 44pt touch-target minimum without inflating the row visually.
const RETRY_HIT_SLOP = { top: 14, bottom: 14, left: 14, right: 14 };
const CTA_HEIGHT = 54;
// Prototype checkout: 64pt product thumbnails, 52pt icon tiles, 8pt bands.
const THUMB_SIZE = 64;
const TILE_SIZE = 52;
const SECTION_BAND_HEIGHT = 8;

function isCountry(value: unknown): value is Country {
  return typeof value === 'string' && (COUNTRIES as readonly string[]).includes(value);
}

function isDeliveryType(value: unknown): value is DeliveryType {
  return typeof value === 'string' && (DELIVERY_TYPES as readonly string[]).includes(value);
}

/** Weight to one decimal and volume to three — the precision the prototype shows. */
function formatKg(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : '—';
}

function formatM3(value: number): string {
  return Number.isFinite(value) ? value.toFixed(3) : '—';
}

interface AddressSummary {
  title: string;
  subtitle: string;
}

/**
 * Title / subtitle for the chosen address card. Falls back to the destination
 * country alone when the address list has not arrived (or the id is gone), so
 * the confirm step never shows an empty card.
 */
function describeAddress(
  t: TFunction,
  address: Address | undefined,
  fallbackCountry: string,
): AddressSummary {
  if (!address) return { title: fallbackCountry, subtitle: '' };
  const streetLine = formatStreetLine(t, address);
  const cityLine = formatCityLine(t, address);
  if (address.label) {
    return { title: address.label, subtitle: [streetLine, cityLine].filter(Boolean).join('\n') };
  }
  if (streetLine) return { title: streetLine, subtitle: cityLine };
  return { title: cityLine, subtitle: '' };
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

function TotalsRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.totalsRow}>
      <Text style={styles.totalsLabel} numberOfLines={2}>{label}</Text>
      <Text style={styles.totalsValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

export default function ConfirmScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // Lines are catalog prices (yuan); delivery and the order total are roubles.
  const price = usePrice();
  const catalogPrice = useCatalogPrice();
  const params = useLocalSearchParams<{ addressId?: string; country?: string; deliveryType?: string }>();
  const addressId =
    typeof params.addressId === 'string' && params.addressId.length > 0 ? params.addressId : null;
  const country = isCountry(params.country) ? params.country : null;
  const deliveryType = isDeliveryType(params.deliveryType) ? params.deliveryType : null;
  const paramsValid = addressId !== null && country !== null && deliveryType !== null;

  const qc = useQueryClient();
  const { items, total, clearCart } = useCartStore();

  // Read-only: the address list is already cached from step 1, so this is a
  // cache hit in the straight-through flow and only a fetch after a cold
  // restart. It feeds the summary card; ordering still goes by addressId.
  const addressesQuery = useQuery({
    queryKey: queryKeys.addresses(),
    queryFn: addressApi.list,
    enabled: paramsValid,
  });
  const address = addressesQuery.data?.find((candidate) => candidate.id === addressId);

  // Fresh server-cart sync on mount (shared key with the delivery step, so a
  // straight-through flow reuses the same cache entry) — gives the authoritative
  // subtotal plus the weight/volume needed to price delivery.
  const syncQuery = useQuery({
    queryKey: queryKeys.cartSync(),
    queryFn: () => cartApi.syncFromLocal(useCartStore.getState().items),
    enabled: paramsValid && items.length > 0,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const serverCart = syncQuery.data;

  // Same key as the delivery step's quote, so a straight-through flow reuses it.
  const calcQuery = useQuery({
    queryKey: queryKeys.deliveryQuote(addressId, serverCart?.totalWeight, serverCart?.totalVolume, serverCart?.items.length),
    queryFn: () => {
      // Internal guard only — a quote failure renders the Retry link, never this text.
      if (!addressId) throw new Error('Delivery quote is not ready');
      return deliveryApi.quote(addressId);
    },
    enabled: paramsValid && serverCart !== undefined,
    retry: false,
  });
  const option = calcQuery.data?.options.find((o) => o.deliveryType === deliveryType && o.available);
  // Order creation prices the cart the same way, so this is the order's cost.
  const deliveryCost = option?.cost ?? undefined;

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
    onSuccess: (order) => {
      qc.invalidateQueries({ queryKey: queryKeys.orders() });
      // Straight to paying the deposit; the buyer can still choose "pay later".
      router.replace({ pathname: '/orders/[id]/pay', params: { id: order.id } });
      clearCart();
    },
    onError: (error: unknown) => {
      const body =
        error instanceof CheckoutParamsError
          ? error.message
          : getUserErrorMessage(error, t(checkoutErrorKey(error, 'common.genericError')));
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
        <Text style={styles.errorText}>{t(checkoutErrorKey(syncQuery.error, 'checkout.checkConnection'))}</Text>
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

  // Line count / units come from the local cart (what the buyer sees on
  // screen); weight and volume only exist on the server view.
  const itemsCount = items.length;
  const unitsCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const kgLabel = serverCart ? formatKg(serverCart.totalWeight) : '—';
  const m3Label = serverCart ? formatM3(serverCart.totalVolume) : '—';
  const subtotal = serverCart?.subtotal ?? total();
  // The goods enter the total as the server's rouble settlement — exactly what
  // the order will charge; without it (no yuan rate yet) no total is promised.
  const goodsRub = serverCart?.settlement?.subtotal ?? null;
  const grandTotal =
    goodsRub !== null && typeof deliveryCost === 'number' ? roundMoney(goodsRub + deliveryCost) : null;
  const isCostLoading = syncQuery.isPending || calcQuery.isFetching;
  const calcFailed = !calcQuery.isFetching && calcQuery.isError;
  // The seller can still price delivery after the fact (see deliveryTbd), so a
  // failed calculation degrades to "Place Order" without an amount rather than
  // blocking the buyer.
  // …but a quote that says this transport cannot reach the address is final:
  // the server would refuse the order.
  const optionUnavailable = calcQuery.isSuccess && !calcQuery.isFetching && option === undefined;
  const canOrder = !isCostLoading && items.length > 0 && !place.isPending && !optionUnavailable;
  const meta = deliveryType ? DELIVERY_META[deliveryType] : undefined;
  const methodLabel = meta ? t(meta.labelKey) : '—';
  const addressSummary = describeAddress(t, address, country ? t(`countries.${country}`) : '—');

  /** Delivery cost cell shared by the method card and the totals row. */
  const renderDeliveryCost = (textStyle: StyleProp<TextStyle>) => {
    if (isCostLoading) return <ActivityIndicator size="small" color={COLORS.primary} />;
    if (calcFailed) {
      return (
        <TouchableOpacity
          onPress={() => calcQuery.refetch()}
          hitSlop={RETRY_HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel={t('common.retry')}
        >
          <Text style={styles.retryLink}>{t('common.retry')}</Text>
        </TouchableOpacity>
      );
    }
    return (
      <Text style={textStyle} numberOfLines={1}>
        {typeof deliveryCost === 'number' ? price(deliveryCost) : '—'}
      </Text>
    );
  };

  const renderFooterButton = () => {
    if (place.isPending) {
      return (
        <View style={styles.placeBtn} accessibilityRole="button" accessibilityState={{ busy: true, disabled: true }}>
          <ActivityIndicator color={COLORS.ink} />
        </View>
      );
    }
    if (!canOrder) {
      return (
        <View style={styles.placeBtnDisabled} accessibilityRole="button" accessibilityState={{ disabled: true }}>
          {isCostLoading ? (
            <ActivityIndicator size="small" color={COLORS.creamDim} />
          ) : (
            <Text style={styles.placeBtnTextDisabled} numberOfLines={1}>{t('co.chooseFirst')}</Text>
          )}
        </View>
      );
    }
    const label = grandTotal !== null
      ? t('co.pay', { total: price(grandTotal) })
      : t('checkout.placeOrder');
    return (
      <TouchableOpacity
        style={styles.placeBtn}
        onPress={() => place.mutate()}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Text style={styles.placeBtnText} numberOfLines={1}>{label}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Shipment header: one-line summary + thumbnail strip with ×qty pills. */}
        <View style={styles.section}>
          <Text style={styles.shipmentLine}>
            {t('b2b.shipmentLine', { items: itemsCount, units: unitsCount, kg: kgLabel, m3: m3Label })}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.thumbStrip}
            contentContainerStyle={styles.thumbRow}
          >
            {items.map((item) => (
              <View key={item.id} style={styles.thumb}>
                <PlaceholderImage
                  uri={
                    item.product.images?.[0] ??
                    serverCart?.items.find((line) => line.product.id === item.product.id)?.product.thumbnailUrl
                  }
                  style={styles.thumbImage}
                />
                <View style={styles.qtyBadge}>
                  <Text style={styles.qtyBadgeText} numberOfLines={1}>
                    {isolateLTR(t('b2b.times', { qty: item.quantity }))}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={styles.band} />

        {/* Chosen address, rendered in the selected-card treatment from step 1. */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('co.address')}</Text>
          <View style={styles.summaryCard}>
            <View style={styles.tile}>
              <Ionicons name="location-outline" size={26} color={COLORS.ink} />
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle} numberOfLines={2}>{addressSummary.title}</Text>
              {addressSummary.subtitle ? (
                <Text style={styles.cardSubtitle} numberOfLines={3}>{addressSummary.subtitle}</Text>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.band} />

        {/* Chosen delivery method with its live server-priced cost. */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('co.deliveryMethod')}</Text>
          <View style={styles.summaryCard}>
            <View style={styles.tile}>
              <Ionicons name={meta?.icon ?? 'cube-outline'} size={26} color={COLORS.ink} />
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle} numberOfLines={1}>{methodLabel}</Text>
              <View style={styles.cardSubtitleRow}>
                {/* The cost beside it is its own element (spinner / retry /
                    amount), so only the estimate-plus-separator is templated. */}
                <Text style={styles.cardSubtitle}>
                  {t('co.estimatedPrefix', {
                    estimate: deliveryType ? t('co.estimated', { days: transitDaysLabel(option, deliveryType) }) : '—',
                  })}
                </Text>
                {renderDeliveryCost(styles.cardSubtitle)}
              </View>
            </View>
          </View>
        </View>

        <View style={styles.band} />

        {/* Line items, priced by the server when the cart synced (authoritative),
            otherwise by the same tier rule applied locally. */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('checkout.orderSummary')}</Text>
          <View style={styles.lines}>
            {items.map((item) => (
              <View key={item.id} style={styles.lineRow}>
                <Text style={styles.lineName} numberOfLines={2}>{item.product.name}</Text>
                <Text style={styles.lineQty} numberOfLines={1}>
                  {isolateLTR(t('b2b.times', { qty: item.quantity }))}
                </Text>
                <Text style={styles.linePrice} numberOfLines={1}>
                  {catalogPrice(
                    serverCart?.items.find((line) => line.product.id === item.product.id)?.total ??
                      lineTotal(item.product, item.quantity),
                  )}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.band} />

        {/* Totals block + agreement, as on the prototype's checkout page. */}
        <View style={styles.section}>
          <View style={styles.totals}>
            <TotalsRow
              label={t('b2b.itemsLine', { items: itemsCount, units: unitsCount })}
              value={goodsRub !== null ? price(goodsRub) : catalogPrice(subtotal)}
            />
            <TotalsRow label={t('b2b.weight')} value={t('b2b.weightValue', { kg: kgLabel })} />
            <TotalsRow label={t('b2b.volume')} value={t('b2b.volumeValue', { m3: m3Label })} />
            <View style={styles.totalsRow}>
              <Text style={styles.totalsLabel} numberOfLines={2}>
                {t('checkout.deliveryMethodLine', { method: methodLabel })}
              </Text>
              <View style={styles.costCell}>{renderDeliveryCost(styles.totalsValue)}</View>
            </View>
            <View style={styles.grandRow}>
              <Text style={styles.grandLabel}>{t('co.toPay')}</Text>
              <Text style={styles.grandValue} numberOfLines={1}>
                {grandTotal !== null ? price(grandTotal) : goodsRub !== null ? price(goodsRub) : catalogPrice(subtotal)}
              </Text>
            </View>
            {calcFailed ? (
              <Text style={styles.totalsHint}>{t('checkout.deliveryTbd')}</Text>
            ) : null}
          </View>
          {/* Placing the order accepts the agency agreement (offer, clause 1.2). */}
          <Text style={styles.agree}>
            {t('co.agree1')}{' '}
            <Text
              style={styles.agreeLink}
              accessibilityRole="link"
              onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'offer' } })}
            >
              {t('co.agree2')}
            </Text>
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {renderFooterButton()}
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
    marginTop: 8, backgroundColor: COLORS.primary, borderRadius: RADIUS.button,
    paddingVertical: 12, paddingHorizontal: 24,
    minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignItems: 'center',
  },
  retryBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
  // Sections carry their own 16pt inset so the 8pt separator bands run
  // edge to edge, exactly like the prototype's checkout page.
  scroll: { paddingBottom: 16 },
  section: { paddingHorizontal: 16, paddingVertical: 16, gap: 12 },
  band: { height: SECTION_BAND_HEIGHT, backgroundColor: COLORS.surface },
  sectionTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  shipmentLine: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim },
  // The strip cancels the section inset and re-adds it as content padding, so
  // a long cart scrolls edge to edge instead of clipping at the 16pt gutter.
  thumbStrip: { marginHorizontal: -16 },
  thumbRow: { gap: 10, paddingHorizontal: 16 },
  thumb: {
    width: THUMB_SIZE, height: THUMB_SIZE, borderRadius: RADIUS.card, overflow: 'hidden',
    backgroundColor: COLORS.surfaceElevated,
  },
  thumbImage: { width: THUMB_SIZE, height: THUMB_SIZE },
  // Quantity pill drawn over the thumbnail: a dark overlay on the image itself.
  qtyBadge: {
    position: 'absolute', bottom: 4, right: 4,
    paddingHorizontal: 6, paddingVertical: 1, borderRadius: RADIUS.pill,
    backgroundColor: COLORS.overlay,
  },
  qtyBadgeText: {
    fontSize: 11, fontFamily: FONTS.serifSemiBold, fontVariant: ['tabular-nums'], color: COLORS.white,
  },
  // Selected-state card (gold hairline over the app-wide translucent gold
  // wash) reused for the chosen address and method, with a gold icon tile in
  // place of the radio.
  summaryCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 13, paddingHorizontal: 14,
    borderRadius: RADIUS.card, borderWidth: 1, borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryTint,
  },
  tile: {
    width: TILE_SIZE, height: TILE_SIZE, borderRadius: RADIUS.card,
    backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center',
  },
  cardBody: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: 17, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  cardSubtitle: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim },
  cardSubtitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  lines: { gap: 2 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  lineName: { flex: 1, fontSize: 14, fontFamily: FONTS.serif, color: COLORS.cream },
  lineQty: {
    fontSize: 14, fontFamily: FONTS.serif, fontVariant: ['tabular-nums'], color: COLORS.creamDim,
    minWidth: 40, textAlign: 'right',
  },
  // Amounts never shrink: the flex-1 label beside them wraps instead.
  linePrice: {
    fontSize: 14, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.cream,
    flexShrink: 0, textAlign: 'right',
  },
  totals: {},
  totalsRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    paddingVertical: 8,
  },
  totalsLabel: { flex: 1, fontSize: 15, fontFamily: FONTS.serif, color: COLORS.cream },
  totalsValue: {
    fontSize: 15, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.cream,
    flexShrink: 0, textAlign: 'right',
  },
  costCell: { minHeight: 24, justifyContent: 'center', alignItems: 'flex-end' },
  // 22pt label beside a 22pt total: baseline alignment keeps both on one line.
  grandRow: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12,
    marginTop: 4, paddingTop: 14, paddingBottom: 4,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  grandLabel: { fontSize: 22, fontFamily: FONTS.serifBold, color: COLORS.cream, flexShrink: 1 },
  grandValue: {
    fontSize: 22, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.primaryLight,
    // The amount keeps its width; the label beside it wraps instead.
    flexShrink: 0, textAlign: 'right',
  },
  totalsHint: { fontSize: 12, lineHeight: leading(12, 16), fontFamily: FONTS.serif, color: COLORS.creamDim },
  retryLink: { fontSize: 14, color: COLORS.primaryLight, fontFamily: FONTS.serifBold },
  agree: { fontSize: 13, lineHeight: leading(13, 19), fontFamily: FONTS.serif, color: COLORS.creamDim },
  agreeLink: { color: COLORS.primaryLight },
  footer: {
    paddingHorizontal: 14, paddingTop: 12,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  placeBtn: {
    height: CTA_HEIGHT, paddingHorizontal: 16,
    backgroundColor: COLORS.primary, borderRadius: RADIUS.button,
    alignItems: 'center', justifyContent: 'center',
  },
  placeBtnText: { color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold },
  placeBtnDisabled: {
    height: CTA_HEIGHT, paddingHorizontal: 16,
    backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.button,
    alignItems: 'center', justifyContent: 'center',
  },
  placeBtnTextDisabled: { color: COLORS.creamDim, fontSize: 16, fontFamily: FONTS.serifBold },
});
