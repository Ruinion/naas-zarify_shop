'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { listHref } from '@/lib/catalogTree';
import { normalizeSearchQuery } from '@/lib/search';
import { useCategories } from '@/hooks/useCategories';
import { CategoryTile, CategoryTileSkeleton } from '@/components/catalog/CategoryTile';
import { EmptyState } from '@/components/shell/EmptyState';
import { IonIcon } from '@/components/shell/IonIcon';
import { ScreenTitle } from '@/components/shell/ScreenTitle';

const SKELETON_TILES = Array.from({ length: 9 }, (_, i) => i);

/**
 * The app's Categories tab: big title, a soft search pill that opens the
 * results list, and a 3-column grid of category tiles that drill into
 * /catalog/[categoryId].
 */
export function CategoriesMobile() {
  const { t } = useI18n();
  const router = useRouter();
  const { categories, isLoading, isError, refetch } = useCategories();
  const [search, setSearch] = useState('');

  const submit = () => {
    const normalized = normalizeSearchQuery(search);
    if (!normalized) return;
    router.push(listHref({ search: normalized }));
  };

  return (
    <div className="flex flex-1 flex-col">
      <ScreenTitle>{t('shell.catalogTitle')}</ScreenTitle>

      <form
        className="px-[14px] pb-3 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex h-[50px] items-center gap-3 rounded-[14px] bg-surface-elevated px-4">
          <IonIcon name="search" size={20} className="shrink-0 text-cream-dim" />
          <input
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            placeholder={t('shell.search')}
            aria-label={t('shell.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="t-body min-w-0 flex-1 bg-transparent text-base text-cream outline-none placeholder:text-cream-dim [&::-webkit-search-cancel-button]:hidden"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t('shell.clearSearch')}
              className="-me-2 flex h-11 w-11 shrink-0 items-center justify-center text-cream-dim"
            >
              <IonIcon name="close-circle" size={18} />
            </button>
          ) : null}
        </div>
      </form>

      {isLoading && !categories ? (
        <div className="grid grid-cols-3 gap-2.5 px-[14px] pb-6">
          {SKELETON_TILES.map((i) => (
            <CategoryTileSkeleton key={i} />
          ))}
        </div>
      ) : isError && !categories ? (
        <EmptyState
          icon="alert-circle-outline"
          title={t('shell.error')}
          action={
            <button
              type="button"
              onClick={refetch}
              className="t-strong h-11 rounded-xl bg-primary px-6 text-[15px] text-ink"
            >
              {t('shell.retry')}
            </button>
          }
        />
      ) : (categories?.length ?? 0) === 0 ? (
        <EmptyState icon="grid-outline" title={t('shell.catalogEmpty')} />
      ) : (
        <div className="grid grid-cols-3 gap-2.5 px-[14px] pb-6">
          {categories?.map((category) => (
            <CategoryTile
              key={category.id}
              id={category.id}
              name={category.name}
              nameLang={category.nameLang}
              iconUrl={category.iconUrl}
              href={`/catalog/${category.id}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
