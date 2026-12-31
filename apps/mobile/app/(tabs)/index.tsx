import { useEffect, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ordersApi, productsApi } from '@/lib/api';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { resolveAppLanguage } from '@/lib/language';
import { queryKeys } from '@/lib/queryKeys';
import { normalizeSearchQuery } from '@/lib/search';
import { useCartStore } from '@/store/cart';
import { CURRENCY_FLAGS, currencySymbol, useCurrencyStore } from '@/store/currency';
import { useFavoritesStore } from '@/store/favorites';
import { useNotificationsStore } from '@/store/notifications';
import { useSearchStore } from '@/store/search';
import { useAuthStore } from '@/store/auth';
import { openProtectedRoute, requireAuthentication } from '@/lib/authGate';
import { ContactButton } from '@/components/ContactButton';
import { HomeBanners } from '@/components/HomeBanners';
import { SocialNetworks } from '@/components/SocialNetworks';
import { ProductCard } from '@/components/ProductCard';
import { CurrencySheet, LANGUAGE_META, LanguageSheet } from '@/components/SelectorSheets';
import { ProductCardSkeleton } from '@/components/Skeleton';
import { SortPills } from '@/components/SortPills';
import { useToast } from '@/components/Toast';
import type { Product, SortOption } from '@/types';

type IoniconName = keyof typeof Ionicons.glyphMap;

const SEARCH_DEBOUNCE_MS = 400;
const FEED_LIMIT = 20;
const SKELETON_ROWS: null[] = Array(6).fill(null);

// Search field is a fixed 50pt pill so the recent-searches overlay can be
// anchored under it deterministically (block top padding + field + 4pt gap).
const SEARCH_HEIGHT = 50;
const SEARCH_BLOCK_TOP = 12;
const RECENT_PANEL_TOP = SEARCH_BLOCK_TOP + SEARCH_HEIGHT + 4;

// Selector pills are 28pt tall; the slop lifts them to the 44pt minimum.
const PILL_HIT_SLOP = { top: 8, bottom: 8, left: 4, right: 4 };
// 16–18pt glyph buttons (clear, remove-recent) reach 44pt with 14pt slop.
const ICON_HIT_SLOP = { top: 14, bottom: 14, left: 14, right: 14 };
// 12pt text links ("Clear All") need 16pt of slop to reach 44pt.
const TEXT_HIT_SLOP = { top: 16, bottom: 16, left: 16, right: 16 };

// The round brand mark at the top start of the tab (no wordmark, no greeting),
// the same in every language, like the storefront's Home tab.
const BRAND_MARK = require('../../assets/logo.png');
const BRAND_MARK_SIZE = 40;

