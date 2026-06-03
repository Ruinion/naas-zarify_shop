'use client';

import { useState, useEffect, useCallback } from 'react';
import { Layers, ChevronRight, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ProductCard } from '@/components/catalog/ProductCard';
import { TranslatedText } from '@/components/i18n/TranslatedText';
import { categoriesApi, productsApi, type Category, type Subcategory, type Product } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

const PAGE_SIZE = 24;

/**
 * Catalog drill-down: category cards → subcategory cards → product grid.
 * Price filter appears only at the product level (level 3).
 */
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

  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');

  useEffect(() => {
    categoriesApi
      .list()
      .then(setCategories)
      .catch(() => {})
      .finally(() => setLoadingCats(false));
  }, []);

  const loadProducts = useCallback(async (subId: string, p: number) => {
    setLoadingProducts(true);
    try {
      const res = await productsApi.list({ subcategoryId: subId, page: p, pageSize: PAGE_SIZE });
      setProducts(res.products);
      setTotal(res.total);
    } catch {
      setProducts([]);
      setTotal(0);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const openCategory = (cat: Category) => {
    setActiveCategory(cat);
    setActiveSubcategory(null);
    setPriceMin('');
    setPriceMax('');
  };

  const openSubcategory = (sub: Subcategory) => {
    setActiveSubcategory(sub);
    setPage(1);
    setPriceMin('');
    setPriceMax('');
    loadProducts(sub.id, 1);
  };

  const goToPage = (p: number) => {
    if (!activeSubcategory) return;
    setPage(p);
    loadProducts(activeSubcategory.id, p);
  };

  const backToRoot = () => {
    setActiveCategory(null);
    setActiveSubcategory(null);
    setPriceMin('');
    setPriceMax('');
  };

  const backToCategory = () => {
    setActiveSubcategory(null);
    setPriceMin('');
    setPriceMax('');
  };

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

      {/* Level 3 — product grid + price filter only */}
      {activeSubcategory && (
        <div className="flex gap-8">
          <aside className="w-48 shrink-0 space-y-4">
            <div>
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-cream/30">
                Price
              </p>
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
            </div>
            <p className="text-xs text-cream/25">
              {displayProducts.length !== products.length
                ? `${displayProducts.length} / ${total}`
                : total}{' '}
              {t('catalog.products')}
            </p>
          </aside>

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
