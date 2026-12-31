'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { useFavoritesStore } from '@/store/favorites';
import { ProductCard } from '@/components/catalog/ProductCard';
import { ProductGrid } from '@/components/catalog/ProductCardSkeleton';
import { EmptyState } from '@/components/shell/EmptyState';
import { ScreenTitle } from '@/components/shell/ScreenTitle';

/**
 * Favorites tab, like the app's: own big title, then the saved products in
 * the same two-column card grid as Home. Items come from the device store,
 * so the screen renders without a request; the heart on each card drops it
 * out of the grid.
 */
export default function FavoritesPage() {
  const { t } = useI18n();
  const items = useFavoritesStore((s) => s.items);

  return (
    <div className="flex flex-1 flex-col md:mx-auto md:w-full md:max-w-[95rem] md:px-8 md:py-8">
      <ScreenTitle>{t('shell.favoritesTitle')}</ScreenTitle>
      {items.length === 0 ? (
        <EmptyState
          icon="heart-outline"
          title={t('shell.favoritesEmptyTitle')}
          hint={t('shell.favoritesEmptyHint')}
          action={
            <Link href="/catalog" className="t-strong inline-flex h-11 items-center rounded-xl bg-primary px-6 text-[15px] text-ink">
              {t('shell.quickCategories')}
            </Link>
          }
        />
      ) : (
        <ProductGrid className="pb-6 pt-2">
          {items.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </ProductGrid>
      )}
    </div>
  );
}
