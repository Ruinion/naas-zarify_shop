'use client';

import { useState, useEffect, useCallback } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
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
  /** characteristicId → selected valueId. Empty string means "Неважно". */
  characteristicValueIds: Record<string, string>;
}

const EMPTY: Filters = {
  search: '',
  categoryId: '',
  subcategoryId: '',
  priceMin: '',
  priceMax: '',
  characteristicValueIds: {},
};

const selectCls =
  'h-9 w-full cursor-pointer rounded-md border border-primary/15 bg-surface px-3 text-sm text-cream/70 outline-none transition-colors hover:border-primary/30 focus:border-primary disabled:cursor-not-allowed disabled:opacity-40';

export function CategoryNav() {
  const { t, formatPrice, locale } = useI18n();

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

  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [applied, setApplied] = useState<Filters>(EMPTY);

  useEffect(() => {
    categoriesApi.list().then(setCategories).catch(() => {});
  }, []);

  // Refresh available filter options whenever the selected scope changes.
  useEffect(() => {
    productsApi
      .filterOptions({
        categoryId: draft.categoryId || undefined,
        subcategoryId: draft.subcategoryId || undefined,
      })
      .then(setFilterOptions)
      .catch(() => setFilterOptions({ attributes: [], variants: [] }));
  }, [draft.categoryId, draft.subcategoryId]);

  // Drop stale characteristic selections that no longer appear in the new option set.
  useEffect(() => {
    setDraft((f) => {
      const live = new Set([
        ...filterOptions.attributes.map((o) => o.id),
        ...filterOptions.variants.map((o) => o.id),
      ]);
      const next: Record<string, string> = {};
      for (const [charId, valId] of Object.entries(f.characteristicValueIds)) {
        if (live.has(charId)) next[charId] = valId;
      }
      const sameSize =
        Object.keys(next).length === Object.keys(f.characteristicValueIds).length;
      return sameSize ? f : { ...f, characteristicValueIds: next };
    });
  }, [filterOptions]);

  const loadProducts = useCallback(async (filters: Filters, p: number, size: number) => {
    setIsLoading(true);
    try {
      const valueIds = Object.values(filters.characteristicValueIds).filter(Boolean);
      const res = await productsApi.list({
        categoryId: filters.categoryId || undefined,
        subcategoryId: filters.subcategoryId || undefined,
        search: filters.search || undefined,
        characteristicValueIds: valueIds.length > 0 ? valueIds : undefined,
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

  useEffect(() => {
    loadProducts(applied, page, pageSize);
  }, [applied, page, pageSize, loadProducts]);

  const minVal = parseFloat(applied.priceMin);
  const maxVal = parseFloat(applied.priceMax);
  const displayProducts = products.filter((p) => {
    if (!isNaN(minVal) && p.basePrice < minVal) return false;
    if (!isNaN(maxVal) && p.basePrice > maxVal) return false;
    return true;
  });

  const totalPages = Math.ceil(total / pageSize);

  const applyFilters = () => {
    setApplied({ ...draft, characteristicValueIds: { ...draft.characteristicValueIds } });
    setPage(1);
  };

  const clearFilters = () => {
    setDraft(EMPTY);
    setApplied(EMPTY);
    setPage(1);
  };

  const selectedCategory = categories.find((c) => c.id === draft.categoryId);
  const subcategories = selectedCategory?.subcategories ?? [];

  // Localized name pickers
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

  const setCharValue = (charId: string, valueId: string) => {
    setDraft((f) => ({
      ...f,
      characteristicValueIds: { ...f.characteristicValueIds, [charId]: valueId },
    }));
  };

  const renderCharSelect = (opt: FilterOption) => (
    <select
      key={opt.id}
      value={draft.characteristicValueIds[opt.id] ?? ''}
      onChange={(e) => setCharValue(opt.id, e.target.value)}
      className={selectCls}
    >
      <option value="" className="bg-surface text-cream">{t('catalog.any')}</option>
      {opt.values.map((v) => (
        <option key={v.id} value={v.id} className="bg-surface text-cream">
          {valueName(v)}
        </option>
      ))}
    </select>
  );

  return (
    <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
      {/* Header — title + search */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-medium text-cream">{t('catalog.title')}</h1>
          <p className="mt-0.5 text-sm text-cream/40">
            {displayProducts.length !== products.length
              ? `${displayProducts.length} / ${total} ${t('catalog.products')}`
              : `${total} ${t('catalog.products')}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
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
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/25" />
            <Input
              placeholder={t('catalog.search')}
              value={draft.search}
              onChange={(e) => setDraft((f) => ({ ...f, search: e.target.value }))}
              className="w-52 pl-9"
            />
          </div>
        </div>
      </div>

      <div className="flex gap-8">
        {/* ── SIDEBAR ──────────────────────────── */}
        <aside className="flex w-52 shrink-0 flex-col gap-5">

          {/* Category */}
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-cream/30">
              {t('catalog.category')}
            </p>
            <select
              value={draft.categoryId}
              onChange={(e) =>
                setDraft((f) => ({
                  ...f,
                  categoryId: e.target.value,
                  subcategoryId: '',
                  characteristicValueIds: {},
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
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-cream/30">
              {t('catalog.subcategory')}
            </p>
            <select
              value={draft.subcategoryId}
              disabled={!draft.categoryId || subcategories.length === 0}
              onChange={(e) =>
                setDraft((f) => ({
                  ...f,
                  subcategoryId: e.target.value,
                  characteristicValueIds: {},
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

          {/* Attributes (STATIC characteristics) */}
          {filterOptions.attributes.length > 0 && (
            <div className="space-y-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-cream/30">
                {t('catalog.attributes')}
              </p>
              {filterOptions.attributes.map((opt) => (
                <div key={opt.id}>
                  <p className="mb-1.5 text-xs text-cream/50">{charName(opt)}</p>
                  {renderCharSelect(opt)}
                </div>
              ))}
            </div>
          )}

          {/* Variants (VARIANT characteristics) */}
          {filterOptions.variants.length > 0 && (
            <div className="space-y-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-cream/30">
                {t('catalog.variants')}
              </p>
              {filterOptions.variants.map((opt) => (
                <div key={opt.id}>
                  <p className="mb-1.5 text-xs text-cream/50">{charName(opt)}</p>
                  {renderCharSelect(opt)}
                </div>
              ))}
            </div>
          )}

          {/* Price */}
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-cream/30">
              {t('catalog.price')}
            </p>
            <div className="space-y-2">
              <Input
                type="number"
                min={0}
                placeholder={t('catalog.priceMin')}
                value={draft.priceMin}
                onChange={(e) => setDraft((f) => ({ ...f, priceMin: e.target.value }))}
                className="h-8 text-sm"
              />
              <Input
                type="number"
                min={0}
                placeholder={t('catalog.priceMax')}
                value={draft.priceMax}
                onChange={(e) => setDraft((f) => ({ ...f, priceMax: e.target.value }))}
                className="h-8 text-sm"
              />
              {(draft.priceMin || draft.priceMax) && (
                <p className="text-[11px] text-cream/30">
                  {draft.priceMin ? formatPrice(parseFloat(draft.priceMin)) : '…'}
                  {' – '}
                  {draft.priceMax ? formatPrice(parseFloat(draft.priceMax)) : '…'}
                </p>
              )}
            </div>
          </div>

          {/* Apply / Clear */}
          <div className="space-y-2 border-t border-primary/10 pt-4">
            <Button size="sm" className="w-full" onClick={applyFilters}>
              {t('catalog.applyFilter')}
            </Button>
            <Button size="sm" variant="outline" className="w-full" onClick={clearFilters}>
              {t('catalog.clearFilter')}
            </Button>
          </div>
        </aside>

        {/* ── PRODUCT GRID ──────────────────────── */}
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

          {totalPages > 1 && !applied.priceMin && !applied.priceMax && (
            <div className="mt-10 flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {t('catalog.previous')}
              </Button>
              <span className="px-4 text-sm text-cream/50">
                {t('catalog.page')} {page} {t('catalog.of')} {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('catalog.next')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
