'use client';

import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { cn } from '@zarify/ui';
import type { SortOption } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { findCatalogLevelName, type CatalogLevel } from '@/lib/catalogTree';
import { normalizeSearchQuery } from '@/lib/search';
import { useCategories } from '@/hooks/useCategories';
import { useProducts } from '@/hooks/useProducts';
import { FiltersSheet } from '@/components/catalog/FiltersSheet';
import { ProductCard } from '@/components/catalog/ProductCard';
import { ProductCardSkeleton, ProductGrid } from '@/components/catalog/ProductCardSkeleton';
import { CatalogText } from '@/components/i18n/CatalogText';
import { EmptyState } from '@/components/shell/EmptyState';
import { IonIcon } from '@/components/shell/IonIcon';
import { SortPills } from '@/components/shell/SortPills';
import { StackHeader } from '@/components/shell/StackHeader';

const PAGE_SIZE = 40;
const SKELETON_CARDS = Array.from({ length: 6 }, (_, i) => i);

/**
 * Product results, like the app's catalog/list: a 2-column card grid for one
 * of a search query, a category, a subcategory or a type, with sort pills
 * and the storefront's facet filters in a sheet. The header shows the
 * level's name looked up in the categories tree, or "Results" for search.
 */
function CatalogListScreen() {
  const params = useSearchParams();
  const { t } = useI18n();
  const [sort, setSort] = useState<SortOption>('newest');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedValueIds, setSelectedValueIds] = useState<string[]>([]);

  const search = normalizeSearchQuery(params.get('search') ?? '');
  const level: CatalogLevel = useMemo(
    () => ({
      categoryId: params.get('categoryId') ?? undefined,
      subcategoryId: params.get('subcategoryId') ?? undefined,
      subSubcategoryId: params.get('subSubcategoryId') ?? undefined,
    }),
    [params],
  );
  const isLevel = Boolean(level.categoryId || level.subcategoryId || level.subSubcategoryId);

  const { categories } = useCategories();
  const levelName = findCatalogLevelName(categories, level);
  const title = levelName ? (
    <CatalogText text={levelName.name} textLang={levelName.nameLang} />
  ) : (
    t('shell.results')
  );

  const query = useMemo(
    () => ({
      ...level,
      search: search || undefined,
      sort,
      pageSize: PAGE_SIZE,
      characteristicValueIds: selectedValueIds.length > 0 ? selectedValueIds : undefined,
    }),
    [level, search, sort, selectedValueIds],
  );
  const { products, total, isLoading, isError, hasMore, loadMore, refetch, isLoadingMore } =
    useProducts(query);
  const showSkeleton = isLoading && products.length === 0;
  const filtersActive = selectedValueIds.length > 0;

  return (
    <div className="flex flex-1 flex-col md:mx-auto md:w-full md:max-w-[95rem] md:px-8 md:py-8">
      <StackHeader
        title={title}
        backHref="/catalog"
        right={
          isLevel ? (
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              aria-label={t('shell.filters')}
              className={cn(
                'relative flex h-11 w-11 items-center justify-center',
                filtersActive ? 'text-primary' : 'text-cream',
              )}
            >
              <IonIcon name="options-outline" size={24} />
              {filtersActive ? (
                <span className="absolute end-2 top-2 h-2 w-2 rounded-full bg-primary" />
              ) : null}
            </button>
          ) : null
        }
      />
      <div className="hidden items-center justify-between pb-4 md:flex">
        <h1 className="t-hero text-cream">{title}</h1>
        {isLevel ? (
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className={cn(
              't-label flex h-10 items-center gap-2 rounded-xl border px-4 text-sm',
              filtersActive ? 'border-primary text-primary-light' : 'border-border text-cream',
            )}
          >
            <IonIcon name="options-outline" size={18} />
            {t('shell.filters')}
            {filtersActive ? <span className="t-price text-xs">{selectedValueIds.length}</span> : null}
          </button>
        ) : null}
      </div>

      <SortPills value={sort} onChange={setSort} />

      {showSkeleton ? (
        <ProductGrid>
          {SKELETON_CARDS.map((i) => (
            <ProductCardSkeleton key={i} variant={search ? 'home' : 'compact'} />
          ))}
        </ProductGrid>
      ) : isError && products.length === 0 ? (
        <EmptyState
          icon="alert-circle-outline"
          title={t('shell.error')}
          action={
            <button type="button" onClick={refetch} className="t-strong h-11 rounded-xl bg-primary px-6 text-[15px] text-ink">
              {t('shell.retry')}
            </button>
          }
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon="search-outline"
          title={search ? t('shell.noProducts') : t('shell.catalogEmpty')}
          hint={search ? t('shell.tryDifferentSearch') : undefined}
        />
      ) : (
        <>
          <ProductGrid className="pb-4">
            {products.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                variant={search ? 'home' : 'compact'}
                priority={index < 2}
              />
            ))}
          </ProductGrid>
          {hasMore ? (
            <div className="px-4 pb-6 md:px-0">
              <button
                type="button"
                onClick={loadMore}
                disabled={isLoadingMore}
                className="t-strong h-12 w-full rounded-xl border border-border bg-surface text-[15px] text-cream disabled:opacity-60 md:mx-auto md:block md:w-64"
              >
                {isLoadingMore ? '…' : `${t('shell.loadMore')} · ${products.length}/${total}`}
              </button>
            </div>
          ) : null}
        </>
      )}

      {isLevel ? (
        <FiltersSheet
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          level={level}
          selectedIds={selectedValueIds}
          onApply={setSelectedValueIds}
        />
      ) : null}
    </div>
  );
}

/** The /catalog/list page body; the route's server page adds its metadata. */
export function CatalogList() {
  return (
    <Suspense fallback={null}>
      <CatalogListScreen />
    </Suspense>
  );
}
