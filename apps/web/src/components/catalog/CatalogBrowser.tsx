'use client';

import { useState, useEffect, useCallback } from 'react';
import { Layers, ChevronRight, Search, X } from 'lucide-react';
import { Input } from '@zarify/ui';
import { Button } from '@zarify/ui';
import type { ContentLang } from '@zarify/shared-types';
import { ProductCard } from '@/components/catalog/ProductCard';
import { TranslatedText } from '@/components/i18n/TranslatedText';
import {
  categoriesApi,
  productsApi,
  type Category,
  type Subcategory,
  type Product,
  type ProductFilterOptions,
  type FilterOption,
} from '@/lib/api';
import { useI18n } from '@/lib/i18n';

const PAGE_SIZE = 24;

export function CatalogBrowser() {
  const { t, formatDisplayAmount, catalogInDisplay, locale } = useI18n();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);

  const [activeCategory, setActiveCategory] = useState<Category | null>(null);
  const [activeSubcategory, setActiveSubcategory] = useState<Subcategory | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [page, setPage] = useState(1);

  // Search
  const [search, setSearch] = useState('');

  // Price filter
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');

  // Attribute / variant filter
  const [filterOptions, setFilterOptions] = useState<ProductFilterOptions | null>(null);
  const [loadingFilters, setLoadingFilters] = useState(false);
  const [selectedValueIds, setSelectedValueIds] = useState<string[]>([]);

  // ── Load categories (names come resolved for the active locale) ───────
  useEffect(() => {
    categoriesApi
      .list()
      .then((cats) => {
        setCategories(cats);
        // The breadcrumb holds whole nodes, so re-point them at the refreshed
        // list instead of leaving the previous language on screen.
        setActiveCategory((cur) => (cur ? cats.find((c) => c.id === cur.id) ?? cur : null));
        setActiveSubcategory((cur) =>
          cur
            ? cats.flatMap((c) => c.subcategories ?? []).find((s) => s.id === cur.id) ?? cur
            : null,
        );
      })
      .catch(() => {})
      .finally(() => setLoadingCats(false));
  }, [locale]);

  // ── Load products ─────────────────────────────────────────────────────
  const loadProducts = useCallback(
    async (subId: string, p: number, valueIds: string[], searchTerm?: string) => {
      setLoadingProducts(true);
      try {
        const res = await productsApi.list({
          subcategoryId: subId,
          page: p,
          pageSize: PAGE_SIZE,
          ...(valueIds.length > 0 && { characteristicValueIds: valueIds }),
          ...(searchTerm && searchTerm.trim() && { search: searchTerm.trim() }),
        });
        setProducts(res.products);
        setTotal(res.total);
      } catch {
        setProducts([]);
        setTotal(0);
      } finally {
        setLoadingProducts(false);
      }
    },
    [],
  );

  // Re-fetch when the selected filter values or the requested language change.
  // Keyed on the subcategory id, not the node, so refreshing the breadcrumb
  // above does not fire a second request.
  useEffect(() => {
    if (!activeSubcategory) return;
    setPage(1);
    loadProducts(activeSubcategory.id, 1, selectedValueIds, search);
  }, [selectedValueIds, activeSubcategory?.id, locale, loadProducts]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fetch when search changes (debounce via separate effect)
  useEffect(() => {
    if (!activeSubcategory) return;
    const timer = setTimeout(() => {
      setPage(1);
      loadProducts(activeSubcategory.id, 1, selectedValueIds, search);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Navigation ────────────────────────────────────────────────────────
  const openCategory = (cat: Category) => {
    setActiveCategory(cat);
    setActiveSubcategory(null);
    setFilterOptions(null);
    setSearch('');
    resetFilters();
  };

  const openSubcategory = async (sub: Subcategory) => {
    setActiveSubcategory(sub);
    setPage(1);
    resetFilters();
    loadProducts(sub.id, 1, []);
    setLoadingFilters(true);
    setFilterOptions(null);
    try {
      const opts = await productsApi.filterOptions({
        categoryId: activeCategory?.id,
        subcategoryId: sub.id,
      });
      setFilterOptions(opts);
    } catch {
      setFilterOptions(null);
    } finally {
      setLoadingFilters(false);
    }
  };

  const goToPage = (p: number) => {
    if (!activeSubcategory) return;
    setPage(p);
    loadProducts(activeSubcategory.id, p, selectedValueIds);
  };

  const backToRoot = () => {
    setActiveCategory(null);
    setActiveSubcategory(null);
    setFilterOptions(null);
    setSearch('');
    resetFilters();
  };

  const backToCategory = () => {
    setActiveSubcategory(null);
    setFilterOptions(null);
    setSearch('');
    resetFilters();
  };

  // ── Filter helpers ────────────────────────────────────────────────────
  const resetFilters = () => {
    setPriceMin('');
    setPriceMax('');
    setSelectedValueIds([]);
    setSearch('');
  };

  const toggleValue = (id: string) => {
    setSelectedValueIds((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id],
    );
  };

  const hasActiveFilters =
    selectedValueIds.length > 0 || priceMin !== '' || priceMax !== '' || search !== '';

  // Client-side price filter on top of server results. The buyer types the
  // bounds in their display currency; prices are yuan, so compare converted.
  const minVal = parseFloat(priceMin);
  const maxVal = parseFloat(priceMax);
  const displayProducts = products.filter((p) => {
    const price = catalogInDisplay(p.basePrice);
    if (!isNaN(minVal) && price < minVal) return false;
    if (!isNaN(maxVal) && price > maxVal) return false;
    return true;
  });

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav className="mb-8 flex flex-wrap items-center gap-1.5">
        <button
          onClick={backToRoot}
          className={`font-display text-2xl font-medium transition-colors ${
            activeCategory ? 'text-cream/40 hover:text-primary' : 'text-cream'
          }`}
        >
          {t('catalog.title')}
        </button>
        {activeCategory && (
          <>
            <ChevronRight className="h-4 w-4 translate-y-px text-cream/25" />
            <button
              onClick={backToCategory}
              className={`text-base transition-colors ${
                activeSubcategory ? 'text-cream/40 hover:text-primary' : 'text-primary'
              }`}
            >
              <TranslatedText text={activeCategory.name} textLang={activeCategory.nameLang} />
            </button>
          </>
        )}
        {activeSubcategory && (
          <>
            <ChevronRight className="h-4 w-4 translate-y-px text-cream/25" />
            <span className="text-base text-primary">
              <TranslatedText text={activeSubcategory.name} textLang={activeSubcategory.nameLang} />
            </span>
          </>
        )}
      </nav>

      {/* Level 1 — category cards */}
      {!activeCategory && (
        loadingCats ? <TileSkeletons /> : (
          <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {categories.map((cat) => (
              <TileButton key={cat.id} name={cat.name} nameLang={cat.nameLang} iconUrl={cat.iconUrl} onClick={() => openCategory(cat)} />
            ))}
          </div>
        )
      )}

      {/* Level 2 — subcategory cards */}
      {activeCategory && !activeSubcategory && (
        (activeCategory.subcategories?.length ?? 0) > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {activeCategory.subcategories!.map((sub) => (
              <TileButton key={sub.id} name={sub.name} nameLang={sub.nameLang} iconUrl={sub.iconUrl} onClick={() => openSubcategory(sub)} />
            ))}
          </div>
        ) : <EmptyState t={t} />
      )}

      {/* Level 3 — product grid + filter sidebar
           Sidebar with variant/attribute selectors only visible when
           both category AND subcategory are selected (this level). */}
      {activeSubcategory && (
        // Below lg the filters sit above the products as a compact grid (a
        // fixed sidebar would leave the grid ~70 px wide on a phone).
        <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
          {/* ── Filter sidebar ──────────────────────────────────────── */}
          <aside className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4 lg:block lg:w-56 lg:shrink-0 lg:space-y-5">

            {/* Search */}
            <div className="col-span-2">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-cream/60">
                {t('catalog.search')}
              </p>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cream/30" />
                <Input
                  type="text"
                  placeholder={t('catalog.searchPlaceholder')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 pl-8 text-sm"
                />
              </div>
            </div>

            {/* Price — min and max side by side until the sidebar takes over */}
            <div className="col-span-2">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-cream/60">
                {t('catalog.price')}
              </p>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                <Input
                  type="number"
                  min={0}
                  placeholder={t('catalog.priceMin')}
                  value={priceMin}
                  onChange={(e) => setPriceMin(e.target.value)}
                  className="h-8 text-sm"
                />
                <Input
                  type="number"
                  min={0}
                  placeholder={t('catalog.priceMax')}
                  value={priceMax}
                  onChange={(e) => setPriceMax(e.target.value)}
                  className="h-8 text-sm"
                />
                {(priceMin || priceMax) && (
                  <p className="col-span-2 text-[11px] text-cream/30 lg:col-span-1">
                    {priceMin ? formatDisplayAmount(parseFloat(priceMin)) : '…'}
                    {' – '}
                    {priceMax ? formatDisplayAmount(parseFloat(priceMax)) : '…'}
                  </p>
                )}
              </div>
            </div>

            {/* Filter options loading skeleton */}
            {loadingFilters && (
              <div className="col-span-full space-y-4 animate-pulse">
                {[1, 2].map((i) => (
                  <div key={i} className="space-y-2">
                    <div className="h-2.5 w-16 rounded bg-cream/10" />
                    <div className="h-4 w-full rounded bg-cream/5" />
                    <div className="h-4 w-4/5 rounded bg-cream/5" />
                    <div className="h-4 w-3/5 rounded bg-cream/5" />
                  </div>
                ))}
              </div>
            )}

            {/* Variants */}
            {!loadingFilters && filterOptions?.variants && filterOptions.variants.length > 0 && (
              <div className="col-span-full space-y-3 sm:col-span-2">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-cream/60">
                  {t('catalog.variants')}
                </p>
                {filterOptions.variants.map((opt) => (
                  <FilterGroup
                    key={opt.id}
                    option={opt}
                    selectedIds={selectedValueIds}
                    onToggle={toggleValue}
                    locale={locale}
                  />
                ))}
              </div>
            )}

            {/* Attributes */}
            {!loadingFilters && filterOptions?.attributes && filterOptions.attributes.length > 0 && (
              <div className="col-span-full space-y-3 sm:col-span-2">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-cream/60">
                  {t('catalog.attributes')}
                </p>
                {filterOptions.attributes.map((opt) => (
                  <FilterGroup
                    key={opt.id}
                    option={opt}
                    selectedIds={selectedValueIds}
                    onToggle={toggleValue}
                    locale={locale}
                  />
                ))}
              </div>
            )}

            {/* Clear */}
            {hasActiveFilters && (
              <div className="col-span-full border-t border-primary/10 pt-4">
                <Button size="sm" variant="outline" className="w-full" onClick={resetFilters}>
                  <X className="mr-1.5 h-3 w-3" />
                  {t('catalog.clearFilter')}
                </Button>
              </div>
            )}

            <p className="col-span-full text-xs text-cream/25">
              {displayProducts.length !== products.length
                ? `${displayProducts.length} / ${total}`
                : total}{' '}
              {t('catalog.products')}
            </p>
          </aside>

          {/* ── Product grid ─────────────────────────────────────────── */}
          <div className="min-w-0 flex-1">
            {loadingProducts ? (
              <ProductSkeletons />
            ) : displayProducts.length === 0 ? (
              <EmptyState t={t} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {displayProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            )}
            {totalPages > 1 && !priceMin && !priceMax && (
              <div className="mt-10 flex items-center justify-center gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                  {t('catalog.previous')}
                </Button>
                <span className="px-4 text-sm text-cream/50">
                  {t('catalog.page')} {page} {t('catalog.of')} {totalPages}
                </span>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => goToPage(page + 1)}>
                  {t('catalog.next')}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function FilterGroup({
  option,
  selectedIds,
  onToggle,
  locale,
}: {
  option: FilterOption;
  selectedIds: string[];
  onToggle: (id: string) => void;
  locale: string;
}) {
  const groupName =
    locale === 'ru' ? (option.nameRu ?? option.name)
    : locale === 'tr' ? (option.nameTr ?? option.nameRu ?? option.name)
    : option.name;

  const valueName = (v: FilterOption['values'][number]) =>
    locale === 'ru' ? (v.valueRu ?? v.value)
    : locale === 'tr' ? (v.valueTr ?? v.valueRu ?? v.value)
    : v.value;

  return (
    <div>
      <p className="mb-2 text-xs text-cream/50">{groupName}</p>
      {/* One wrapping row above the products; a vertical list in the sidebar. */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 lg:block lg:space-y-1.5">
        {option.values.map((v) => {
          const checked = selectedIds.includes(v.id);
          return (
            <label
              key={v.id}
              className="flex cursor-pointer items-center gap-2 text-sm"
              onClick={() => onToggle(v.id)}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                  checked
                    ? 'border-primary bg-primary'
                    : 'border-primary/20 bg-transparent hover:border-primary/50'
                }`}
              >
                {checked && (
                  <svg viewBox="0 0 10 8" className="h-2.5 w-2.5">
                    <path
                      d="M1 4l3 3 5-6"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-surface-deep"
                    />
                  </svg>
                )}
              </span>
              <span className={`transition-colors ${checked ? 'text-cream' : 'text-cream/50 hover:text-cream/70'}`}>
                {valueName(v)}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function TileButton({
  name,
  nameLang,
  iconUrl,
  onClick,
}: {
  name: string;
  nameLang?: ContentLang;
  iconUrl?: string | null;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group overflow-hidden rounded-2xl border border-primary/10 bg-surface text-left transition-all duration-200 hover:-translate-y-1 hover:border-primary/20 hover:shadow-lg hover:shadow-black/8"
    >
      {/* Photo area */}
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-surface-elevated">
        {iconUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={iconUrl}
            alt=""
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Layers className="h-14 w-14 text-primary/15" />
          </div>
        )}
      </div>

      {/* Name */}
      <div className="px-4 py-3.5 text-center">
        <span className="font-display text-sm font-medium text-cream transition-colors group-hover:text-primary">
          <TranslatedText text={name} textLang={nameLang} />
        </span>
      </div>
    </button>
  );
}

function TileSkeletons() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-primary/10 bg-surface">
          <div className="aspect-[4/5] w-full animate-pulse bg-surface-elevated" />
          <div className="px-4 py-3.5 flex justify-center">
            <div className="h-4 w-2/3 animate-pulse rounded bg-surface-elevated" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ProductSkeletons() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="animate-pulse rounded-xl border border-primary/10 bg-surface">
          <div className="aspect-square bg-surface-elevated" />
          <div className="space-y-3 p-4">
            <div className="h-4 w-3/4 rounded bg-surface-elevated" />
            <div className="h-3 w-1/2 rounded bg-surface-elevated" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({ t }: { t: (key: string) => string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <Search className="mb-4 h-12 w-12 text-cream/15" />
      <h2 className="font-display text-lg font-medium text-cream/70">{t('catalog.noProducts')}</h2>
      <p className="mt-1 text-sm text-cream/40">{t('catalog.tryDifferent')}</p>
    </div>
  );
}
