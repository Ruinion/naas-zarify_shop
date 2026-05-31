'use client';

import { useState, useEffect, useCallback } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ProductCard } from '@/components/catalog/ProductCard';
import { productsApi, categoriesApi, type Product, type Category } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

const PAGE_SIZE_OPTIONS = [24, 48, 96] as const;

export default function CatalogPage() {
  const { t } = useI18n();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(24);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await productsApi.list({
        search: search || undefined,
        categoryId: activeCategory ?? undefined,
        page,
        pageSize,
      });
      setProducts(res.products);
      setTotal(res.total);
    } catch {
      setProducts([]);
    } finally {
      setIsLoading(false);
    }
  }, [search, activeCategory, page, pageSize]);

  useEffect(() => {
    categoriesApi.list().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const totalPages = Math.ceil(total / pageSize);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadProducts();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-medium text-cream">{t('catalog.title')}</h1>
          <p className="mt-1 text-sm text-cream/40">{total} {t('catalog.products')}</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={pageSize}
            onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
            aria-label={t('catalog.products')}
            className="h-9 cursor-pointer rounded-md border border-primary/15 bg-surface px-3 text-[11px] font-medium uppercase tracking-wider tabular-nums text-cream/70 outline-none transition-colors hover:border-primary/30 focus:border-primary"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size} className="bg-surface text-cream">
                {size}
              </option>
            ))}
          </select>
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/25" />
              <Input
                placeholder={t('catalog.search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-64 pl-9"
              />
            </div>
            <Button type="submit" size="icon" variant="secondary">
              <SlidersHorizontal className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          className={`rounded-full px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider transition-colors ${
            activeCategory === null
              ? 'bg-primary text-surface-deep'
              : 'bg-surface text-cream/50 hover:bg-surface-elevated'
          }`}
          onClick={() => { setActiveCategory(null); setPage(1); }}
        >
          {t('catalog.all')}
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            className={`rounded-full px-4 py-1.5 text-[11px] font-medium uppercase tracking-wider transition-colors ${
              activeCategory === cat.id
                ? 'bg-primary text-surface-deep'
                : 'bg-surface text-cream/50 hover:bg-surface-elevated'
            }`}
            onClick={() => { setActiveCategory(cat.id); setPage(1); }}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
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
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Search className="mb-4 h-12 w-12 text-cream/15" />
          <h2 className="font-display text-lg font-medium text-cream/70">{t('catalog.noProducts')}</h2>
          <p className="mt-1 text-sm text-cream/40">{t('catalog.tryDifferent')}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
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
  );
}
