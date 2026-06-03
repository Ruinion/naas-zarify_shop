import { useState, useEffect } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { productsApi, reviewsApi } from '@/lib/api';
import { useCartStore } from '@/store/cart';
import { COLORS, FONTS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import { ImageGallery } from '@/components/ImageGallery';
import { QuantitySelector } from '@/components/QuantitySelector';
import { ProductDetailSkeleton } from '@/components/Skeleton';
import { StarPicker } from '@/components/StarPicker';
import type { Review } from '@/types';

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const addItem = useCartStore((s) => s.addItem);

  const { data: product, isLoading, isError } = useQuery({
    queryKey: ['product', id],
    queryFn: () => productsApi.get(id),
    enabled: !!id,
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ['reviews', id],
    queryFn: () => reviewsApi.list(id),
    enabled: !!id,
  });

  const minQty = product?.minOrderQty ?? 1;
  const [quantity, setQuantity] = useState(minQty);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  useEffect(() => {
    if (product) {
      navigation.setOptions({ title: product.name });
      setQuantity(product.minOrderQty ?? 1);
    }
  }, [product, navigation]);

  const submitReview = useMutation({
    mutationFn: () =>
      reviewsApi.create(id, { rating: reviewRating, comment: reviewText }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reviews', id] });
      queryClient.invalidateQueries({ queryKey: ['product', id] });
      setShowReviewForm(false);
      setReviewRating(5);
      setReviewText('');
      Alert.alert('', t('product.reviewSuccess'));
    },
    onError: () => Alert.alert('Error', t('common.error')),
  });

  if (isLoading) return <ProductDetailSkeleton />;

  if (isError || !product) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{t('common.error')}</Text>
      </View>
    );
  }

  const inStock = product.stock > 0;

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
              {inStock
                ? `${t('product.inStock')} (${product.stock})`
                : t('product.outOfStock')}
            </Text>
          </View>

          <View style={styles.ratingRow}>
            <Text style={styles.stars}>
              {'★'.repeat(Math.round(product.rating))}
              {'☆'.repeat(5 - Math.round(product.rating))}
            </Text>
            <Text style={styles.reviewCount}>({product.reviewCount})</Text>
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

          {/* ── Reviews ── */}
          <View style={styles.reviewsHeader}>
            <Text style={styles.sectionTitle}>{t('product.reviews')}</Text>
            <TouchableOpacity onPress={() => setShowReviewForm((v) => !v)}>
              <Text style={styles.writeReviewBtn}>{t('product.writeReview')}</Text>
            </TouchableOpacity>
          </View>

          {showReviewForm && (
            <View style={styles.reviewForm}>
              <StarPicker value={reviewRating} onChange={setReviewRating} />
              <TextInput
                style={styles.reviewInput}
                placeholder={t('product.reviewPlaceholder')}
                value={reviewText}
                onChangeText={setReviewText}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  submitReview.isPending && styles.submitBtnDisabled,
                ]}
                onPress={() => {
                  if (!reviewText.trim()) return;
                  submitReview.mutate();
                }}
                disabled={submitReview.isPending}
              >
                <Text style={styles.submitBtnText}>
                  {submitReview.isPending
                    ? t('common.loading')
                    : t('product.submitReview')}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {reviews.length === 0 ? (
            <Text style={styles.noReviews}>{t('product.noReviews')}</Text>
          ) : (
            reviews.map((review) => <ReviewCard key={review.id} review={review} />)
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.footerTop}>
          <Text style={styles.qtyLabel}>{t('product.quantity')}</Text>
          <QuantitySelector
            value={quantity}
            onChange={setQuantity}
            min={minQty}
            max={product.stock}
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

function ReviewCard({ review }: { review: Review }) {
  const date = new Date(review.createdAt).toLocaleDateString();
  return (
    <View style={styles.reviewCard}>
      <View style={styles.reviewCardHeader}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {review.userName.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.reviewMeta}>
          <Text style={styles.reviewName}>{review.userName}</Text>
          <Text style={styles.reviewDate}>{date}</Text>
        </View>
        <Text style={styles.reviewStars}>
          {'★'.repeat(review.rating)}
          {'☆'.repeat(5 - review.rating)}
        </Text>
      </View>
      <Text style={styles.reviewComment}>{review.comment}</Text>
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
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stars: { fontSize: 16, color: '#FFB300' },
  reviewCount: { fontSize: 13, color: COLORS.gray600 },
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

  // Reviews header
  reviewsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  writeReviewBtn: { fontSize: 14, color: COLORS.primary, fontWeight: '600' },

  // Write review form
  reviewForm: {
    backgroundColor: COLORS.gray100,
    borderRadius: 12,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  reviewInput: {
    backgroundColor: COLORS.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    padding: 12,
    fontSize: 14,
    minHeight: 80,
    color: COLORS.gray800,
  },
  submitBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: 15 },

  // No reviews
  noReviews: { fontSize: 14, color: COLORS.gray600, fontStyle: 'italic', textAlign: 'center', paddingVertical: 8 },

  // Review card
  reviewCard: {
    borderTopWidth: 1,
    borderTopColor: COLORS.gray200,
    paddingTop: 12,
    gap: 8,
  },
  reviewCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: COLORS.white, fontWeight: 'bold', fontSize: 16 },
  reviewMeta: { flex: 1 },
  reviewName: { fontSize: 14, fontWeight: '600', color: COLORS.gray800 },
  reviewDate: { fontSize: 12, color: COLORS.gray600 },
  reviewStars: { fontSize: 14, color: '#FFB300' },
  reviewComment: { fontSize: 14, color: COLORS.gray600, lineHeight: 20 },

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
