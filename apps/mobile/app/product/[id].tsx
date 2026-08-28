import { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { productsApi } from '@/lib/api';
import { useCartStore } from '@/store/cart';
import { COLORS, FONTS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import { ImageGallery } from '@/components/ImageGallery';
import { QuantitySelector } from '@/components/QuantitySelector';
import { ProductDetailSkeleton } from '@/components/Skeleton';

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const addItem = useCartStore((s) => s.addItem);

  const { data: product, isLoading, isError } = useQuery({
    queryKey: ['product', id],
    queryFn: () => productsApi.get(id),
    enabled: !!id,
  });

  const [quantity, setQuantity] = useState(1);
  const quantityInitializedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!product) return;
    navigation.setOptions({ title: product.name });
    // Initialize quantity once per product id — refetches must not reset it.
    if (quantityInitializedFor.current !== product.id) {
      quantityInitializedFor.current = product.id;
      setQuantity(product.minOrderQty);
    }
  }, [product, navigation]);

  if (isLoading) return <ProductDetailSkeleton />;

  if (isError || !product) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{t('common.error')}</Text>
      </View>
    );
  }

  const inStock = product.inStock;

  const handleAddToCart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addItem(product, quantity);
    Alert.alert('', `${t('product.addToCart')} ✓  (×${quantity})`, [], { cancelable: true });
  };

  return (
    <View style={styles.container}>
      <ScrollView>
        <ImageGallery images={product.images} />

        <View style={styles.body}>
          <Text style={styles.name}>{product.name}</Text>

          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatPrice(product.price)}</Text>
            <Text style={[styles.stockLabel, !inStock && styles.outOfStock]}>
              {inStock ? t('product.inStock') : t('product.outOfStock')}
            </Text>
          </View>

          {product.priceTiers && product.priceTiers.length > 0 && (
            <View style={styles.tiersBox}>
              <Text style={styles.sectionTitle}>{t('product.priceTiers')}</Text>
              <View style={styles.tiersTable}>
                <View style={styles.tierHeader}>
                  <Text style={styles.tierHeaderCell}>{t('product.minQty')}</Text>
                  <Text style={styles.tierHeaderCell}>{t('product.unitPrice')}</Text>
                </View>
                {product.priceTiers.map((tier, i) => (
                  <View key={i} style={[styles.tierRow, i % 2 === 1 && styles.tierRowAlt]}>
                    <Text style={styles.tierCell}>{tier.minQty}+</Text>
                    <Text style={[styles.tierCell, styles.tierPrice]}>
                      {formatPrice(tier.price)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          <Text style={styles.sectionTitle}>{t('product.description')}</Text>
          <Text style={styles.description}>{product.description}</Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.footerTop}>
          <Text style={styles.qtyLabel}>{t('product.quantity')}</Text>
          <QuantitySelector
            value={quantity}
            onChange={setQuantity}
            min={product.minOrderQty}
          />
        </View>
        <TouchableOpacity
          style={[styles.addBtn, !inStock && styles.addBtnDisabled]}
          onPress={handleAddToCart}
          disabled={!inStock}
        >
          <Text style={styles.addBtnText}>
            {inStock
              ? `${t('product.addToCart')} · ${formatPrice(product.price * quantity)}`
              : t('product.outOfStock')}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.white },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  body: { padding: 16, gap: 12 },

  // Product info
  name: { fontSize: 20, fontFamily: FONTS.serifBold, color: COLORS.gray800 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  price: { fontSize: 28, fontFamily: FONTS.serifBold, color: COLORS.primary },
  stockLabel: { fontSize: 13, fontWeight: '600', color: COLORS.success },
  outOfStock: { color: COLORS.error },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: COLORS.gray800, marginTop: 4 },
  description: { fontSize: 14, color: COLORS.gray600, lineHeight: 22 },

  // Price tiers
  tiersBox: { gap: 8 },
  tiersTable: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  tierHeader: { flexDirection: 'row', backgroundColor: COLORS.primary },
  tierHeaderCell: {
    flex: 1,
    padding: 8,
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 13,
    textAlign: 'center',
  },
  tierRow: { flexDirection: 'row', backgroundColor: COLORS.white },
  tierRowAlt: { backgroundColor: COLORS.gray100 },
  tierCell: { flex: 1, padding: 8, fontSize: 14, color: COLORS.gray800, textAlign: 'center' },
  tierPrice: { fontWeight: 'bold', color: COLORS.primary },

  // Footer
  footer: {
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray200,
    backgroundColor: COLORS.white,
  },
  footerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qtyLabel: { fontSize: 15, fontWeight: '600', color: COLORS.gray800 },
  addBtn: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: 'center' },
  addBtnDisabled: { backgroundColor: COLORS.gray400 },
  addBtnText: { color: COLORS.white, fontSize: 16, fontWeight: 'bold' },
  errorText: { fontSize: 16, color: COLORS.error },
});
