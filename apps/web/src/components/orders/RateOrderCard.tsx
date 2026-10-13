'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { cn } from '@zarify/ui';
import { productsApi, type OrderDetail } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { interpolate } from '@/lib/format';
import { RATING_MAX, rateableProducts } from '@/lib/rating';
import { toast } from '@/store/toast';
import { IonIcon } from '@/components/shell/IonIcon';
import { StarGlyph } from '@/components/rating/RatingStars';

const STAR_VALUES = Array.from({ length: RATING_MAX }, (_, i) => i + 1);

/**
 * "Rate the products" card on a delivered order, for its buyer: one row per
 * product (variants of one product share a rating), five stars each. A click
 * saves at once and another click changes the rating; the stars update
 * before the request ends and roll back with a toast if it fails.
 */
export function RateOrderCard({ order }: { order: OrderDetail }) {
  const { t } = useI18n();
  const products = useMemo(() => rateableProducts(order.items ?? []), [order.items]);
  const [ratings, setRatings] = useState<Record<string, number>>(() =>
    Object.fromEntries(products.flatMap((p) => (p.myRating ? [[p.productId, p.myRating]] : []))),
  );

  const rate = async (productId: string, value: number) => {
    if (ratings[productId] === value) return;
    const previous = ratings[productId];
    setRatings((current) => ({ ...current, [productId]: value }));
    try {
      await productsApi.rate(productId, value);
    } catch {
      setRatings((current) => {
        const next = { ...current };
        if (previous) next[productId] = previous;
        else delete next[productId];
        return next;
      });
      toast.error(t('rating.rateError'));
    }
  };

  const done = products.filter((p) => ratings[p.productId]).length;

  return (
    <section
      aria-labelledby="rate-order-title"
      data-testid="rate-order-card"
      className="rounded-xl border border-primary/30 bg-surface p-4 md:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="rate-order-title" className="t-strong text-base text-cream">{t('rating.rateTitle')}</h2>
        <span className="t-body shrink-0 text-xs tabular-nums text-cream-dim">
          {interpolate(t('rating.rateProgress'), { done, total: products.length })}
        </span>
      </div>
      <p className="t-body mt-1 text-[13px] leading-[18px] text-cream-dim">{t('rating.rateHint')}</p>

      <ul className="mt-3 md:grid md:grid-cols-2 md:gap-x-6">
        {products.map((product) => {
          const value = ratings[product.productId] ?? 0;
          return (
            <li key={product.productId} className="flex gap-3 border-t border-border py-2.5" data-testid="rate-row">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[10px] bg-surface-elevated">
                {product.thumbnailUrl ? (
                  <Image src={product.thumbnailUrl} alt="" fill sizes="56px" className="object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-muted">
                    <IonIcon name="shirt-outline" size={24} />
                  </div>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="t-label line-clamp-2 text-sm leading-[19px] text-cream">{product.name}</p>
                <div role="radiogroup" aria-label={product.name} className="-ms-2.5 flex">
                  {STAR_VALUES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={n === value}
                      aria-label={interpolate(t('rating.rateStar'), { n })}
                      data-testid={`rate-star-${n}`}
                      onClick={() => void rate(product.productId, n)}
                      className={cn(
                        'flex h-11 w-11 items-center justify-center rounded-lg transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                        n <= value ? 'text-primary' : 'text-border-strong hover:text-primary/60',
                      )}
                    >
                      <StarGlyph size={26} />
                    </button>
                  ))}
                </div>
                <p
                  aria-live="polite"
                  data-testid="rate-note"
                  className={cn('t-body text-xs', value ? 'text-success' : 'text-cream-dim')}
                >
                  {value ? interpolate(t('rating.rateYours'), { n: value }) : t('rating.rateTap')}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
