'use client';

import { useState, useEffect, useCallback } from 'react';
import { Layers, ChevronRight, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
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
  const { t, formatPrice } = useI18n();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);

  const [activeCategory, setActiveCategory] = useState<Category | null>(null);
  const [activeSubcategory, setActiveSubcategory] = useState<Subcategory | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [page, setPage] = useState(1);

  // Price filter
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');

  // Attribute / variant filter
  const [filterOptions, setFilterOptions] = useState<ProductFilterOptions | null>(null);
  const [selectedValueIds, setSelectedValueIds] = useState<string[]>([]);

  // ── Load categories once ──────────────────────────────────────────────
  useEffect(() => {
    categoriesApi
      .list()
      .then(setCategories)
      .catch(() => {})
      .finally(() => setLoadingCats(false));
  }, []);

  // ── Load products ─────────────────────────────────────────────────────
  const loadProducts = useCallback(
    async (subId: string, p: number, valueIds: string[]) => {
      setLoadingProducts(true);
      try {
        const res = await productsApi.list({
          subcategoryId: subId,
          page: p,
          pageSize: PAGE_SIZE,
          ...(valueIds.length > 0 && { characteristicValueIds: valueIds }),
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

  // Re-fetch immediately when selected filter values change
  useEffect(() => {
    if (!activeSubcategory) return;
    setPage(1);
    loadProducts(activeSubcategory.id, 1, selectedValueIds);
  }, [selectedValueIds, activeSubcategory, loadProducts]);

  // ── Navigation ────────────────────────────────────────────────────────
  const openCategory = (cat: Category) => {
    setActiveCategory(cat);
    setActiveSubcategory(null);
    setFilterOptions(null);
    resetFilters();
  };

  const openSubcategory = async (sub: Subcategory) => {
    setActiveSubcategory(sub);
    setPage(1);
    resetFilters();
    loadProducts(sub.id, 1, []);
    try {
      const opts = await productsApi.filterOptions({ subcategoryId: sub.id });
      setFilterOptions(opts);
    } catch {
      setFilterOptions(null);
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
    resetFilters();
  };

  const backToCategory = () => {
    setActiveSubcategory(null);
    setFilterOptions(null);
    resetFilters();
  };

  // ── Filter helpers ────────────────────────────────────────────────────
  const resetFilters = () => {
    setPriceMin('');
    setPriceMax('');
    setSelectedValueIds([]);
  };

  const toggleValue = (id: string) => {
    setSelectedValueIds((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id],
    );
  };

  const hasActiveFilters =
    selectedValueIds.length > 0 || priceMin !== '' || priceMax !== '';

  // Client-side price filter on top of server results
  const minVal = parseFloat(priceMin);
  const maxVal = parseFloat(priceMax);
  const displayProducts = products.filter((p) => {
    if (!isNaN(minVal) && p.basePrice < minVal) return false;
    if (!isNaN(maxVal) && p.basePrice > maxVal) return false;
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
              <TranslatedText text={activeCategory.name} />
            </button>
          </>
        )}
        {activeSubcategory && (
          <>
            <ChevronRight className="h-4 w-4 translate-y-px text-cream/25" />
            <span className="text-base text-primary">
              <TranslatedText text={activeSubcategory.name} />
            </span>
          </>
        )}
      </nav>

      {/* Level 1 — category cards */}
      {!activeCategory && (
        loadingCats ? <TileSkeletons /> : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => (
              <TileButton key={cat.id} name={cat.name} iconUrl={cat.iconUrl} onClick={() => openCategory(cat)} />
            ))}
          </div>
        )
      )}

      {/* Level 2 — subcategory cards */}
      {activeCategory && !activeSubcategory && (
        (activeCategory.subcategories?.length ?? 0) > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeCategory.subcategories!.map((sub) => (
              <TileButton key={sub.id} name={sub.name} iconUrl={sub.iconUrl} onClick={() => openSubcategory(sub)} />
            ))}
          </div>
        ) : <EmptyState t={t} />
      )}

      {/* Level 3 — product grid + filter sidebar
           Sidebar with variant/attribute selectors only visible when
           both category AND subcategory are selected (this level). */}
      {activeSubcategory && (
        <div className="flex gap-8">
          {/* ── Filter sidebar ──────────────────────────────────────── */}
          <aside className="w-52 shrink-0 space-y-6">

            {/* Price */}
            <FilterSection label="Price">
              <div className="space-y-2">
                <Input
                  type="number"
                  min={0}
                  placeholder="Min"
                  value={priceMin}
                  onChange={(e) => setPriceMin(e.target.value)}
                  className="h-8 text-sm"
                />
                <Input
                  type="number"
                  min={0}
                  placeholder="Max"
                  value={priceMax}
                  onChange={(e) => setPriceMax(e.target.value)}
                  className="h-8 text-sm"
                />
                {(priceMin || priceMax) && (
                  <p className="text-[11px] text-cream/30">
                    {priceMin ? formatPrice(parseFloat(priceMin)) : '…'}
                    {' – '}
                    {priceMax ? formatPrice(parseFloat(priceMax)) : '…'}
                  </p>
                )}
              </div>
            </FilterSection>

            {/* Variant selectors (shown when category + subcategory selected) */}
            {filterOptions?.variants.map((opt) => (
              <FilterGroup
                key={opt.id}
                option={opt}
                selectedIds={selectedValueIds}
                onToggle={toggleValue}
              />
            ))}

            {/* Attribute selectors */}
            {filterOptions?.attributes.map((opt) => (
              <FilterGroup
                key={opt.id}
                option={opt}
                selectedIds={selectedValueIds}
                onToggle={toggleValue}
              />
            ))}

            {/* Clear filters — only shown when something is active */}
            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="flex items-center gap-1.5 text-xs text-cream/40 transition-colors hover:text-primary"
              >
                <X className="h-3 w-3" />
                Clear filters
              </button>
            )}

            <p className="text-xs text-cream/25">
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

function FilterSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-cream/30">
        {label}
      </p>
      {children}
    </div>
  );
}

function FilterGroup({
  option,
  selectedIds,
  onToggle,
}: {
  option: FilterOption;
  selectedIds: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <FilterSection label={option.nameRu ?? option.name}>
      <div className="space-y-1.5">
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
                <TranslatedText text={v.valueRu ?? v.value} />
              </span>
            </label>
          );
        })}
      </div>
    </FilterSection>
  );
}

function TileButton({ name, iconUrl, onClick }: { name: string; iconUrl?: string | null; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="group flex items-center gap-4 rounded-xl border border-primary/10 bg-surface p-5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/30"
    >
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface-deep text-primary">
        {iconUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={iconUrl} alt="" className="h-7 w-7 object-contain" />
        ) : (
          <Layers className="h-6 w-6" />
        )}
      </div>
      <span className="flex-1 font-display text-base font-medium text-cream transition-colors group-hover:text-primary">
        <TranslatedText text={name} />
      </span>
      <ChevronRight className="h-5 w-5 text-cream/25 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
    </button>
  );
}

function TileSkeletons() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-xl border border-primary/10 bg-surface p-5">
          <div className="h-12 w-12 shrink-0 animate-pulse rounded-lg bg-surface-elevated" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-surface-elevated" />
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
