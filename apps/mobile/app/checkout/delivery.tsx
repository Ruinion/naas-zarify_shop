import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { cartApi, deliveryApi } from '@/lib/api';
import { useCartStore } from '@/store/cart';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { queryKeys } from '@/lib/queryKeys';
import { directional, isolateLTR } from '@/lib/rtl';
import { usePrice } from '@/lib/usePrice';
import { DELIVERY_META, DELIVERY_ORDER } from '@/lib/delivery';
import type { Country, DeliveryTariff, DeliveryType, ServerCartView } from '@/types';

const COUNTRIES: readonly Country[] = ['RU', 'BY', 'TR'];

// The footer summary row is always mounted at a fixed height so the Continue
// button never shifts under the finger when a method is picked, the cost
// loads, or the calculation fails. 28pt row + 14pt slop on every side lifts
// the inline Retry link past the 44pt touch-target minimum without growing
// the row.
const SUMMARY_ROW_HEIGHT = 28;
const RETRY_HIT_SLOP = { top: 14, bottom: 14, left: 14, right: 14 };
const CTA_HEIGHT = 52;
// Prototype radio card: 52pt icon tile, 26pt radio ring with a 13pt dot.
const TILE_SIZE = 52;
const RADIO_SIZE = 26;
const RADIO_DOT_SIZE = 13;
const SECTION_BAND_HEIGHT = 8;

function isCountry(value: unknown): value is Country {
  return typeof value === 'string' && (COUNTRIES as readonly string[]).includes(value);
}

/** Weight to one decimal and volume to three — the precision the prototype shows. */
function formatKg(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : '—';
}

function formatM3(value: number): string {
  return Number.isFinite(value) ? value.toFixed(3) : '—';
}

/** Interpolation values for b2b.shipmentLine, read off the synced server cart. */
function shipmentParams(cart: ServerCartView | undefined) {
  const lines = cart?.items ?? [];
  return {
    items: lines.length,
    units: lines.reduce((sum, line) => sum + line.quantity, 0),
    kg: formatKg(cart?.totalWeight ?? 0),
    m3: formatM3(cart?.totalVolume ?? 0),
  };
}

