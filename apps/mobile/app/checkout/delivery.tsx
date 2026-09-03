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
import { formatPrice } from '@/lib/formatters';
import type { Country, DeliveryType } from '@/types';

const COUNTRIES: readonly Country[] = ['RU', 'BY', 'TR'];
const DELIVERY_TYPES: readonly DeliveryType[] = ['TRUCK', 'RAILWAY', 'AIR'];

// The footer summary row is always mounted at a fixed height so the Continue
// button never shifts under the finger when a method is picked, the cost
// loads, or the calculation fails. 28pt row + 8pt slop on both sides lifts the
// inline Retry link to the 44pt touch-target minimum without growing the row.
const SUMMARY_ROW_HEIGHT = 28;
const RETRY_HIT_SLOP = { top: 8, bottom: 8, left: 12, right: 12 };

function isCountry(value: unknown): value is Country {
  return typeof value === 'string' && (COUNTRIES as readonly string[]).includes(value);
}

export default function DeliveryScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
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
    queryKey: ['checkout', 'cart-sync'],
    queryFn: () => cartApi.syncFromLocal(useCartStore.getState().items),
    enabled: paramsValid && itemCount > 0,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const cart = syncQuery.data;

  const tariffsQuery = useQuery({
    queryKey: ['delivery-tariffs'],
    queryFn: deliveryApi.tariffs,
    enabled: paramsValid,
  });
  const tariffs = tariffsQuery.data ?? [];

  // Only offer delivery types that actually have a tariff for the destination.
  const availableTypes = DELIVERY_TYPES.filter((type) =>
    tariffs.some((t) => t.country === country && t.deliveryType === type)
  );

  const calcQuery = useQuery({
    queryKey: ['delivery-calc', country, selectedType, cart?.totalWeight, cart?.totalVolume],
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

  const handleNext = () => {
    if (!paramsValid || !selectedType || !canContinue) return;
    router.push({
      pathname: '/checkout/confirm',
      params: { addressId, country, deliveryType: selectedType },
    });
  };

  const renderSummaryValue = () => {
    if (selectedType === null) return <Text style={styles.summaryPlaceholder}>—</Text>;
    if (calcQuery.isFetching) return <ActivityIndicator size="small" color={COLORS.primary} />;
    if (calcQuery.isSuccess) {
      return <Text style={styles.summaryValue}>{formatPrice(calcQuery.data.cost)}</Text>;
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
        <View style={styles.cargoBox}>
          <Text style={styles.cargoTitle}>{t('checkout.shipment')}</Text>
          <Text style={styles.cargoLine}>
            {t('checkout.shipmentLine', {
              count: cart?.itemCount ?? 0,
              weight: cart?.totalWeight ?? 0,
              volume: cart?.totalVolume ?? 0,
            })}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>{t('checkout.deliveryMethod')}</Text>
        {availableTypes.length === 0 ? (
          <Text style={styles.emptyText}>{t('checkout.noDeliveryOptions')}</Text>
        ) : (
          availableTypes.map((type) => {
            const tariff = tariffs.find((t) => t.country === country && t.deliveryType === type);
            const isSelected = selectedType === type;
            return (
              <TouchableOpacity
                key={type}
                style={[styles.card, isSelected && styles.cardSelected]}
                onPress={() => setSelectedType(type)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <View style={[styles.radio, isSelected && styles.radioSelected]}>
                  {isSelected && <View style={styles.radioDot} />}
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.tariffName}>{t(`checkout.deliveryTypes.${type.toLowerCase()}`)}</Text>
                  {tariff ? (
                    <Text style={styles.tariffRates}>
                      {t('checkout.tariffRates', {
                        kg: formatPrice(tariff.ratePerKg),
                        m3: formatPrice(tariff.ratePerM3),
                      })}
                      {tariff.fixedFee > 0
                        ? t('checkout.tariffFee', { fee: formatPrice(tariff.fixedFee) })
                        : ''}
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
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
        >
          <Text
            style={[styles.nextBtnText, !canContinue && styles.nextBtnTextDisabled]}
            numberOfLines={1}
          >
            {t('checkout.continueToConfirm')}
          </Text>
          <Ionicons
            name="arrow-forward"
            size={18}
            color={canContinue ? COLORS.ink : COLORS.textMuted}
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
    backgroundColor: COLORS.primary, borderRadius: RADIUS.input,
    paddingVertical: 12, paddingHorizontal: 24,
  },
  retryBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
  scroll: { padding: 16, gap: 10 },
  cargoBox: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.card, padding: 14, gap: 4,
    borderWidth: 1, borderColor: COLORS.border,
  },
  cargoTitle: { fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.primaryLight },
  cargoLine: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.cream },
  sectionTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream, marginTop: 8 },
  emptyText: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim },
  // Same border width in both states so selecting a card never reflows the
  // list; only the color flips from hairline to gold.
  card: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.card, padding: 14,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderWidth: 2, borderColor: COLORS.border,
  },
  cardSelected: { borderColor: COLORS.primary },
  radio: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 2,
    borderColor: COLORS.borderStrong, alignItems: 'center', justifyContent: 'center',
  },
  radioSelected: { borderColor: COLORS.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.primary },
  cardBody: { flex: 1 },
  tariffName: { fontSize: 15, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },
  tariffRates: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim, marginTop: 2 },
  footer: {
    padding: 16, gap: 12, backgroundColor: COLORS.surface,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  summary: {
    minHeight: SUMMARY_ROW_HEIGHT, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center',
  },
  summaryLabel: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.creamDim },
  summaryValue: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.primaryLight },
  summaryPlaceholder: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.textMuted },
  summaryError: { flex: 1, marginRight: 8, fontSize: 14, fontFamily: FONTS.serif, color: COLORS.error },
  retryLinkBtn: { minHeight: SUMMARY_ROW_HEIGHT, justifyContent: 'center' },
  retryLink: { fontSize: 14, color: COLORS.primaryLight, fontFamily: FONTS.serifBold },
  nextBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.primary, borderRadius: RADIUS.button, padding: 16,
  },
  nextBtnDisabled: { backgroundColor: COLORS.surfaceElevated },
  nextBtnText: { flexShrink: 1, color: COLORS.ink, fontSize: 16, fontFamily: FONTS.serifBold },
  nextBtnTextDisabled: { color: COLORS.textMuted },
});
