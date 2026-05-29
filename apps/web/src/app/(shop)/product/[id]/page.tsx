'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { ArrowLeft, ShoppingCart, Minus, Plus, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCartStore } from '@/store/cart';
import { productsApi, type Product } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export default function ProductDetailPage() {
  const { t, formatPrice } = useI18n();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    if (!id) return;
    setIsLoading(true);
    productsApi
      .get(id)
      .then((p) => {
        setProduct(p);
        setQuantity(p.minOrderQty ?? 1);
      })
      .catch(() => setProduct(null))
      .finally(() => setIsLoading(false));
  }, [id]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2">
          <div className="aspect-square animate-pulse rounded-2xl bg-surface-elevated" />
          <div className="space-y-4">
            <div className="h-8 w-3/4 animate-pulse rounded bg-surface-elevated" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-surface-elevated" />
            <div className="h-10 w-1/3 animate-pulse rounded bg-surface-elevated" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center">
        <h2 className="font-display text-xl font-medium text-cream/70">{t('product.notFound')}</h2>
        <Button variant="outline" className="mt-4" onClick={() => router.push('/catalog')}>
          {t('product.backToCatalog')}
        </Button>
      </div>
    );
  }

  const inStock = product.stock > 0;
  const minQty = product.minOrderQty ?? 1;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <button
        onClick={() => router.back()}
        className="mb-6 inline-flex items-center gap-1 text-sm text-cream/40 hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> {t('product.back')}
      </button>

      <div className="grid gap-10 md:grid-cols-2">
        <div className="space-y-3">
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-primary/10 bg-surface-deep">
            {product.images?.[activeImage] ? (
              <Image
                src={product.images[activeImage]}
                alt={product.name}
                fill
                className="object-cover"
                priority
              />
            ) : (
              <div className="flex h-full items-center justify-center text-cream/15">
                <ShoppingCart className="h-20 w-20" />
              </div>
            )}
          </div>
          {product.images && product.images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto">
              {product.images.map((img, i) => (
                <button
                  key={i}
                  onClick={() => setActiveImage(i)}
                  className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${
                    activeImage === i ? 'border-primary' : 'border-primary/10'
                  }`}
                >
                  <Image src={img} alt="" fill className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-primary/60">
              {product.category}
            </span>
            <h1 className="mt-1 font-display text-2xl font-medium text-cream">{product.name}</h1>
          </div>

          {product.rating > 0 && (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`h-4 w-4 ${
                      i < Math.round(product.rating)
                        ? 'fill-primary text-primary'
                        : 'text-cream/15'
                    }`}
                  />
                ))}
              </div>
              <span className="text-sm text-cream/40">
                {product.rating.toFixed(1)} ({product.reviewCount} {t('product.reviews')})
              </span>
            </div>
          )}

          <p className="font-display text-3xl font-medium text-primary">
            {formatPrice(product.price)}
          </p>

          {product.priceTiers && product.priceTiers.length > 0 && (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-primary">{t('product.volumePricing')}</p>
              <div className="space-y-1">
                {product.priceTiers.map((tier, i) => (
                  <div key={i} className="flex justify-between text-sm">
                    <span className="text-cream/50">{tier.minQty}+ {t('product.units')}</span>
                    <span className="font-semibold text-cream">{formatPrice(tier.price)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {product.description && (
            <p className="text-sm leading-relaxed text-cream/40">{product.description}</p>
          )}

          <div className="mt-2 flex items-center gap-3">
            <div className="flex items-center rounded-lg border border-primary/15">
              <button
                className="px-3 py-2 text-cream/40 hover:text-cream disabled:opacity-40"
                onClick={() => setQuantity((q) => Math.max(minQty, q - 1))}
                disabled={quantity <= minQty}
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-12 text-center text-sm font-semibold text-cream">{quantity}</span>
              <button
                className="px-3 py-2 text-cream/40 hover:text-cream"
                onClick={() => setQuantity((q) => q + 1)}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <Button
              size="lg"
              className="flex-1 gap-2"
              disabled={!inStock}
              onClick={() => {
                addItem(product, quantity);
                router.push('/cart');
              }}
            >
              <ShoppingCart className="h-5 w-5" />
              {inStock ? t('product.addToCart') : t('product.outOfStock')}
            </Button>
          </div>

          <p className="text-xs text-cream/25">
            {inStock ? `${product.stock} ${t('product.inStock')}` : t('product.unavailable')}
            {minQty > 1 && ` · ${t('product.minOrder')} ${minQty} ${t('product.units')}`}
          </p>
        </div>
      </div>
    </div>
  );
}
