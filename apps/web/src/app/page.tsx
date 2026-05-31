'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ProductCard } from '@/components/catalog/ProductCard';
import { productsApi, type Product } from '@/lib/api';

export default function HomePage() {
  const [featured, setFeatured] = useState<Product[]>([]);

  useEffect(() => {
    productsApi.list({ pageSize: 4 }).then(({ products }) => setFeatured(products)).catch(() => {});
  }, []);

  return (
    <div className="flex flex-col">
      {featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-8 flex items-end justify-between">
            <div>
              <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.22em] text-primary">
                New Arrivals
              </p>
              <h2 className="font-display text-2xl font-medium text-cream">Featured Products</h2>
            </div>
            <Link href="/catalog">
              <Button variant="outline" size="sm">View All</Button>
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
