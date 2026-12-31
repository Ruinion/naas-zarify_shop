import { useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { categoriesApi, productsApi } from '@/lib/api';
import { requireAuthentication } from '@/lib/authGate';
import { useCartStore } from '@/store/cart';
import { findCatalogLevelName } from '@/lib/catalogTree';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { isolateContent } from '@/lib/contentLang';
import { resolveAppLanguage } from '@/lib/language';
import { queryKeys } from '@/lib/queryKeys';
import { normalizeSearchQuery } from '@/lib/search';
import { ProductCard } from '@/components/ProductCard';
import { ProductCardSkeleton } from '@/components/Skeleton';
import { SortPills } from '@/components/SortPills';
import { useToast } from '@/components/Toast';
import type { Product, SortOption } from '@/types';

const PAGE_SIZE = 40;
const SKELETON_CARDS = 6;
const SKELETON_DATA = Array.from({ length: SKELETON_CARDS }, (_, i) => i);

// A type alias, not an interface: useLocalSearchParams' generic must satisfy
// Record<string, string | string[]>, and only object type literals get the
// implicit index signature that makes that check pass.
type ListParams = {
  search?: string;
  categoryId?: string;
  subcategoryId?: string;
  subSubcategoryId?: string;
};

// Route params can repeat (?a=1&a=2) and then arrive as arrays; a list
// filter only ever wants the first one.
function firstParam(value: string | string[] | undefined): string | undefined {
  const single = Array.isArray(value) ? value[0] : value;
  return single ? single : undefined;
}

/**
 * Product results (prototype renderCatList): a 2-column ProductCard grid for
 * one of a search query, a category, a subcategory or a leaf. The native
 * header shows the level's name looked up in the categories tree, or
 * "Results" for search.
 */
export default function CatalogListScreen() {
  const params = useLocalSearchParams<ListParams>();
  const { t, i18n } = useTranslation();
  const language = resolveAppLanguage(i18n.language);
  const insets = useSafeAreaInsets();
  const [sort, setSort] = useState<SortOption>('newest');
  const [refreshing, setRefreshing] = useState(false);
  const addItem = useCartStore((s) => s.addItem);
  // Stack screen: no tab bar underneath, so the toast only clears the home
  // indicator.
  const { toast, showToast } = useToast(insets.bottom);

  const search = normalizeSearchQuery(firstParam(params.search) ?? '');
  const level = {
    categoryId: firstParam(params.categoryId),
    subcategoryId: firstParam(params.subcategoryId),
    subSubcategoryId: firstParam(params.subSubcategoryId),
  };
  const query = { ...level, search: search || undefined, sort, limit: PAGE_SIZE };
  const isLevel = Boolean(level.categoryId || level.subcategoryId || level.subSubcategoryId);

  // The header name comes from the tree, not from a route param, so a
  // language switch while this screen sits on the stack retitles it. The
  // catalog tab caches the tree forever, so this is a cache hit unless the
  // screen was reached by a cold deep link.
  const { data: categories } = useQuery({
    queryKey: queryKeys.catalog.categories(language),
    queryFn: categoriesApi.list,
    staleTime: Infinity,
    enabled: isLevel,
  });
  // The native header takes a plain string, so the isolate is all it can carry
  // — a level nobody has translated yet arrives in Russian.
  const levelName = findCatalogLevelName(categories, level);
  const title = levelName
    ? isolateContent(levelName.name, levelName.nameLang)
    : t('catalog.results');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.catalog.products(language, query),
    queryFn: () => productsApi.list(query),
    placeholderData: (prev) => prev,
  });

  const products: Product[] = data?.products ?? [];

  const handleQuickAdd = async (product: Product) => {
    if (!(await requireAuthentication('/(tabs)/catalog'))) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addItem(product);
    showToast(t('product.addedToCart'));
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const sortRow = <SortPills value={sort} onChange={setSort} />;

  const listPad = { paddingBottom: insets.bottom + 24 };

  if (isLoading && products.length === 0) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ headerShown: true, title }} />
        {sortRow}
        <FlatList
          style={styles.grid}
          data={SKELETON_DATA}
          keyExtractor={(i) => String(i)}
          numColumns={2}
          contentContainerStyle={[styles.list, listPad]}
          renderItem={() => (
            <View style={styles.cardWrap}>
              {/* Same shape as the card that replaces it (compact inside a category). */}
              <ProductCardSkeleton variant={search ? 'home' : 'compact'} />
            </View>
          )}
        />
      </View>
    );
  }

  if (isError && products.length === 0) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ headerShown: true, title }} />
        <View style={styles.centered}>
          <Ionicons name="alert-circle-outline" size={44} color={COLORS.textMuted} />
          <Text style={styles.emptyText}>{t('common.error')}</Text>
          <Text style={styles.emptyHint}>{t('common.genericError')}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => refetch()}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
          >
            <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: true, title }} />
      {sortRow}
      <FlatList
        style={styles.grid}
        data={products}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerStyle={[styles.list, listPad, products.length === 0 && styles.listEmpty]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
            progressBackgroundColor={COLORS.surface}
          />
        }
        ListEmptyComponent={
          <View style={styles.centered}>
            <Ionicons
              name={search ? 'search-outline' : 'grid-outline'}
              size={44}
              color={COLORS.textMuted}
            />
            <Text style={styles.emptyText}>{search ? t('home.noProducts') : t('catalog.empty')}</Text>
            {search ? <Text style={styles.emptyHint}>{t('home.tryDifferentSearch')}</Text> : null}
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.cardWrap}>
            {/* Inside a category the category line is redundant, so those
                grids use the compact card; search results keep it as context. */}
            <ProductCard
              product={item}
              variant={search ? 'home' : 'compact'}
              onPress={() => router.push(`/product/${item.id}`)}
              onQuickAdd={() => handleQuickAdd(item)}
            />
          </View>
        )}
      />

      {toast}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 24,
  },

  // 2-column grid: half-wide padded cells so a lone card in the last row
  // keeps the same width as the rest. Same 5pt gutters as Home/Favorites so
  // a card is the same size on every grid.
  grid: { flex: 1 },
  list: { paddingHorizontal: 5, paddingTop: 5 },
  listEmpty: { flexGrow: 1 },
  cardWrap: { width: '50%', padding: 5 },

  emptyText: {
    fontSize: 16,
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.creamDim,
    marginTop: 6,
    textAlign: 'center',
  },
  emptyHint: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim, textAlign: 'center' },
  retryBtn: {
    minHeight: 44,
    marginTop: 12,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
  },
  retryBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
});
