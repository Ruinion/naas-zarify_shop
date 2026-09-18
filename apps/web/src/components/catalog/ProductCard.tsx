'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { useCartStore } from '@/store/cart';
import { useI18n } from '@/lib/i18n';
import { TranslatedText } from '@/components/i18n/TranslatedText';
import type { Product } from '@/lib/api';
import { ProductStatus } from '@zarify/shared-types';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { t, formatPrice } = useI18n();
  const qtyInCart = useCartStore(
    (s) => s.items
      .filter((i) => i.productId === product.id)
      .reduce((sum, i) => sum + i.quantity, 0),
  );

  const inStock = product.status === ProductStatus.ACTIVE;
  const inCart = qtyInCart > 0;
  const imageUrl = product.thumbnailUrl ?? undefined;

  const tierPrices = product.priceTiers?.map((tier) => tier.price) ?? [];
  const minPrice = tierPrices.length
    ? Math.min(product.basePrice, ...tierPrices)
    : product.basePrice;
  const hasVolumeDiscount = minPrice < product.basePrice;

  return (
    <Link
      href={`/product/${product.id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative flex flex-col overflow-hidden rounded-xl border border-primary/10 bg-surface transition-all hover:border-primary/25 hover:-translate-y-0.5"
    >
      <div className="relative aspect-square overflow-hidden bg-surface-deep">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/placeholders/product.svg"
            alt="No image available"
            className="h-full w-full object-cover opacity-80"
          />
        )}

        {!inStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60">
            <span className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-cream/70">
              {t('product.outOfStock')}
            </span>
          </div>
        )}

        {/* In-cart sticker */}
        {inCart && (
          <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-primary/95 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-surface-deep shadow-sm backdrop-blur-sm">
            <Check className="h-3 w-3" strokeWidth={3} />
            <span className="tabular-nums">{qtyInCart}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <h3 className="line-clamp-2 text-sm font-medium text-cream transition-colors group-hover:text-primary">
          <TranslatedText text={product.name} textLang={product.nameLang} />
        </h3>

        {product.categoryName && (
          // Server-resolved, and shown as-is. It carries no language marker of
          // its own — `nameLang` describes the product name, not this — and a
          // catalogue has tens of categories against hundreds of products, so
          // they are the first thing translated and the least worth paying an
          // on-the-fly round trip for.
          <span className="text-xs text-cream/30">{product.categoryName}</span>
        )}

        <div className="mt-auto flex items-baseline justify-between gap-2 pt-2">
          <span className="flex items-baseline gap-1 leading-none">
            {hasVolumeDiscount && (
              <span className="text-[11px] font-normal lowercase text-cream/35">
                {t('catalog.from')}
              </span>
            )}
            <span className="text-base font-semibold tabular-nums tracking-tight text-primary-dark">
              {formatPrice(minPrice)}
            </span>
          </span>
          {product.minOrderQty && product.minOrderQty > 1 && (
            <span className="text-[11px] tabular-nums text-cream/25">
              {t('catalog.from')} {product.minOrderQty} {t('product.units')}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
