import { useState } from 'react';
import {
  Image,
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { categoriesApi } from '@/lib/api';
import { categoryGlyph } from '@/lib/categoryIcon';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { contentFontFamily, isolateContent } from '@/lib/contentLang';
import { resolveAppLanguage } from '@/lib/language';
import { queryKeys } from '@/lib/queryKeys';
import { leading, tracking } from '@/lib/rtl';
import { normalizeSearchQuery } from '@/lib/search';
import { Skeleton } from '@/components/Skeleton';
import type { Category } from '@/types';

const TILE_ASPECT = 0.92;
const TILE_RADIUS = 14;
const TILE_ICON_SIZE = 30;
const SKELETON_TILES = 9;
const SKELETON_DATA = Array.from({ length: SKELETON_TILES }, (_, i) => i);

/**
 * Tile mark: the category's own artwork when it has any, otherwise a glyph
 * derived from its id. A failed image load falls back to the same glyph
 * rather than leaving a hole in the grid.
 */
function CategoryMark({ category }: { category: Category }) {
  const [imageFailed, setImageFailed] = useState(false);

  if (category.iconUrl && !imageFailed) {
    return (
      <Image
        source={{ uri: category.iconUrl }}
        style={styles.tileImage}
        onError={() => setImageFailed(true)}
      />
    );
  }
  return (
    <Ionicons
      name={categoryGlyph(category.id)}
      size={TILE_ICON_SIZE}
      color={COLORS.primaryLight}
      style={styles.tileIcon}
    />
  );
}

/**
 * Tile caption. A category the manager has not translated yet comes back in
 * Russian, which is left-to-right text sitting in a Persian grid, so it gets
 * the same isolate and typeface treatment as a product name.
 */
function TileName({ category }: { category: Category }) {
  const font = contentFontFamily(category.nameLang);

  return (
    <Text style={[styles.tileName, font ? { fontFamily: font } : null]} numberOfLines={2}>
      {isolateContent(category.name, category.nameLang)}
    </Text>
  );
}

/**
 * Categories tab, mirroring the prototype's search screen: big title, a soft
 * search pill that opens the results list, and a 3-column grid of category
 * tiles (name top-left, mark bottom-right) that drill into /catalog/[id].
 */
export default function CatalogScreen() {
  const { t, i18n } = useTranslation();
  const language = resolveAppLanguage(i18n.language);
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // staleTime Infinity makes the language segment load-bearing: without it
  // this entry would hold one language's names for the rest of the session.
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.catalog.categories(language),
    queryFn: categoriesApi.list,
    staleTime: Infinity,
  });
  const categories: Category[] = data ?? [];

  const handleSearchSubmit = () => {
    const normalized = normalizeSearchQuery(search);
    if (!normalized) return;
    // Cast: .expo/types typed routes are stale until `expo start` regenerates them.
    router.push({ pathname: '/catalog/list', params: { search: normalized } } as never);
  };

  const openCategory = (category: Category) => {
    router.push({ pathname: '/catalog/[categoryId]', params: { categoryId: category.id } } as never);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  // Title + search scroll with the grid, like the prototype's single page.
  // Passed as an element (not a component) so the TextInput keeps focus
  // across list re-renders.
  const header = (
    <View>
      <View style={[styles.titleRow, { paddingTop: insets.top + 10 }]}>
        <Text style={styles.title}>{t('catalog.title')}</Text>
      </View>
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={20} color={COLORS.creamDim} />
        <TextInput
          style={styles.searchInput}
          placeholder={t('home.search')}
          placeholderTextColor={COLORS.creamDim}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={handleSearchSubmit}
          returnKeyType="search"
          clearButtonMode="while-editing"
          autoCorrect={false}
          accessibilityLabel={t('home.search')}
        />
      </View>
    </View>
  );

  if (isLoading && categories.length === 0) {
    return (
      <View style={styles.container}>
        <FlatList
          data={SKELETON_DATA}
          keyExtractor={(i) => String(i)}
          numColumns={3}
          ListHeaderComponent={header}
          contentContainerStyle={styles.grid}
          keyboardShouldPersistTaps="handled"
          renderItem={() => (
            <View style={styles.cellWrap}>
              <View style={styles.tileSkeleton}>
                <Skeleton height={0} borderRadius={TILE_RADIUS} style={styles.fill} />
              </View>
            </View>
          )}
        />
      </View>
    );
  }

  if (isError && categories.length === 0) {
    return (
      <View style={styles.container}>
        {header}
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
      <FlatList
        data={categories}
        keyExtractor={(item) => item.id}
        numColumns={3}
        ListHeaderComponent={header}
        contentContainerStyle={[styles.grid, categories.length === 0 && styles.gridEmpty]}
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
            <Ionicons name="grid-outline" size={44} color={COLORS.textMuted} />
            <Text style={styles.emptyText}>{t('catalog.empty')}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.cellWrap}>
            <Pressable
              style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
              onPress={() => openCategory(item)}
              accessibilityRole="button"
              accessibilityLabel={item.name}
            >
              <TileName category={item} />
              <CategoryMark category={item} />
            </Pressable>
          </View>
        )}
      />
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
    paddingVertical: 48,
  },

  // Own header row: the tab hides the native header, so the 28pt title sits
  // under the status bar with the same 10pt breathing room as the prototype.
  titleRow: { paddingHorizontal: 16, paddingBottom: 4 },
  title: {
    fontSize: 28,
    lineHeight: leading(28, 34),
    letterSpacing: tracking(-0.5),
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
  },

  // Soft search pill (prototype: --soft box, radius 14, 14/16 padding).
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 50,
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 6,
    paddingHorizontal: 16,
    borderRadius: TILE_RADIUS,
    backgroundColor: COLORS.surfaceElevated,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontSize: 16,
    fontFamily: FONTS.serif,
    color: COLORS.cream,
  },

  // 3-column tile grid: each cell is a third-wide padded wrapper, so tiles
  // keep one width even when the last row is short.
  grid: { paddingHorizontal: 9, paddingTop: 6, paddingBottom: 18 },
  gridEmpty: { flexGrow: 1 },
  cellWrap: { width: '33.333%', padding: 5 },
  tile: {
    aspectRatio: TILE_ASPECT,
    borderRadius: TILE_RADIUS,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    overflow: 'hidden',
  },
  tilePressed: { opacity: 0.8, borderColor: COLORS.borderStrong },
  // Two Persian lines (2 × 21pt) still clear the glyph in the ~104pt tile.
  tileName: {
    fontSize: 13,
    lineHeight: leading(13, 17),
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.cream,
  },
  tileIcon: { position: 'absolute', bottom: 8, right: 8 },
  // Same corner slot as the glyph so a grid mixing artwork and glyphs keeps
  // one rhythm; rounded because the API serves square photos.
  tileImage: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: TILE_ICON_SIZE,
    height: TILE_ICON_SIZE,
    borderRadius: RADIUS.input,
    backgroundColor: COLORS.surfaceElevated,
  },
  tileSkeleton: { aspectRatio: TILE_ASPECT, borderRadius: TILE_RADIUS, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, height: 'auto' },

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