export default function DeliveryScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const price = usePrice();
  const params = useLocalSearchParams<{ addressId?: string; country?: string }>();
  const addressId =
    typeof params.addressId === 'string' && params.addressId.length > 0 ? params.addressId : null;
  const country = isCountry(params.country) ? params.country : null;
  const paramsValid = addressId !== null && country !== null;

  const itemCount = useCartStore((s) => s.items.length);
  const [selectedType, setSelectedType] = useState<DeliveryType | null>(null);

  // Push the local cart up to the server: POST /orders later builds the order
  // from the SERVER cart, and the returned view carries the totalWeight /
  // totalVolume the delivery calculator needs.
  const syncQuery = useQuery({
    queryKey: queryKeys.cartSync(),
    queryFn: () => cartApi.syncFromLocal(useCartStore.getState().items),
    enabled: paramsValid && itemCount > 0,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const cart = syncQuery.data;

  const tariffsQuery = useQuery({
    queryKey: queryKeys.deliveryTariffs(),
    queryFn: deliveryApi.tariffs,
    enabled: paramsValid,
  });
  const tariffs = tariffsQuery.data ?? [];

  // Only offer delivery types that actually have a tariff for the destination,
  // in the prototype's fastest-first order.
  const availableTypes = DELIVERY_ORDER.filter((type) =>
    tariffs.some((tariff) => tariff.country === country && tariff.deliveryType === type)
  );

  const calcQuery = useQuery({
    queryKey: queryKeys.deliveryCalc({
      country,
      deliveryType: selectedType,
      totalWeightKg: cart?.totalWeight,
      totalVolumeM3: cart?.totalVolume,
    }),
    queryFn: () => {
      if (!country || !selectedType || !cart) throw new Error('Delivery calculation is not ready');
      return deliveryApi.calculate({
        country,
        deliveryType: selectedType,
        totalWeightKg: cart.totalWeight,
        totalVolumeM3: cart.totalVolume,
      });
    },
    enabled: paramsValid && selectedType !== null && cart !== undefined,
    retry: false,
  });

  const canContinue = selectedType !== null && calcQuery.isSuccess && !calcQuery.isFetching;
  const calcFailed = selectedType !== null && !calcQuery.isFetching && calcQuery.isError;
  // The settled calculation, if any — only ever for the selected type, since
  // the type is part of the query key.
  const calcResult = calcQuery.isSuccess && !calcQuery.isFetching ? calcQuery.data : undefined;

  const handleNext = () => {
    if (!paramsValid || !selectedType || !canContinue) return;
    router.push({
      pathname: '/checkout/confirm',
      params: { addressId, country, deliveryType: selectedType },
    });
  };

  /** Rate card shown until the server has priced this shipment for the type. */
  const tariffLine = (tariff: DeliveryTariff | undefined): string => {
    if (!tariff) return '—';
    const rates = t('checkout.tariffRates', {
      kg: price(tariff.ratePerKg),
      m3: price(tariff.ratePerM3),
    });
    const fee = tariff.fixedFee > 0 ? t('checkout.tariffFee', { fee: price(tariff.fixedFee) }) : '';
    // The amounts inside both fragments are already bidi-isolated by
    // formatPrice, so the surrounding words (" · … сбор", "کارمزد") follow the
    // paragraph direction and the template decides how the fragments join.
    return t('checkout.tariffLine', { rates, fee });
  };

  const renderSummaryValue = () => {
    if (selectedType === null) return <Text style={styles.summaryPlaceholder}>—</Text>;
    if (calcQuery.isFetching) return <ActivityIndicator size="small" color={COLORS.primary} />;
    if (calcQuery.isSuccess) {
      return <Text style={styles.summaryValue}>{price(calcQuery.data.cost)}</Text>;
    }
    return <Text style={styles.summaryPlaceholder}>—</Text>;
  };

  if (!paramsValid) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>{t('checkout.missingData')}</Text>
        <Text style={styles.errorText}>{t('checkout.pickAddressFirst')}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => router.replace('/checkout/address')}>
          <Text style={styles.retryBtnText}>{t('checkout.chooseAddress')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (itemCount === 0) {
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

  if (tariffsQuery.isError) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>{t('checkout.tariffsFailed')}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => tariffsQuery.refetch()}>
          <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (syncQuery.isPending || tariffsQuery.isPending) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={COLORS.primary} /></View>;
  }

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Shipment summary from the synced server cart — the same numbers
            the calculator is about to price. */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('checkout.shipment')}</Text>
          <Text style={styles.shipmentLine}>{t('b2b.shipmentLine', shipmentParams(cart))}</Text>
        </View>

        <View style={styles.band} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('co.deliveryMethod')}</Text>
          {availableTypes.length === 0 ? (
            <Text style={styles.emptyText}>{t('checkout.noDeliveryOptions')}</Text>
          ) : (
            <View style={styles.cards}>
              {availableTypes.map((type) => {
                const meta = DELIVERY_META[type];
                const tariff = tariffs.find(
                  (candidate) => candidate.country === country && candidate.deliveryType === type
                );
                const isSelected = selectedType === type;
                // Server-priced cost once it lands for the selected method;
                // the per-kg / per-m³ rates for everything else.
                const costLabel =
                  isSelected && calcResult && calcResult.deliveryType === type
                    ? price(calcResult.cost)
                    : tariffLine(tariff);
                return (
                  <TouchableOpacity
                    key={type}
                    style={[styles.card, isSelected && styles.cardSelected]}
                    onPress={() => setSelectedType(type)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected, selected: isSelected }}
                  >
                    <View style={[styles.tile, isSelected && styles.tileSelected]}>
                      <Ionicons
                        name={meta.icon}
                        size={26}
                        color={isSelected ? COLORS.ink : COLORS.primaryLight}
                      />
                    </View>
                    <View style={styles.cardBody}>
                      <Text style={styles.cardTitle} numberOfLines={1}>{t(meta.labelKey)}</Text>
                      {/* Transit estimate and tariff on separate lines: the
                          rates + fee clause is long in ru/tr and was clipping
                          when joined onto one two-line string. */}
                      <Text style={styles.cardSubtitle} numberOfLines={1}>
                        {t('co.estimated', { days: meta.days })}
                      </Text>
                      <Text style={styles.cardRates} numberOfLines={2}>{costLabel}</Text>
                    </View>
                    <View style={[styles.radio, isSelected && styles.radioSelected]}>
                      {isSelected && <View style={styles.radioDot} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.summary}>
          {calcFailed ? (
            <>
              <Text style={styles.summaryError} numberOfLines={2}>
                {t('checkout.calcFailed')}
              </Text>
              <TouchableOpacity
                style={styles.retryLinkBtn}
                onPress={() => calcQuery.refetch()}
                hitSlop={RETRY_HIT_SLOP}
                accessibilityRole="button"
              >
                <Text style={styles.retryLink}>{t('common.retry')}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.summaryLabel}>{t('checkout.deliveryCost')}</Text>
              {renderSummaryValue()}
            </>
          )}
        </View>
        <TouchableOpacity
          style={[styles.nextBtn, !canContinue && styles.nextBtnDisabled]}
          onPress={handleNext}
          disabled={!canContinue}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canContinue }}
        >
          <Text
            style={[styles.nextBtnText, !canContinue && styles.nextBtnTextDisabled]}
            numberOfLines={1}
          >
            {t('checkout.continueToConfirm')}
          </Text>
          <Ionicons
            name={directional('arrow-forward', 'arrow-back')}
            size={18}
            color={canContinue ? COLORS.ink : COLORS.creamDim}
          />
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
    marginTop: 8, minHeight: 44, justifyContent: 'center', alignItems: 'center',
    backgroundColor: COLORS.primary, borderRadius: RADIUS.button,
    paddingVertical: 12, paddingHorizontal: 24,
  },
  retryBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
  // Sections carry their own 16pt inset so the 8pt separator bands run
  // edge to edge, exactly like the prototype's checkout page.
  scroll: { paddingBottom: 24 },
  section: { paddingHorizontal: 16, paddingVertical: 16, gap: 12 },
  band: { height: SECTION_BAND_HEIGHT, backgroundColor: COLORS.surface },
  sectionTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  shipmentLine: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim, marginTop: -4 },
  emptyText: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim },
  cards: { gap: 10 },
  // Same border width in both states so selecting a card never reflows the
  // list; only the color flips from hairline to gold, plus the app-wide
  // translucent gold wash as the fill.
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 13, paddingHorizontal: 14,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.card,
    borderWidth: 1, borderColor: COLORS.border,
  },
  cardSelected: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryTint },
  tile: {
    width: TILE_SIZE, height: TILE_SIZE, borderRadius: RADIUS.card,
    backgroundColor: COLORS.surfaceElevated, alignItems: 'center', justifyContent: 'center',
  },
  tileSelected: { backgroundColor: COLORS.primary },
  cardBody: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: 17, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  cardSubtitle: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim },
  cardRates: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim },
  radio: {
    width: RADIO_SIZE, height: RADIO_SIZE, borderRadius: RADIO_SIZE / 2, borderWidth: 2,
    borderColor: COLORS.borderStrong, alignItems: 'center', justifyContent: 'center',
  },
  radioSelected: { borderColor: COLORS.primary },
  radioDot: {
    width: RADIO_DOT_SIZE, height: RADIO_DOT_SIZE, borderRadius: RADIO_DOT_SIZE / 2,
    backgroundColor: COLORS.primary,
  },
  footer: {
    paddingHorizontal: 14, paddingTop: 12, gap: 12, backgroundColor: COLORS.surface,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  summary: {
    minHeight: SUMMARY_ROW_HEIGHT, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center',
  },
  summaryLabel: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.creamDim },
  summaryValue: {
    fontSize: 15, fontFamily: FONTS.price, fontVariant: ['tabular-nums'], color: COLORS.primaryLight,
  },
  summaryPlaceholder: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.textMuted },
  summaryError: { flex: 1, marginRight: 8, fontSize: 14, fontFamily: FONTS.serif, color: COLORS.error },
  retryLinkBtn: { minHeight: SUMMARY_ROW_HEIGHT, justifyContent: 'center' },
  retryLink: { fontSize: 14, color: COLORS.primaryLight, fontFamily: FONTS.serifBold },
  nextBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    height: CTA_HEIGHT, paddingHorizontal: 16,
    backgroundColor: COLORS.primary, borderRadius: RADIUS.button,
  },
  nextBtnDisabled: { backgroundColor: COLORS.surfaceElevated },
  nextBtnText: { flexShrink: 1, color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold },
  nextBtnTextDisabled: { color: COLORS.creamDim },
});
