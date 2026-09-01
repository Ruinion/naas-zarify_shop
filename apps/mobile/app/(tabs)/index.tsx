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
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { productsApi, categoriesApi } from '@/lib/api';
import { useCartStore } from '@/store/cart';
import { useSearchStore } from '@/store/search';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { formatPrice } from '@/lib/formatters';
import { normalizeSearchQuery } from '@/lib/search';
import { ProductCardSkeleton } from '@/components/Skeleton';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import { useToast } from '@/components/Toast';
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
  const { toast, showToast } = useToast();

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

  // The input keeps whatever the user typed; the query itself runs on the
  // normalized form, so " Кроссовки " and "Кроссовки" share one cache entry
  // and stray spaces can never produce an empty result.
  const normalizedSearch = normalizeSearchQuery(debouncedSearch);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['products', normalizedSearch, activeCategory, sort],
    queryFn: () =>
      productsApi.list({
        search: normalizedSearch || undefined,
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
    showToast(t('product.addedToCart'));
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const handleSearchSubmit = () => {
    const normalized = normalizeSearchQuery(search);
    if (normalized) addRecent(normalized);
    setFocused(false);
  };

  const handleRecentSelect = (term: string) => {
    setSearch(term);
    addRecent(term);
    setFocused(false);
  };

  const SORT_OPTIONS: {
    key: SortOption;
    label: string;
    a11yLabel: string;
    icon?: 'arrow-up' | 'arrow-down';
  }[] = [
    { key: 'newest', label: t('home.sortNewest'), a11yLabel: t('home.sortNewest') },
    { key: 'price_asc', label: t('home.sortPriceLow'), a11yLabel: t('home.sortPriceLowA11y'), icon: 'arrow-up' },
    { key: 'price_desc', label: t('home.sortPriceHigh'), a11yLabel: t('home.sortPriceHighA11y'), icon: 'arrow-down' },
  ];

  const showRecent = focused && search === '' && recent.length > 0;

  return (
    <View style={styles.container}>
      {/* Search bar */}
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={COLORS.gray400} />
        <TextInput
          style={styles.searchInput}
          placeholder={t('home.search')}
          placeholderTextColor={COLORS.gray400}
          value={search}
          onChangeText={setSearch}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={handleSearchSubmit}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>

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
              <Ionicons name="time-outline" size={16} color={COLORS.gray400} />
              <Text style={styles.recentTerm} numberOfLines={1}>
                {term}
              </Text>
              <TouchableOpacity
                onPress={() => removeRecent(term)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={16} color={COLORS.gray400} />
              </TouchableOpacity>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Category chips — flexGrow: 0 keeps the horizontal rows at their
          natural height; without it they absorb the free vertical space and
          the chips stretch whenever the product grid below is short/empty. */}
      <ScrollView
        horizontal
        style={styles.chipsRow}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsContainer}
        keyboardShouldPersistTaps="handled"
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
        style={styles.sortRow}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.sortContainer}
        keyboardShouldPersistTaps="handled"
      >
        {SORT_OPTIONS.map((opt) => {
          const active = sort === opt.key;
          return (
            <TouchableOpacity
              key={opt.key}
              style={[styles.sortPill, active && styles.sortPillActive]}
              onPress={() => setSort(opt.key)}
              accessibilityRole="button"
              accessibilityLabel={opt.a11yLabel}
              accessibilityState={{ selected: active }}
            >
              {opt.icon && (
                <Ionicons
                  name={opt.icon}
                  size={12}
                  color={active ? COLORS.obsidian : COLORS.gray600}
                />
              )}
              <Text style={[styles.sortText, active && styles.sortTextActive]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Product grid */}
      {isLoading && products.length === 0 ? (
        <FlatList
          style={styles.grid}
          data={Array(6).fill(null)}
          keyExtractor={(_, i) => String(i)}
          numColumns={2}
          contentContainerStyle={styles.list}
          renderItem={() => (
            <View style={styles.cardWrap}>
              <ProductCardSkeleton />
            </View>
          )}
        />
      ) : (
        <FlatList
          style={styles.grid}
          data={products}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={[styles.list, products.length === 0 && styles.listEmpty]}
          keyboardShouldPersistTaps="handled"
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
              <Ionicons name="search-outline" size={44} color={COLORS.gray400} />
              <Text style={styles.emptyText}>{t('home.noProducts')}</Text>
              <Text style={styles.emptyHint}>{t('home.tryDifferentSearch')}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.cardWrap}>
              <ProductCard
                product={item}
                onPress={() => router.push(`/product/${item.id}`)}
                onAddToCart={() => handleAddToCart(item)}
              />
            </View>
          )}
        />
      )}

      {toast}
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
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85}>
      <PlaceholderImage uri={product.images?.[0]} style={styles.cardImage} />
      <View style={styles.cardBody}>
        {/* Fixed two-line title block: cards keep one height whether the
            name wraps or not, so grid rows never jump. */}
        <Text style={styles.cardName} numberOfLines={2}>
          {product.name}
        </Text>
        <Text style={styles.cardPrice} numberOfLines={1}>
          {formatPrice(Number(product.price || 0))}
        </Text>
        <TouchableOpacity
          style={[styles.addBtn, !inStock && styles.addBtnDisabled]}
          onPress={onAddToCart}
          disabled={!inStock}
          activeOpacity={0.7}
        >
          {inStock ? (
            <Ionicons name="add" size={20} color={COLORS.obsidian} />
          ) : (
            <Text style={styles.addBtnDisabledText} numberOfLines={1}>
              {t('product.outOfStock')}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.gray100 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 6 },

  // Search
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginTop: 12,
    paddingHorizontal: 12,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 15,
    fontFamily: FONTS.serif,
    color: COLORS.gray800,
  },

  // Recent searches
  recentPanel: {
    marginHorizontal: 12,
    marginTop: 4,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: COLORS.black,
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
  recentTitle: { fontSize: 12, fontFamily: FONTS.serifSemiBold, color: COLORS.gray600 },
  clearAll: { fontSize: 12, color: COLORS.primaryDark, fontFamily: FONTS.serifSemiBold },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray200,
  },
  recentTerm: { flex: 1, fontSize: 14, fontFamily: FONTS.serif, color: COLORS.gray800 },

  // Category chips
  chipsRow: { flexGrow: 0 },
  chipsContainer: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 2,
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    height: 34,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.gray200,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, color: COLORS.gray600, fontFamily: FONTS.serifMedium },
  chipTextActive: { color: COLORS.obsidian, fontFamily: FONTS.serifSemiBold },

  // Sort pills
  sortRow: { flexGrow: 0 },
  sortContainer: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 6,
    alignItems: 'center',
  },
  sortPill: {
    height: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.gray200,
  },
  sortPillActive: { backgroundColor: COLORS.primaryDark },
  sortText: { fontSize: 12, color: COLORS.gray600, fontFamily: FONTS.serifMedium },
  sortTextActive: { color: COLORS.obsidian, fontFamily: FONTS.serifSemiBold },

  // Product grid — each cell is a 50%-wide wrapper with its own padding, so
  // every card (including a lone card in the last row) gets the same width.
  grid: { flex: 1 },
  list: { padding: 6, paddingBottom: 24 },
  listEmpty: { flexGrow: 1 },
  cardWrap: { width: '50%', padding: 6 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.card,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: COLORS.black,
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  cardImage: { width: '100%', aspectRatio: 1 },
  cardBody: { padding: 10, gap: 6 },
  cardName: {
    fontSize: 13,
    lineHeight: 18,
    height: 36,
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.gray800,
  },
  cardPrice: { fontSize: 15, fontFamily: FONTS.serifBold, color: COLORS.primaryDark },
  addBtn: {
    height: 36,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnDisabled: { backgroundColor: COLORS.gray200 },
  addBtnDisabledText: { color: COLORS.gray600, fontSize: 12, fontFamily: FONTS.serifSemiBold },
  emptyText: { fontSize: 16, fontFamily: FONTS.serifSemiBold, color: COLORS.gray600, marginTop: 6 },
  emptyHint: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.gray400 },
});
