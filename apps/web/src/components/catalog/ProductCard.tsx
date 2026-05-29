'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ShoppingCart } from 'lucide-react';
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
  const inStock = product.stock > 0;
  const imageUrl = product.images?.[0];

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
          <div>
            <span className="font-display text-lg font-medium text-primary">
              {formatPrice(product.price)}
            </span>
            {product.minOrderQty && product.minOrderQty > 1 && (
              <span className="ml-1 text-xs text-cream/25">
                min. {product.minOrderQty}
              </span>
            )}
          </div>
          <Button
            size="icon"
            variant={inStock ? 'default' : 'secondary'}
            className="h-9 w-9 shrink-0"
            disabled={!inStock}
            onClick={(e) => {
              e.preventDefault();
              addItem(product, product.minOrderQty ?? 1);
            }}
          >
            <ShoppingCart className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