export default function HomeScreen() {
  const { t, i18n } = useTranslation();
  // Drives both the language pill and the catalog cache segment.
  const language = resolveAppLanguage(i18n.language);
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [focused, setFocused] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [sort, setSort] = useState<SortOption>('newest');
  const addItem = useCartStore((s) => s.addItem);
  const favoritesCount = useFavoritesStore((s) => s.items.length);
  const orderBadge = useNotificationsStore((s) => s.orderBadge);
  const currencyCode = useCurrencyStore((s) => s.code);
  const { recent, addRecent, removeRecent, clearAll } = useSearchStore();
  const { toast, showToast } = useToast();
  const queryClient = useQueryClient();
  const isAuthed = useAuthStore((s) => s.status === 'authenticated');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: orders, refetch: refetchOrders } = useQuery({
    queryKey: queryKeys.orders(),
    queryFn: ordersApi.list,
    retry: false,
    enabled: isAuthed,
  });

  // The input keeps whatever the user typed; the query itself runs on the
  // normalized form, so " Кроссовки " and "Кроссовки" share one cache entry
  // and stray spaces can never produce an empty result.
  const normalizedSearch = normalizeSearchQuery(debouncedSearch);
  // Results mode switches on the raw text so the header reflows immediately;
  // placeholderData keeps the previous grid until the debounced query lands.
  const isSearching = normalizeSearchQuery(search).length > 0;

  // Sort applies to search results only; the "Freshest" feed is always newest.
  const feedSort: SortOption = normalizedSearch ? sort : 'newest';

  const feedQuery = {
    search: normalizedSearch || undefined,
    sort: feedSort,
    limit: FEED_LIMIT,
  };

  const { data, isLoading, refetch } = useQuery({
    queryKey: queryKeys.catalog.products(language, feedQuery),
    queryFn: () => productsApi.list(feedQuery),
    placeholderData: (prev) => prev,
  });

  const products: Product[] = data?.products ?? [];
  const showSkeleton = isLoading && products.length === 0;
  // One FlatList for both states: the header (with the search input) must
  // stay mounted across the skeleton → data swap or the field loses focus.
  const rows: Array<Product | null> = showSkeleton ? SKELETON_ROWS : products;

  const ordersCount = orders?.length ?? 0;

  const handleQuickAdd = async (product: Product) => {
    if (!(await requireAuthentication('/(tabs)'))) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addItem(product);
    showToast(t('product.addedToCart'));
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      refetch(),
      ...(isAuthed ? [refetchOrders()] : []),
      queryClient.invalidateQueries({ queryKey: queryKeys.catalog.banners(language) }),
    ]);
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

  const showRecent = focused && search === '' && recent.length > 0;

  const header = (
    <View>
      {/* Brand mark + selector pills + bell */}
      <View style={styles.topRow}>
        <Image
          source={BRAND_MARK}
          style={styles.brandMark}
          accessibilityRole="image"
          accessibilityLabel="Naas-Zarify"
        />
        <View style={styles.topActions}>
          <SelectorPill
            flag={CURRENCY_FLAGS[currencyCode] ?? ''}
            label={currencyCode}
            suffix={currencySymbol(currencyCode)}
            a11yLabel={t('sheet.currency')}
            onPress={() => setCurrencyOpen(true)}
          />
          <SelectorPill
            flag={LANGUAGE_META[language].flag}
            label={language.toUpperCase()}
            a11yLabel={t('sheet.language')}
            onPress={() => setLanguageOpen(true)}
          />
          <TouchableOpacity
            style={styles.bell}
            onPress={() => void openProtectedRoute('/orders')}
            hitSlop={ICON_HIT_SLOP}
            accessibilityRole="button"
            accessibilityLabel={
              orderBadge > 0
                ? t('a11y.labelValue', { label: t('homeQuick.orders'), value: orderBadge })
                : t('homeQuick.orders')
            }
          >
            <Ionicons
              name={orderBadge > 0 ? 'notifications' : 'notifications-outline'}
              size={24}
              color={orderBadge > 0 ? COLORS.primaryLight : COLORS.cream}
            />
            {orderBadge > 0 ? <View style={styles.bellDot} /> : null}
          </TouchableOpacity>
        </View>
      </View>

      {/* Search pill — the recent-searches panel overlays whatever sits
          below instead of pushing it down, so focusing never reflows. */}
      <View style={styles.searchBlock}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={20} color={COLORS.creamDim} />
          <TextInput
            style={styles.searchInput}
            placeholder={t('home.search')}
            placeholderTextColor={COLORS.creamDim}
            accessibilityLabel={t('home.search')}
            value={search}
            onChangeText={setSearch}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
            autoCorrect={false}
          />
          {search.length > 0 ? (
            <TouchableOpacity
              onPress={() => setSearch('')}
              hitSlop={ICON_HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel={t('home.clearSearch')}
            >
              <Ionicons name="close-circle" size={18} color={COLORS.creamDim} />
            </TouchableOpacity>
          ) : null}
        </View>

        {showRecent ? (
          <View style={styles.recentPanel}>
            <View style={styles.recentHeader}>
              <Text style={styles.recentTitle}>{t('home.recentSearches')}</Text>
              <TouchableOpacity onPress={clearAll} hitSlop={TEXT_HIT_SLOP} accessibilityRole="button">
                <Text style={styles.clearAll}>{t('home.clearHistory')}</Text>
              </TouchableOpacity>
            </View>
            {recent.map((term) => (
              <TouchableOpacity
                key={term}
                style={styles.recentItem}
                onPress={() => handleRecentSelect(term)}
              >
                <Ionicons name="time-outline" size={16} color={COLORS.textMuted} />
                <Text style={styles.recentTerm} numberOfLines={1}>
                  {term}
                </Text>
                <TouchableOpacity
                  onPress={() => removeRecent(term)}
                  hitSlop={ICON_HIT_SLOP}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.delete')}
                >
                  <Ionicons name="close" size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </View>

      {isSearching ? (
        <>
          <SortPills value={sort} onChange={setSort} />
          <View style={[styles.sectionRow, styles.resultsRow]}>
            <Text style={styles.resultsLabel}>{t('catalog.results')}</Text>
          </View>
        </>
      ) : (
        <>
          <HomeBanners language={language} />
          <SocialNetworks />

          {/* Quick tiles: Categories · Favorites · Orders */}
          <View style={styles.tilesRow}>
            <QuickTile
              icon="grid-outline"
              label={t('homeQuick.categories')}
              onPress={() => router.push('/(tabs)/catalog')}
            />
            <QuickTile
              icon="heart-outline"
              label={t('homeQuick.favorites')}
              count={favoritesCount}
              onPress={() => router.push('/(tabs)/favorites')}
            />
            <QuickTile
              icon="cube-outline"
              label={t('homeQuick.orders')}
              count={isAuthed ? ordersCount : undefined}
              highlight={isAuthed && orderBadge > 0}
              onPress={() => void openProtectedRoute('/orders')}
            />
          </View>

          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>{t('homeQuick.freshest')}</Text>
            <Ionicons name="grid" size={16} color={COLORS.primaryLight} />
          </View>
        </>
      )}
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <FlatList
        style={styles.grid}
        data={rows}
        keyExtractor={(item, index) => (item ? item.id : `skeleton-${index}`)}
        numColumns={2}
        ListHeaderComponent={header}
        // Lifts the header (and its recent-searches overlay) above the cells.
        ListHeaderComponentStyle={styles.headerLayer}
        contentContainerStyle={[styles.list, rows.length === 0 && styles.listEmpty]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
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
            <Ionicons name="search-outline" size={44} color={COLORS.textMuted} />
            <Text style={styles.emptyText}>{t('home.noProducts')}</Text>
            <Text style={styles.emptyHint}>{t('home.tryDifferentSearch')}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.cardWrap}>
            {item ? (
              <ProductCard
                product={item}
                variant="home"
                onPress={() => router.push(`/product/${item.id}`)}
                onQuickAdd={() => handleQuickAdd(item)}
              />
            ) : (
              <ProductCardSkeleton />
            )}
          </View>
        )}
      />

      {/* Off while typing a search: it would float over the recent-searches panel. */}
      {focused ? null : <ContactButton />}

      <LanguageSheet visible={languageOpen} onClose={() => setLanguageOpen(false)} />
      <CurrencySheet visible={currencyOpen} onClose={() => setCurrencyOpen(false)} />

      {toast}
    </View>
  );
}

interface SelectorPillProps {
  flag: string;
  label: string;
  /** Currency symbol, muted, after the code. */
  suffix?: string;
  a11yLabel: string;
  onPress: () => void;
}

/** Web-header parity pill: flag + code inside a gold-tinted hairline. */
function SelectorPill({ flag, label, suffix, a11yLabel, onPress }: SelectorPillProps) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={PILL_HIT_SLOP}
      style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
      accessibilityRole="button"
      accessibilityLabel={t('a11y.labelValue', { label: a11yLabel, value: label })}
    >
      {flag ? <Text style={styles.pillFlag}>{flag}</Text> : null}
      <Text style={styles.pillLabel}>{label}</Text>
      {suffix ? <Text style={styles.pillSuffix}>{suffix}</Text> : null}
    </Pressable>
  );
}

interface QuickTileProps {
  icon: IoniconName;
  label: string;
  /** Shown top-right; omitted for tiles without a count (Categories). */
  count?: number;
  /** Gold count: unseen order updates arrived by push. */
  highlight?: boolean;
  onPress: () => void;
}

function QuickTile({ icon, label, count, highlight, onPress }: QuickTileProps) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
      accessibilityRole="button"
      accessibilityLabel={
        count === undefined ? label : t('a11y.labelValue', { label, value: count })
      }
    >
      <Ionicons name={icon} size={22} color={COLORS.cream} />
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
      {count !== undefined ? (
        <Text style={[styles.tileCount, highlight && styles.tileCountHighlight]}>{count}</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 40 },

  // Brand row
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  brandMark: {
    width: BRAND_MARK_SIZE,
    height: BRAND_MARK_SIZE,
    borderRadius: BRAND_MARK_SIZE / 2,
    borderWidth: 1,
    borderColor: COLORS.primaryTintBorder,
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 0 },
  bell: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  bellDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
    borderWidth: 1.5,
    borderColor: COLORS.surfaceDeep,
  },

  // Selector pills (currency / language)
  pill: {
    height: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.primaryTintBorder,
  },
  pillPressed: { backgroundColor: COLORS.primaryTint },
  pillFlag: { fontSize: 13 },
  pillLabel: { fontSize: 12, fontFamily: FONTS.serifMedium, color: COLORS.cream },
  pillSuffix: { fontSize: 12, fontFamily: FONTS.serif, color: COLORS.creamDim },

  // Search
  searchBlock: {
    paddingHorizontal: 14,
    paddingTop: SEARCH_BLOCK_TOP,
    paddingBottom: 8,
    zIndex: 20,
  },
  searchWrap: {
    height: SEARCH_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 14,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    fontSize: 16,
    fontFamily: FONTS.serif,
    color: COLORS.cream,
  },

  // Recent searches — anchored under the search pill inside the header.
  recentPanel: {
    position: 'absolute',
    top: RECENT_PANEL_TOP,
    left: 14,
    right: 14,
    zIndex: 20,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: COLORS.black,
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  recentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
  },
  recentTitle: { fontSize: 12, fontFamily: FONTS.serifSemiBold, color: COLORS.creamDim },
  clearAll: { fontSize: 12, color: COLORS.primaryLight, fontFamily: FONTS.serifSemiBold },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  recentTerm: { flex: 1, fontSize: 14, fontFamily: FONTS.serif, color: COLORS.cream },

  // Quick tiles
  tilesRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 4,
  },
  tile: {
    flex: 1,
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: COLORS.surfaceElevated,
  },
  tilePressed: { opacity: 0.8 },
  tileLabel: { fontSize: 13, fontFamily: FONTS.serifMedium, color: COLORS.cream },
  tileCount: {
    position: 'absolute',
    top: 14,
    right: 14,
    fontSize: 15,
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    color: COLORS.creamDim,
  },
  tileCountHighlight: { color: COLORS.primaryLight },

  // Section heading / results label
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  sectionTitle: { fontSize: 17, fontFamily: FONTS.serifBold, color: COLORS.cream },
  resultsLabel: { fontSize: 13, fontFamily: FONTS.serifMedium, color: COLORS.creamDim },
  // Sits right under the sort pills, which carry their own bottom padding.
  resultsRow: { paddingTop: 4 },

  // Product grid — each cell is a 50%-wide wrapper with its own padding, so
  // every card (including a lone card in the last row) gets the same width.
  grid: { flex: 1 },
  headerLayer: { zIndex: 20 },
  // The bottom room keeps the last row clear of the floating «Написать» button.
  list: { paddingHorizontal: 5, paddingBottom: 88 },
  listEmpty: { flexGrow: 1 },
  cardWrap: { width: '50%', padding: 5 },
  emptyText: { fontSize: 16, fontFamily: FONTS.serifSemiBold, color: COLORS.creamDim, marginTop: 6 },
  emptyHint: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim },
});
