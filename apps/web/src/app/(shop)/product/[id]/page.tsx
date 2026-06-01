'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, ShoppingCart, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuantityInput } from '@/components/ui/quantity-input';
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
  const [activeMedia, setActiveMedia] = useState(0);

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
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-2">
          <div className="aspect-square animate-pulse rounded-2xl bg-surface-elevated" />
          <div className="space-y-4">
            <div className="h-8 w-3/4 animate-pulse rounded bg-surface-elevated" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-surface-elevated" />
            <div className="h-32 animate-pulse rounded-xl bg-surface-elevated" />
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
  const mediaItems = product.images ?? [];
  const totalMedia = mediaItems.length;

  const effectivePrice =
    product.priceTiers
      ?.filter((tier) => quantity >= tier.minQty)
      .sort((a, b) => b.minQty - a.minQty)[0]?.price ?? product.price;

  const subtotal = effectivePrice * quantity;

  // Index of the single active tier (-1 means base price is active)
  const activeTierIndex =
    product.priceTiers
      ?.map((tier, i) => ({ minQty: tier.minQty, i }))
      .filter(({ minQty }) => quantity >= minQty)
      .sort((a, b) => b.minQty - a.minQty)[0]?.i ?? -1;

  const navigateMedia = (dir: -1 | 1) =>
    setActiveMedia((prev) => Math.max(0, Math.min(totalMedia - 1, prev + dir)));

  const characteristics: { label: string; value: string }[] = [
    { label: 'Category', value: product.category },
    { label: 'In stock', value: `${product.stock} ${t('product.units')}` },
    ...(minQty > 1
      ? [{ label: 'Min. order', value: `${minQty} ${t('product.units')}` }]
      : []),
    ...(product.rating > 0
      ? [{ label: 'Rating', value: `${product.rating.toFixed(1)} / 5 (${product.reviewCount} ${t('product.reviews')})` }]
      : []),
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Back */}
      <button
        onClick={() => router.back()}
        className="mb-6 inline-flex items-center gap-1 text-sm text-cream/40 hover:text-primary transition-colors"
      >
        <ChevronLeft className="h-4 w-4" /> {t('product.back')}
      </button>

      {/* ── TOP: two columns ──────────────────────────────────────── */}
      <div className="grid gap-6 md:grid-cols-2 mb-6">

        {/* LEFT — media gallery with arrow navigation */}
        <div className="space-y-3">
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-primary/10 bg-surface-deep">
            {mediaItems[activeMedia] ? (
              <Image
                src={mediaItems[activeMedia]}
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

            {totalMedia > 1 && activeMedia > 0 && (
              <button
                onClick={() => navigateMedia(-1)}
                aria-label="Previous image"
                className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-surface/80 border border-primary/20 text-cream/70 hover:text-primary hover:border-primary/50 backdrop-blur-sm transition-all"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            {totalMedia > 1 && activeMedia < totalMedia - 1 && (
              <button
                onClick={() => navigateMedia(1)}
                aria-label="Next image"
                className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-surface/80 border border-primary/20 text-cream/70 hover:text-primary hover:border-primary/50 backdrop-blur-sm transition-all"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}

            {totalMedia > 1 && (
              <div className="absolute bottom-3 right-3 rounded-full bg-surface/80 px-2 py-0.5 text-xs text-cream/40 backdrop-blur-sm tabular-nums">
                {activeMedia + 1} / {totalMedia}
              </div>
            )}
          </div>

          {/* Thumbnail strip */}
          {totalMedia > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {mediaItems.map((img, i) => (
                <button
                  key={i}
                  onClick={() => setActiveMedia(i)}
                  className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${
                    activeMedia === i
                      ? 'border-primary'
                      : 'border-primary/10 hover:border-primary/30'
                  }`}
                >
                  <Image src={img} alt="" fill className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT — product info + buy panel */}
        <div className="flex flex-col gap-4 rounded-2xl border border-primary/10 bg-surface-deep p-6">

          {/* Title */}
          <h1 className="font-display text-2xl font-medium text-cream leading-snug">
            {product.name}
          </h1>

          {/* Category / subcategory — secondary colour */}
          <p className="text-xs text-cream/35 tracking-wide">
            {product.category}
          </p>

          {/* Rating */}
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

          {/* Description — moved up into the panel */}
          {product.description && (
            <p className="text-sm leading-relaxed text-cream/50">
              {product.description}
            </p>
          )}

          {/* Size variants — placeholder until sub-types are implemented */}
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-cream/30">
              Sizes
            </p>
            <div className="flex flex-wrap gap-2">
              {['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((size) => (
                <span
                  key={size}
                  className="flex h-9 min-w-[2.75rem] items-center justify-center rounded-md border border-primary/10 px-3 text-sm text-cream/20 select-none"
                >
                  {size}
                </span>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-cream/20">Variants coming soon</p>
          </div>

          {/* Subtotal — now after description */}
          <div className="mt-auto rounded-xl border border-primary/15 bg-surface p-4">
            <div className="flex items-center justify-between text-sm text-cream/40">
              <span>{quantity} {t('product.units')} × {formatPrice(effectivePrice)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-primary/10 pt-2">
              <span className="text-sm font-semibold text-cream">Subtotal</span>
              <span className="text-xl font-semibold tabular-nums text-primary">
                {formatPrice(subtotal)}
              </span>
            </div>
          </div>

          {/* Add to cart */}
          <Button
            size="lg"
            className="w-full gap-2"
            disabled={!inStock}
            onClick={() => {
              addItem(product, quantity);
              router.push('/cart');
            }}
          >
            <ShoppingCart className="h-5 w-5" />
            {inStock ? t('product.addToCart') : t('product.outOfStock')}
          </Button>

          <p className="text-center text-xs text-cream/25">
            {inStock ? `${product.stock} ${t('product.inStock')}` : t('product.unavailable')}
            {minQty > 1 && ` · ${t('product.minOrder')} ${minQty} ${t('product.units')}`}
          </p>
        </div>
      </div>

      {/* ── PRICE ROW: full width, horizontal ─────────────────────── */}
      <div className="mb-6 rounded-xl border border-primary/10 bg-surface-deep px-6 py-4">
        <div className="flex flex-wrap items-center gap-6">
          {/* Quantity control */}
          <div className="flex items-center gap-3">
            <span className="text-sm text-cream/40">Qty</span>
            <QuantityInput
              value={quantity}
              min={minQty}
              onChange={setQuantity}
            />
          </div>

          <div className="hidden h-8 w-px bg-primary/10 sm:block" />

          {/* Unit price */}
          <div className="flex items-baseline gap-2">
            <span className="text-sm text-cream/40">per unit</span>
            <span className="text-2xl font-semibold tabular-nums text-primary">
              {formatPrice(effectivePrice)}
            </span>
          </div>

          <span className="hidden text-xl text-cream/20 sm:block">=</span>

          {/* Total */}
          <div className="flex items-baseline gap-2">
            <span className="text-sm text-cream/40">total</span>
            <span className="text-2xl font-bold tabular-nums text-cream">
              {formatPrice(subtotal)}
            </span>
          </div>
        </div>

        {/* Volume tier badges — only the active tier is highlighted */}
        {product.priceTiers && product.priceTiers.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-primary/10 pt-3">
            {/* Base price badge */}
            <button
              type="button"
              onClick={() => setQuantity(minQty)}
              className={`rounded-full px-3 py-1 text-xs transition-colors cursor-pointer hover:ring-1 hover:ring-primary/40 ${
                activeTierIndex === -1
                  ? 'bg-primary/20 text-primary'
                  : 'bg-surface text-cream/25 hover:text-cream/50'
              }`}
            >
              Base: {formatPrice(product.price)}
            </button>
            {product.priceTiers.map((tier, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setQuantity(tier.minQty)}
                className={`rounded-full px-3 py-1 text-xs transition-colors cursor-pointer hover:ring-1 hover:ring-primary/40 ${
                  i === activeTierIndex
                    ? 'bg-primary/20 text-primary'
                    : 'bg-surface text-cream/25 hover:text-cream/50'
                }`}
              >
                {tier.minQty}+ {t('product.units')}: {formatPrice(tier.price)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── CHARACTERISTICS: full width ───────────────────────────── */}
      {characteristics.length > 0 && (
        <div className="rounded-xl border border-primary/10 bg-surface-deep p-6">
          <h2 className="mb-4 text-[10px] font-semibold uppercase tracking-widest text-primary/50">
            Characteristics
          </h2>
          <div className="divide-y divide-primary/5">
            {characteristics.map((char, i) => (
              <div key={i} className="flex justify-between gap-4 py-3">
                <span className="text-sm text-cream/40">{char.label}</span>
                <span className="text-sm font-medium text-cream text-right">{char.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
