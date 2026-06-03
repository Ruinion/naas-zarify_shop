import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { deliveryApi } from '@/lib/api';
import { COLORS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import type { DeliveryTariff } from '@/types';

export default function DeliveryScreen() {
  const { addressId } = useLocalSearchParams<{ addressId: string }>();
  const [selected, setSelected] = useState<string | null>(null);

  const { data: tariffs = [], isLoading } = useQuery({
    queryKey: ['delivery-tariffs'],
    queryFn: deliveryApi.tariffs,
  });

  const selectedTariff = (tariffs as DeliveryTariff[]).find((t) => t.id === selected);

  const handleNext = () => {
    if (!selected) return;
    router.push({ pathname: '/checkout/confirm', params: { addressId, tariffId: selected } });
  };

  if (isLoading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={COLORS.primary} /></View>;
  }

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {(tariffs as DeliveryTariff[]).map((tariff) => (
          <TouchableOpacity
            key={tariff.id}
            style={[styles.card, selected === tariff.id && styles.cardSelected]}
            onPress={() => setSelected(tariff.id)}
          >
            <View style={styles.radio}>
              {selected === tariff.id && <View style={styles.radioDot} />}
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.tariffName}>{tariff.name}</Text>
              <Text style={styles.tariffDays}>~{tariff.estimatedDays} days</Text>
            </View>
            <Text style={styles.tariffPrice}>{formatPrice(tariff.price)}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        {selectedTariff && (
          <View style={styles.summary}>
            <Text style={styles.summaryLabel}>Delivery cost</Text>
            <Text style={styles.summaryValue}>{formatPrice(selectedTariff.price)}</Text>
          </View>
        )}
        <TouchableOpacity
          style={[styles.nextBtn, !selected && styles.nextBtnDisabled]}
          onPress={handleNext}
          disabled={!selected}
        >
          <Text style={styles.nextBtnText}>Continue to Confirm →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16, gap: 10 },
  card: {
    backgroundColor: COLORS.white, borderRadius: 12, padding: 14,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderWidth: 2, borderColor: 'transparent',
  },
  cardSelected: { borderColor: COLORS.primary },
  radio: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 2,
    borderColor: COLORS.primary, alignItems: 'center', justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.primary },
  cardBody: { flex: 1 },
  tariffName: { fontSize: 15, fontWeight: '600', color: COLORS.gray800 },
  tariffDays: { fontSize: 13, color: COLORS.gray600, marginTop: 2 },
  tariffPrice: { fontSize: 16, fontWeight: 'bold', color: COLORS.primary },
  footer: { padding: 16, gap: 12, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.gray200 },
  summary: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { fontSize: 15, color: COLORS.gray600 },
  summaryValue: { fontSize: 15, fontWeight: 'bold', color: COLORS.gray800 },
  nextBtn: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: 'center' },
  nextBtnDisabled: { backgroundColor: COLORS.gray400 },
  nextBtnText: { color: COLORS.white, fontSize: 16, fontWeight: 'bold' },
});
