'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { ProductCard } from '@/components/catalog/ProductCard';
import { productsApi, type Product } from '@/lib/api';

export default function HomePage() {
  const { t } = useI18n();
  const [featured, setFeatured] = useState<Product[]>([]);

  useEffect(() => {
    productsApi.list({ pageSize: 4 }).then(({ products }) => setFeatured(products)).catch(() => {});
  }, []);

  return (
    <div className="flex flex-col">
      <section className="relative overflow-hidden bg-surface-deep">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgba(212,175,55,0.08)_0%,transparent_60%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-24 sm:px-6 sm:py-32 lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-4 text-[10px] font-medium uppercase tracking-[0.22em] text-primary">
              {t('nav.tagline')} · Est. 2024
            </p>
            <h1 className="font-display text-4xl font-medium tracking-wide text-cream sm:text-5xl lg:text-6xl">
              {t('home.heading')}
            </h1>
            <div className="mt-4 h-px w-24 bg-gradient-to-r from-primary to-primary/10" />
            <p className="mt-6 text-sm font-light leading-7 text-cream/40">
              {t('home.sub')}
            </p>
            <div className="mt-10 flex gap-4">
              <Link href="/catalog">
                <Button size="lg">{t('home.cta')}</Button>
              </Link>
              <Link href="/catalog">
                <Button variant="outline" size="lg">{t('nav.catalog')}</Button>
              </Link>
            </div>
          </div>
        </div>
        <div className="absolute -bottom-10 -right-10 h-20 w-20 border-b border-r border-primary/20" />
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-3">
          {[
            { title: t('home.featCuration'), desc: t('home.featCurationDesc') },
            { title: t('home.featWholesale'), desc: t('home.featWholesaleDesc') },
            { title: t('home.featDelivery'), desc: t('home.featDeliveryDesc') },
          ].map((f) => (
            <div key={f.title} className="rounded-xl border border-primary/10 bg-surface p-8 transition-all hover:border-primary/25">
              <h3 className="font-display text-lg font-medium text-cream">{f.title}</h3>
              <p className="mt-2 text-sm font-light text-cream/35">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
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
