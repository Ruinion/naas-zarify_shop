'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ShoppingCart, Plus, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCartStore } from '@/store/cart';
import { useI18n } from '@/lib/i18n';
import type { Product } from '@/lib/api';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { t, formatPrice } = useI18n();
  const addItem = useCartStore((s) => s.addItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const qtyInCart = useCartStore(
    (s) => s.items.find((i) => i.productId === product.id)?.quantity ?? 0,
  );

  const inStock = product.stock > 0;
  const imageUrl = product.images?.[0];

  // Lowest available price = biggest discount (the max-volume tier).
  const tierPrices = product.priceTiers?.map((tier) => tier.price) ?? [];
  const minPrice = tierPrices.length
    ? Math.min(product.price, ...tierPrices)
    : product.price;
  const hasVolumeDiscount = minPrice < product.price;

  // Wholesale floor: quantity can never sit below the minimum order qty.
  // Stepping below it removes the item from the cart entirely.
  const minQty = product.minOrderQty ?? 1;

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-primary/10 bg-surface transition-all hover:border-primary/25 hover:-translate-y-0.5">
      <Link href={`/product/${product.id}`} className="block overflow-hidden">
        <div className="relative aspect-square bg-surface-deep">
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
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <Link href={`/product/${product.id}`}>
          <h3 className="line-clamp-2 text-sm font-semibold text-cream transition-colors group-hover:text-primary">
            {product.name}
          </h3>
        </Link>

        {product.category && (
          <span className="text-xs text-cream/25">{product.category}</span>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="flex flex-col gap-1">
            <span className="flex items-baseline gap-1 leading-none">
              {hasVolumeDiscount && (
                <span className="text-[11px] font-normal lowercase text-cream/40">
                  {t('catalog.from')}
                </span>
              )}
              <span className="text-lg font-semibold tabular-nums text-primary">
                {formatPrice(minPrice)}
              </span>
            </span>
            {product.minOrderQty && product.minOrderQty > 1 && (
              <span className="text-xs tabular-nums text-cream/25">
                min. {product.minOrderQty}
              </span>
            )}
          </div>

          {qtyInCart > 0 ? (
            <div className="flex shrink-0 items-center gap-1 rounded-md border border-primary/25 bg-surface-deep p-0.5">
              <button
                type="button"
                aria-label="Decrease quantity"
                className="flex h-7 w-7 items-center justify-center rounded text-cream/70 transition-colors hover:bg-surface-elevated hover:text-primary"
                onClick={(e) => {
                  e.preventDefault();
                  const next = qtyInCart - 1;
                  updateQuantity(product.id, next < minQty ? 0 : next);
                }}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[1.75rem] text-center text-sm font-semibold tabular-nums text-cream">
                {qtyInCart}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={!inStock}
                className="flex h-7 w-7 items-center justify-center rounded text-cream/70 transition-colors hover:bg-surface-elevated hover:text-primary disabled:opacity-40"
                onClick={(e) => {
                  e.preventDefault();
                  updateQuantity(product.id, qtyInCart + 1);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Button
              size="icon"
              variant={inStock ? 'default' : 'secondary'}
              className="h-9 w-9 shrink-0"
              disabled={!inStock}
              onClick={(e) => {
                e.preventDefault();
                addItem(product, minQty);
              }}
            >
              <ShoppingCart className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
