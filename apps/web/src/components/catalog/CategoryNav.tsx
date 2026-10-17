'use client';

import { useState, useEffect, useCallback } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@zarify/ui';
import { Button } from '@zarify/ui';
import { ProductCard } from '@/components/catalog/ProductCard';
import {
  categoriesApi,
  productsApi,
  type Category,
  type Product,
  type FilterOption,
  type ProductFilterOptions,
} from '@/lib/api';
import { useI18n } from '@/lib/i18n';

const PAGE_SIZE_OPTIONS = [24, 48, 96];

interface Filters {
  search: string;
  categoryId: string;
  subcategoryId: string;
  priceMin: string;
  priceMax: string;
  selectedValueIds: string[];
}

const EMPTY: Filters = {
  search: '',
  categoryId: '',
  subcategoryId: '',
  priceMin: '',
  priceMax: '',
  selectedValueIds: [],
};

const selectCls =
  'h-9 w-full cursor-pointer rounded-md border border-primary/15 bg-surface px-3 text-sm text-cream/70 outline-none transition-colors hover:border-primary/30 focus:border-primary disabled:cursor-not-allowed disabled:opacity-40';

export function CategoryNav() {
  const { t, formatDisplayAmount, catalogInDisplay, locale } = useI18n();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE_OPTIONS[0]);
  const [isLoading, setIsLoading] = useState(false);

  const [filterOptions, setFilterOptions] = useState<ProductFilterOptions>({
    attributes: [],
    variants: [],
  });

  // Single filter state — no draft/applied split, every change applies instantly
  const [filters, setFilters] = useState<Filters>(EMPTY);

  // Category names come resolved for the active locale, so re-fetch on a switch.
  useEffect(() => {
    categoriesApi.list().then(setCategories).catch(() => {});
  }, [locale]);

  // Reload filter options when category or subcategory changes
  useEffect(() => {
    productsApi
      .filterOptions({
        categoryId: filters.categoryId || undefined,
        subcategoryId: filters.subcategoryId || undefined,
      })
      .then(setFilterOptions)
      .catch(() => setFilterOptions({ attributes: [], variants: [] }));
  }, [filters.categoryId, filters.subcategoryId]);

  // Drop stale selections when the option set changes
  useEffect(() => {
    setFilters((f) => {
      const liveIds = new Set([
        ...filterOptions.attributes.flatMap((o) => o.values.map((v) => v.id)),
        ...filterOptions.variants.flatMap((o) => o.values.map((v) => v.id)),
      ]);
      const next = f.selectedValueIds.filter((id) => liveIds.has(id));
      return next.length === f.selectedValueIds.length
        ? f
        : { ...f, selectedValueIds: next };
    });
  }, [filterOptions]);

  const loadProducts = useCallback(async (f: Filters, p: number, size: number) => {
    setIsLoading(true);
    try {
      const res = await productsApi.list({
        categoryId: f.categoryId || undefined,
        subcategoryId: f.subcategoryId || undefined,
        search: f.search || undefined,
        characteristicValueIds: f.selectedValueIds.length > 0 ? f.selectedValueIds : undefined,
        page: p,
        pageSize: size,
      });
      setProducts(res.products);
      setTotal(res.total);
    } catch {
      setProducts([]);
      setTotal(0);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Instant apply on every filter change; a locale switch re-fetches too,
  // because product names are resolved server-side.
  useEffect(() => {
    setPage(1);
    loadProducts(filters, 1, pageSize);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, pageSize, locale]);

  // Separate effect for page changes only
  useEffect(() => {
    if (page === 1) return;
    loadProducts(filters, page, pageSize);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // The bounds are typed in the display currency; prices are yuan.
  const minVal = parseFloat(filters.priceMin);
  const maxVal = parseFloat(filters.priceMax);
  const displayProducts = products.filter((p) => {
    const price = catalogInDisplay(p.basePrice);
    if (!isNaN(minVal) && price < minVal) return false;
    if (!isNaN(maxVal) && price > maxVal) return false;
    return true;
  });

  const totalPages = Math.ceil(total / pageSize);

  const clearFilters = () => {
    setFilters(EMPTY);
    setPage(1);
  };

  const toggleValue = (valueId: string) => {
    setFilters((f) => ({
      ...f,
      selectedValueIds: f.selectedValueIds.includes(valueId)
        ? f.selectedValueIds.filter((v) => v !== valueId)
        : [...f.selectedValueIds, valueId],
    }));
  };

  const hasActiveFilters =
    filters.categoryId !== '' ||
    filters.subcategoryId !== '' ||
    filters.selectedValueIds.length > 0 ||
    filters.priceMin !== '' ||
    filters.priceMax !== '';

  // Both category AND subcategory must be selected to show variant/attribute filters
  const bothSelected = filters.categoryId !== '' && filters.subcategoryId !== '';

  const selectedCategory = categories.find((c) => c.id === filters.categoryId);
  const subcategories = selectedCategory?.subcategories ?? [];

  const charName = (o: FilterOption) => {
    if (locale === 'ru') return o.nameRu ?? o.name;
    if (locale === 'tr') return o.nameTr ?? o.nameRu ?? o.name;
    return o.name;
  };
  const valueName = (v: FilterOption['values'][number]) => {
    if (locale === 'ru') return v.valueRu ?? v.value;
    if (locale === 'tr') return v.valueTr ?? v.valueRu ?? v.value;
    return v.value;
  };

  const renderCheckboxGroup = (opt: FilterOption) => (
    <div key={opt.id}>
      <p className="mb-2 text-xs text-cream/50">{charName(opt)}</p>
      {/* One wrapping row above the products; a vertical list in the sidebar. */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 lg:block lg:space-y-1.5">
        {opt.values.map((v) => {
          const checked = filters.selectedValueIds.includes(v.id);
          return (
            <label
              key={v.id}
              className="flex cursor-pointer items-center gap-2 text-sm"
              onClick={() => toggleValue(v.id)}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                  checked
                    ? 'border-primary bg-primary'
                    : 'border-primary/20 hover:border-primary/50'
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

  return (
    <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-medium text-cream">{t('catalog.title')}</h1>
          <p className="mt-0.5 text-sm text-cream/40">
            {displayProducts.length !== products.length
              ? `${displayProducts.length} / ${total} ${t('catalog.products')}`
              : `${total} ${t('catalog.products')}`}
          </p>
        </div>
        {/* Full-width row on phones, with the search box taking the slack. */}
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-xs text-cream/40">{t('catalog.show')}</span>
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
              className="h-9 cursor-pointer rounded-md border border-primary/15 bg-surface px-2 text-sm text-cream/70 outline-none hover:border-primary/30 focus:border-primary transition-colors"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n} className="bg-surface text-cream">{n}</option>
              ))}
            </select>
          </div>
          <div className="relative min-w-0 flex-1 sm:flex-none">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/25" />
            <Input
              placeholder={t('catalog.search')}
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              className="w-full pl-9 sm:w-52"
            />
          </div>
        </div>
      </div>

      {/* Below lg the filters sit above the products as a compact grid (a
          fixed sidebar would leave the grid ~90 px wide on a phone); from lg
          up they are a sidebar. */}
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
        {/* ── SIDEBAR ─────────────────────────────────────────────────── */}
        <aside className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4 lg:flex lg:w-52 lg:shrink-0 lg:flex-col lg:gap-5">

          {/* Category */}
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-cream/60">
              {t('catalog.category')}
            </p>
            <select
              value={filters.categoryId}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  categoryId: e.target.value,
                  subcategoryId: '',
                  selectedValueIds: [],
                }))
              }
              className={selectCls}
            >
              <option value="">{t('catalog.allCategories')}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id} className="bg-surface text-cream">
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* Subcategory */}
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-cream/60">
              {t('catalog.subcategory')}
            </p>
            <select
              value={filters.subcategoryId}
              disabled={!filters.categoryId || subcategories.length === 0}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  subcategoryId: e.target.value,
                  selectedValueIds: [],
                }))
              }
              className={selectCls}
            >
              <option value="">{t('catalog.allSubcategories')}</option>
              {subcategories.map((sub) => (
                <option key={sub.id} value={sub.id} className="bg-surface text-cream">
                  {sub.name}
                </option>
              ))}
            </select>
          </div>

          {/* Attributes — visible only when BOTH category + subcategory selected */}
          {bothSelected && filterOptions.attributes.length > 0 && (
            <div className="col-span-full space-y-3 sm:col-span-2">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-cream/60">
                {t('catalog.attributes')}
              </p>
              {filterOptions.attributes.map(renderCheckboxGroup)}
            </div>
          )}

          {/* Variants — visible only when BOTH category + subcategory selected */}
          {bothSelected && filterOptions.variants.length > 0 && (
            <div className="col-span-full space-y-3 sm:col-span-2">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-cream/60">
                {t('catalog.variants')}
              </p>
              {filterOptions.variants.map(renderCheckboxGroup)}
            </div>
          )}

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
                value={filters.priceMin}
                onChange={(e) => setFilters((f) => ({ ...f, priceMin: e.target.value }))}
                className="h-8 text-sm"
              />
              <Input
                type="number"
                min={0}
                placeholder={t('catalog.priceMax')}
                value={filters.priceMax}
                onChange={(e) => setFilters((f) => ({ ...f, priceMax: e.target.value }))}
                className="h-8 text-sm"
              />
              {(filters.priceMin || filters.priceMax) && (
                <p className="col-span-2 text-[11px] text-cream/30 lg:col-span-1">
                  {filters.priceMin ? formatDisplayAmount(parseFloat(filters.priceMin)) : '…'}
                  {' – '}
                  {filters.priceMax ? formatDisplayAmount(parseFloat(filters.priceMax)) : '…'}
                </p>
              )}
            </div>
          </div>

          {/* Clear filters only — Apply button removed */}
          {hasActiveFilters && (
            <div className="col-span-full border-t border-primary/10 pt-4">
              <Button size="sm" variant="outline" className="w-full" onClick={clearFilters}>
                <X className="mr-1.5 h-3 w-3" />
                {t('catalog.clearFilter')}
              </Button>
            </div>
          )}
        </aside>

        {/* ── PRODUCT GRID ─────────────────────────────────────────────── */}
        <div className="min-w-0 flex-1">
          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="animate-pulse rounded-xl border border-primary/10 bg-surface">
                  <div className="aspect-square bg-surface-elevated" />
                  <div className="space-y-3 p-4">
                    <div className="h-4 w-3/4 rounded bg-surface-elevated" />
                    <div className="h-3 w-1/2 rounded bg-surface-elevated" />
                    <div className="h-6 w-1/3 rounded bg-surface-elevated" />
                  </div>
                </div>
              ))}
            </div>
          ) : displayProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Search className="mb-4 h-12 w-12 text-cream/15" />
              <h2 className="font-display text-lg font-medium text-cream/70">
                {t('catalog.noProducts')}
              </h2>
              <p className="mt-1 text-sm text-cream/40">{t('catalog.tryDifferent')}</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {displayProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}

          {totalPages > 1 && !filters.priceMin && !filters.priceMax && (
            <div className="mt-10 flex items-center justify-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t('catalog.previous')}
              </Button>
              <span className="px-4 text-sm text-cream/50">
                {t('catalog.page')} {page} {t('catalog.of')} {totalPages}
              </span>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                {t('catalog.next')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
