import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ordersApi } from '@/lib/api';
import { useCartStore } from '@/store/cart';
import { COLORS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';

const PAYMENT_METHODS = [
  { key: 'mock', label: 'Pay on Delivery (Mock)' },
  { key: 'card', label: 'Credit Card (coming soon)' },
] as const;

export default function ConfirmScreen() {
  const { addressId, tariffId } = useLocalSearchParams<{ addressId: string; tariffId: string }>();
  const qc = useQueryClient();
  const { items, total, clearCart } = useCartStore();
  const [paymentMethod, setPaymentMethod] = useState<'mock' | 'card'>('mock');

  const place = useMutation({
    mutationFn: () =>
      ordersApi.create({
        addressId,
        deliveryTariffId: tariffId,
        paymentMethod,
        items: items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
      }),
    onSuccess: () => {
      clearCart();
      qc.invalidateQueries({ queryKey: ['orders'] });
      Alert.alert('Order placed!', 'Your order has been confirmed.', [
        { text: 'View Orders', onPress: () => router.replace('/(tabs)/orders') },
      ]);
    },
    onError: () => Alert.alert('Error', 'Failed to place order. Please try again.'),
  });

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.sectionTitle}>Order Summary</Text>
        {items.map((item) => (
          <View key={item.id} style={styles.row}>
            <Text style={styles.itemName} numberOfLines={1}>{item.product.name}</Text>
            <Text style={styles.itemQty}>×{item.quantity}</Text>
            <Text style={styles.itemPrice}>{formatPrice(item.product.price * item.quantity)}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.totalLabel}>Subtotal</Text>
          <Text style={styles.totalValue}>{formatPrice(total())}</Text>
        </View>

        <Text style={styles.sectionTitle}>Payment Method</Text>
        {PAYMENT_METHODS.map((m) => (
          <TouchableOpacity
            key={m.key}
            style={[styles.card, paymentMethod === m.key && styles.cardSelected]}
            onPress={() => setPaymentMethod(m.key)}
            disabled={m.key === 'card'}
          >
            <View style={styles.radio}>
              {paymentMethod === m.key && <View style={styles.radioDot} />}
            </View>
            <Text style={[styles.payLabel, m.key === 'card' && styles.payLabelDisabled]}>
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.row}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.grandTotal}>{formatPrice(total())}</Text>
        </View>
        <TouchableOpacity
          style={[styles.placeBtn, place.isPending && styles.btnDisabled]}
          onPress={() => place.mutate()}
          disabled={place.isPending || items.length === 0}
        >
          {place.isPending
            ? <ActivityIndicator color={COLORS.white} />
            : <Text style={styles.placeBtnText}>Place Order</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  scroll: { padding: 16, gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: COLORS.gray800, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemName: { flex: 1, fontSize: 14, color: COLORS.gray800 },
  itemQty: { fontSize: 14, color: COLORS.gray600, minWidth: 30 },
  itemPrice: { fontSize: 14, fontWeight: '600', color: COLORS.gray800 },
  divider: { height: 1, backgroundColor: COLORS.gray200, marginVertical: 4 },
  totalLabel: { flex: 1, fontSize: 15, color: COLORS.gray600 },
  totalValue: { fontSize: 15, fontWeight: 'bold', color: COLORS.gray800 },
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
  payLabel: { flex: 1, fontSize: 15, color: COLORS.gray800 },
  payLabelDisabled: { color: COLORS.gray400 },
  footer: { padding: 16, gap: 12, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.gray200 },
  grandTotal: { fontSize: 22, fontWeight: 'bold', color: COLORS.primary },
  placeBtn: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: 'center' },
  btnDisabled: { opacity: 0.6 },
  placeBtnText: { color: COLORS.white, fontSize: 16, fontWeight: 'bold' },
});
