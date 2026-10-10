import { useMemo } from 'react';
import { View, Text, FlatList, Pressable, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { categoriesApi } from '@/lib/api';
import { opensTypeList } from '@/lib/catalogTree';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { contentFontFamily, isolateContent } from '@/lib/contentLang';
import { resolveAppLanguage } from '@/lib/language';
import { queryKeys } from '@/lib/queryKeys';
import { directional, leading } from '@/lib/rtl';
import { Skeleton } from '@/components/Skeleton';
import type { Category, ContentLang, Subcategory } from '@/types';

type IoniconName = keyof typeof Ionicons.glyphMap;

const TILE_SIZE = 56;
const TILE_ICON_SIZE = 26;
const SKELETON_ROWS = 6;
const SKELETON_DATA = Array.from({ length: SKELETON_ROWS }, (_, i) => i);

// Decorative tile glyphs cycled by row, like the prototype's SUB_EMOJI strip;
// the leading "all items" row always gets the grid glyph.
const ALL_ITEMS_ICON: IoniconName = 'apps-outline';
const ROW_ICONS: readonly IoniconName[] = [
  'shirt-outline',
  'layers-outline',
  'cube-outline',
  'pricetags-outline',
  'sparkles-outline',
  'ribbon-outline',
];

interface Row {
  id: string;
  label: string;
  /** Language `label` is in, when it comes from the catalogue rather than i18n. */
  labelLang?: ContentLang;
  /** The "all items" row is set in bold, like the prototype. */
  emphasized: boolean;
  /** True when the row opens another level instead of the product list. */
  drillsDown: boolean;
  onPress: () => void;
}

/**
 * A level's name, or the translated "all items" caption. The catalogue ones
 * can arrive in Russian in a Persian session when nobody has translated that
 * level yet, so they need the same isolate and face as a product name; the
 * i18n one carries no marker and is left alone.
 */
function RowLabel({ item }: { item: Row }) {
  const font = contentFontFamily(item.labelLang);

  return (
    <Text
      style={[styles.label, item.emphasized && styles.labelEmphasized, font ? { fontFamily: font } : null]}
      numberOfLines={2}
    >
      {isolateContent(item.label, item.labelLang)}
    </Text>
  );
}

// Ids only, no title: the results screen resolves its header from the
// language-keyed categories cache, so it re-reads after a language switch
// instead of holding the name captured when the row was tapped.
interface ListTarget {
  categoryId?: string;
  subcategoryId?: string;
  subSubcategoryId?: string;
}

// Only defined keys are ever passed: expo-router stringifies params, so an
// explicit `undefined` would reach the list screen as the text "undefined".
// Casts: .expo/types typed routes are stale until `expo start` regenerates them.
function pushList(target: ListTarget) {
  router.push({ pathname: '/catalog/list', params: target } as never);
}

function pushSubcategory(categoryId: string, subcategoryId: string) {
  router.push({ pathname: '/catalog/[categoryId]', params: { categoryId, subcategoryId } } as never);
}

function buildRows(
  category: Category | undefined,
  subcategory: Subcategory | undefined,
  allItemsLabel: string
): Row[] {
  if (!category) return [];

  if (subcategory) {
    const all: Row = {
      id: `all-${subcategory.id}`,
      label: allItemsLabel,
      emphasized: true,
      drillsDown: false,
      onPress: () => pushList({ subcategoryId: subcategory.id }),
    };
    const children = (subcategory.subSubcategories ?? []).map<Row>((leaf) => ({
      id: leaf.id,
      label: leaf.name,
      labelLang: leaf.nameLang,
      emphasized: false,
      drillsDown: false,
      onPress: () => pushList({ subSubcategoryId: leaf.id }),
    }));
    return [all, ...children];
  }

  const all: Row = {
    id: `all-${category.id}`,
    label: allItemsLabel,
    emphasized: true,
    drillsDown: false,
    onPress: () => pushList({ categoryId: category.id }),
  };
  const children = (category.subcategories ?? []).map<Row>((sub) => {
    const drillsDown = opensTypeList(sub);
    return {
      id: sub.id,
      label: sub.name,
      labelLang: sub.nameLang,
      emphasized: false,
      drillsDown,
      onPress: () =>
        drillsDown
          ? pushSubcategory(category.id, sub.id)
          : pushList({ subcategoryId: sub.id }),
    };
  });
  return [all, ...children];
}

function rowIcon(index: number): IoniconName {
  if (index === 0) return ALL_ITEMS_ICON;
  return ROW_ICONS[(index - 1) % ROW_ICONS.length];
}

/**
 * Category drill-down (prototype renderCategory): a plain list of rows with
 * a 56pt tinted icon tile and a 17pt name, the first one being "all items".
 * Without `subcategoryId` it lists a category's subcategories; with it, the
 * same screen lists that subcategory's leaves. Reads the shared 3-level tree
 * from the categories query — no extra request per level.
 */
export default function CategoryScreen() {
  const { categoryId, subcategoryId } = useLocalSearchParams<{
    categoryId: string;
    subcategoryId?: string;
  }>();
  const { t, i18n } = useTranslation();
  const language = resolveAppLanguage(i18n.language);
  const insets = useSafeAreaInsets();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.catalog.categories(language),
    queryFn: categoriesApi.list,
    staleTime: Infinity,
  });

  const category = data?.find((c) => c.id === categoryId);
  const subcategory = subcategoryId
    ? category?.subcategories?.find((s) => s.id === subcategoryId)
    : undefined;
  // The native header takes a plain string, so the isolate is all it can carry
  // — a Russian fallback level name still reads correctly in a Persian stack.
  const level = subcategory ?? category;
  const title = level ? isolateContent(level.name, level.nameLang) : t('catalog.title');
  const allItemsLabel = t('catalog.allItems');

  const rows = useMemo(
    () => buildRows(category, subcategory, allItemsLabel),
    [category, subcategory, allItemsLabel]
  );

  const screenHeader = <Stack.Screen options={{ headerShown: true, title }} />;
  const bottomPad = { paddingBottom: insets.bottom + 16 };

  if (isLoading && !data) {
    return (
      <View style={styles.container}>
        {screenHeader}
        <FlatList
          data={SKELETON_DATA}
          keyExtractor={(i) => String(i)}
          contentContainerStyle={bottomPad}
          renderItem={() => (
            <View style={styles.row}>
              <Skeleton width={TILE_SIZE} height={TILE_SIZE} borderRadius={RADIUS.input} />
              <Skeleton height={18} width="55%" />
            </View>
          )}
        />
      </View>
    );
  }

  if (isError && !data) {
    return (
      <View style={styles.container}>
        {screenHeader}
        <View style={styles.centered}>
          <Ionicons name="alert-circle-outline" size={44} color={COLORS.textMuted} />
          <Text style={styles.emptyText}>{t('common.error')}</Text>
          <Text style={styles.emptyHint}>{t('common.genericError')}</Text>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => refetch()}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
          >
            <Text style={styles.actionBtnText}>{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Stale deep link or a category removed since the tree was cached.
  if (!category || (subcategoryId && !subcategory)) {
    return (
      <View style={styles.container}>
        {screenHeader}
        <View style={styles.centered}>
          <Ionicons name="grid-outline" size={44} color={COLORS.textMuted} />
          <Text style={styles.emptyText}>{t('catalog.empty')}</Text>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => router.back()}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Text style={styles.actionBtnText}>{t('common.back')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {screenHeader}
      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        contentContainerStyle={bottomPad}
        renderItem={({ item, index }) => (
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={item.label}
          >
            {/* Alternating tile tints stand in for the prototype's two pastel
                fills: warm elevated on even rows, neutral surface on odd. */}
            <View style={[styles.tile, index % 2 === 1 && styles.tileAlt]}>
              <Ionicons name={rowIcon(index)} size={TILE_ICON_SIZE} color={COLORS.primaryLight} />
            </View>
            <RowLabel item={item} />
            {item.drillsDown ? (
              <Ionicons name={directional('chevron-forward', 'chevron-back')} size={18} color={COLORS.textMuted} />
            ) : null}
          </Pressable>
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
  },

  // Prototype row: 12/16 padding, 16 gap, hairline underneath.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: TILE_SIZE + 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rowPressed: { backgroundColor: COLORS.surface },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: RADIUS.input,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tileAlt: { backgroundColor: COLORS.surface },
  // Two-line names: the Inter line height grows via leading() in Persian
  // sessions so Vazirmatn's lines never overlap; the row has minHeight
  // (56 + 24 = 80), which still clears two Persian lines (2 × 27 + 24).
  label: {
    flex: 1,
    fontSize: 17,
    lineHeight: leading(17, 22),
    fontFamily: FONTS.serifMedium,
    color: COLORS.cream,
  },
  labelEmphasized: { fontFamily: FONTS.serifBold },

  emptyText: {
    fontSize: 16,
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.creamDim,
    marginTop: 6,
    textAlign: 'center',
  },
  emptyHint: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim, textAlign: 'center' },
  actionBtn: {
    minHeight: 44,
    marginTop: 12,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.button,
  },
  actionBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
});
