import { FlatList, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS } from '@/lib/config';
import { requireAuthentication } from '@/lib/authGate';
import { leading, tracking } from '@/lib/rtl';
import { useCartStore } from '@/store/cart';
import { useFavoritesStore } from '@/store/favorites';
import { ProductCard } from '@/components/ProductCard';
import { useToast } from '@/components/Toast';
import type { Product } from '@/types';

// Prototype title row: 28pt heading padded 10/16/4 under the status bar.
const TITLE_TOP_GAP = 10;
// Empty state: a 60pt outline heart over the title and hint, like the other tabs.
const EMPTY_ICON_SIZE = 60;

/**
 * Favorites tab, mirroring the prototype's renderFav: own big title, then the
 * saved products in the same two-column card grid as Home. Items come from
 * the on-device favorites store (product snapshots), so the screen renders
 * without a network round-trip. The heart on each card toggles the store and
 * the card drops out of the grid; the round gold button quick-adds to cart.
 *
 * The prototype's filter/sort chip row is intentionally absent: the client
 * has no filter facets for saved items yet, so the chips would be inert.
 */
export default function FavoritesScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const items = useFavoritesStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const { toast, showToast } = useToast();

  const handleQuickAdd = async (product: Product) => {
    if (!(await requireAuthentication('/(tabs)/favorites'))) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addItem(product);
    showToast(t('product.addedToCart'));
  };

  return (
    <View style={styles.container}>
      <View style={[styles.titleRow, { paddingTop: insets.top + TITLE_TOP_GAP }]}>
        <Text style={styles.title} accessibilityRole="header">
          {t('favorites.title')}
        </Text>
      </View>

      {items.length === 0 ? (
        <EmptyState title={t('favorites.emptyTitle')} hint={t('favorites.emptyHint')} />
      ) : (
        <FlatList
          style={styles.grid}
          data={items}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <View style={styles.cardWrap}>
              <ProductCard
                product={item}
                onPress={() => router.push(`/product/${item.id}`)}
                onQuickAdd={() => handleQuickAdd(item)}
              />
            </View>
          )}
        />
      )}

      {toast}
    </View>
  );
}

interface EmptyStateProps {
  title: string;
  hint: string;
}

function EmptyState({ title, hint }: EmptyStateProps) {
  return (
    <View style={styles.empty}>
      <Ionicons name="heart-outline" size={EMPTY_ICON_SIZE} color={COLORS.textMuted} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyHint}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },

  // Title
  titleRow: { paddingHorizontal: 16, paddingBottom: 4 },
  title: {
    fontSize: 28,
    lineHeight: leading(28, 34),
    letterSpacing: tracking(-0.5),
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
  },

  // Grid — each cell is a 50%-wide wrapper with its own padding, so every
  // card (including a lone card in the last row) gets the same width. The
  // 5pt cell + 5pt list padding reproduces the prototype's 10pt edge / gap.
  grid: { flex: 1 },
  list: { paddingHorizontal: 5, paddingTop: 6, paddingBottom: 24 },
  cardWrap: { width: '50%', padding: 5 },

  // Empty state
  empty: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 70,
    paddingHorizontal: 30,
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: FONTS.serifMedium,
    color: COLORS.creamDim,
    textAlign: 'center',
  },
  emptyHint: {
    fontSize: 14,
    lineHeight: leading(14, 21),
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textAlign: 'center',
    maxWidth: 230,
  },
});
