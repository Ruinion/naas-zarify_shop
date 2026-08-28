import { useState, useEffect, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ScrollView,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { productsApi, categoriesApi } from '@/lib/api';
import { useCartStore } from '@/store/cart';
import { useSearchStore } from '@/store/search';
import { COLORS, FONTS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import { ProductCardSkeleton } from '@/components/Skeleton';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import type { Product, SortOption } from '@/types';

const SEARCH_DEBOUNCE_MS = 400;

export default function HomeScreen() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [sort, setSort] = useState<SortOption>('newest');
  const [refreshing, setRefreshing] = useState(false);
  const addItem = useCartStore((s) => s.addItem);
  const { recent, addRecent, removeRecent, clearAll } = useSearchStore();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: categoriesData } = useQuery({
    queryKey: ['categories'],
    queryFn: categoriesApi.list,
    staleTime: Infinity,
  });
  const categories = categoriesData ?? [];

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['products', debouncedSearch, activeCategory, sort],
    queryFn: () =>
      productsApi.list({
        search: debouncedSearch,
        categoryId: activeCategory ?? undefined,
        sort,
        limit: 20,
      }),
    placeholderData: (prev) => prev,
  });

  const products: Product[] = data?.products ?? [];

  const handleAddToCart = (product: Product) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addItem(product);
    Alert.alert('', `${t('product.addToCart')} ✓`, [], { cancelable: true });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const handleSearchSubmit = () => {
    if (search.trim()) addRecent(search.trim());
    setFocused(false);
  };

  const handleRecentSelect = (term: string) => {
    setSearch(term);
    addRecent(term);
    setFocused(false);
  };

  const SORT_OPTIONS: { key: SortOption; label: string }[] = [
    { key: 'newest', label: t('home.sortNewest') },
    { key: 'price_asc', label: t('home.sortPriceLow') },
    { key: 'price_desc', label: t('home.sortPriceHigh') },
  ];

  const showRecent = focused && search === '' && recent.length > 0;

  return (
    <View style={styles.container}>
      {/* Search bar */}
      <TextInput
        style={styles.search}
        placeholder={t('home.search')}
        value={search}
        onChangeText={setSearch}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={handleSearchSubmit}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />

      {/* Recent searches panel */}
      {showRecent && (
        <View style={styles.recentPanel}>
          <View style={styles.recentHeader}>
            <Text style={styles.recentTitle}>{t('home.recentSearches')}</Text>
            <TouchableOpacity onPress={clearAll}>
              <Text style={styles.clearAll}>{t('home.clearHistory')}</Text>
            </TouchableOpacity>
          </View>
          {recent.map((term) => (
            <TouchableOpacity
              key={term}
              style={styles.recentItem}
              onPress={() => handleRecentSelect(term)}
            >
              <Text style={styles.recentTerm}>🕒  {term}</Text>
              <TouchableOpacity
                onPress={() => removeRecent(term)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.recentRemove}>✕</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Category chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsContainer}
      >
        <TouchableOpacity
          style={[styles.chip, activeCategory === null && styles.chipActive]}
          onPress={() => setActiveCategory(null)}
        >
          <Text style={[styles.chipText, activeCategory === null && styles.chipTextActive]}>
            {t('home.allCategories')}
          </Text>
        </TouchableOpacity>
        {categories.map((cat) => (
          <TouchableOpacity
            key={cat.id}
            style={[styles.chip, activeCategory === cat.id && styles.chipActive]}
            onPress={() => setActiveCategory(cat.id)}
          >
            <Text style={[styles.chipText, activeCategory === cat.id && styles.chipTextActive]}>
              {cat.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Sort pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.sortContainer}
      >
        {SORT_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.key}
            style={[styles.sortPill, sort === opt.key && styles.sortPillActive]}
            onPress={() => setSort(opt.key)}
          >
            <Text style={[styles.sortText, sort === opt.key && styles.sortTextActive]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Product grid */}
      {isLoading && products.length === 0 ? (
        <FlatList
          data={Array(6).fill(null)}
          keyExtractor={(_, i) => String(i)}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.list}
          renderItem={() => <ProductCardSkeleton />}
        />
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[COLORS.primary]}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.centered}>
              <Text style={styles.emptyText}>{t('home.noProducts')}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={() => router.push(`/product/${item.id}`)}
              onAddToCart={() => handleAddToCart(item)}
            />
          )}
        />
      )}
    </View>
  );
}

interface ProductCardProps {
  product: Product;
  onPress: () => void;
  onAddToCart: () => void;
}

const ProductCard = memo(function ProductCard({ product, onPress, onAddToCart }: ProductCardProps) {
  const { t } = useTranslation();
  const inStock = product.inStock;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8}>
      <PlaceholderImage
        uri={product.images?.[0]}
        style={styles.cardImage}
      />
      <View style={styles.cardBody}>
        <Text style={styles.cardName} numberOfLines={2}>
          {product.name}
        </Text>
        <Text style={styles.cardPrice}>{formatPrice(Number(product.price || 0))}</Text>
        <TouchableOpacity
          style={[styles.addBtn, !inStock && styles.addBtnDisabled]}
          onPress={onAddToCart}
          disabled={!inStock}
        >
          <Text style={styles.addBtnText}>
            {inStock ? '+' : t('product.outOfStock')}
          </Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray100 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Search
  search: {
    margin: 12,
    marginBottom: 0,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },

  // Recent searches
  recentPanel: {
    marginHorizontal: 12,
    marginTop: 4,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  recentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
  },
  recentTitle: { fontSize: 12, fontWeight: '600', color: COLORS.gray600 },
  clearAll: { fontSize: 12, color: COLORS.primary, fontWeight: '600' },
  recentItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray200,
  },
  recentTerm: { fontSize: 14, color: COLORS.gray800 },
  recentRemove: { fontSize: 13, color: COLORS.gray400, paddingHorizontal: 4 },

  // Category chips
  chipsContainer: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, color: COLORS.gray600, fontWeight: '500' },
  chipTextActive: { color: COLORS.white, fontWeight: '600' },

  // Sort pills
  sortContainer: { paddingHorizontal: 12, paddingBottom: 8, gap: 6 },
  sortPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: COLORS.gray200,
  },
  sortPillActive: { backgroundColor: COLORS.primaryDark },
  sortText: { fontSize: 12, color: COLORS.gray600, fontWeight: '500' },
  sortTextActive: { color: COLORS.white, fontWeight: '600' },

  // Product grid
  list: { padding: 8 },
  row: { justifyContent: 'space-between', marginHorizontal: 4 },
  card: {
    flex: 1,
    margin: 4,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  cardImage: { width: '100%', height: 140 },
  cardBody: { padding: 10, gap: 4 },
  cardName: { fontSize: 13, fontFamily: FONTS.serifSemiBold, color: COLORS.gray800 },
  cardPrice: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.primary },
  addBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
    marginTop: 4,
  },
  addBtnDisabled: { backgroundColor: COLORS.gray400 },
  addBtnText: { color: COLORS.white, fontSize: 16, fontWeight: 'bold' },
  emptyText: { fontSize: 16, color: COLORS.gray600 },
});
