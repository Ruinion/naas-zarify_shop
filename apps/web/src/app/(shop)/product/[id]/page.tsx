'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { QuantityInput } from '@/components/ui/quantity-input';
import { useCartStore } from '@/store/cart';
import { productsApi, cartApi, type ProductDetail } from '@/lib/api';
import { ProductStatus } from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';

export default function ProductDetailPage() {
  const { t, formatPrice } = useI18n();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const syncCart = useCartStore((s) => s.syncWithServer);
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [activeMedia, setActiveMedia] = useState(0);
  const [variantQty, setVariantQty] = useState<Record<string, number>>({});
  const [isAddingVariants, setIsAddingVariants] = useState(false);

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

  const inStock = product.status === ProductStatus.ACTIVE;
  const minQty = product.minOrderQty ?? 1;

  const hasVariants = product.variants && product.variants.length > 0;
  const variants = product.variants ?? [];
  const axes = product.variantAxes ?? [];
  const rowAxis = axes[0];
  const colAxis = axes[1];

  const findVariant = (rowValueId: string, colValueId?: string) => {
    return variants.find((v) => {
      const rowMatch = v.values.some(
        (vv) => vv.characteristicId === rowAxis?.characteristicId && vv.valueId === rowValueId,
      );
      if (!rowMatch) return false;
      if (!colAxis || !colValueId) return v;
      return v.values.some(
        (vv) => vv.characteristicId === colAxis.characteristicId && vv.valueId === colValueId,
      );
    }) ?? null;
  };

  const totalVariantQty = Object.values(variantQty).reduce((s, n) => s + (n || 0), 0);
  const totalVariantSubtotal = Object.entries(variantQty).reduce((sum, [vid, qty]) => {
    if (!qty) return sum;
    const v = variants.find((x) => x.id === vid);
    return sum + (v?.price ?? 0) * qty;
  }, 0);

  // Lines for order summary — only variants with qty > 0
  const selectedLines = Object.entries(variantQty)
    .filter(([, qty]) => qty > 0)
    .map(([vid, qty]) => {
      const variant = variants.find((v) => v.id === vid);
      if (!variant) return null;
      const label = variant.values.map((vv) => vv.valueRu ?? vv.value).join(' / ');
      return { id: vid, label, qty, unitPrice: variant.price, total: variant.price * qty };
    })
    .filter((l): l is NonNullable<typeof l> => l !== null);

  const addVariantsToCart = async () => {
    if (!product) return;
    const lines = Object.entries(variantQty).filter(([, n]) => n > 0);
    if (lines.length === 0) return;
    setIsAddingVariants(true);
    try {
      for (const [variantId, qty] of lines) {
        await cartApi.addItem(product.id, qty, variantId);
      }
      await syncCart();
      router.push('/cart');
    } catch {
      // keep selections on failure
    } finally {
      setIsAddingVariants(false);
    }
  };

  const mediaItems = product.media.map((m) => m.url);
  const totalMedia = mediaItems.length;

  const effectivePrice =
    product.priceTiers
      ?.filter((tier) => quantity >= tier.minQty)
      .sort((a, b) => b.minQty - a.minQty)[0]?.price ?? product.basePrice;

  const subtotal = effectivePrice * quantity;

  const activeTierIndex =
    product.priceTiers
      ?.map((tier, i) => ({ minQty: tier.minQty, i }))
      .filter(({ minQty }) => quantity >= minQty)
      .sort((a, b) => b.minQty - a.minQty)[0]?.i ?? -1;

  // Active discount tier based on total variant qty selected
  const variantActiveTierIndex =
    product.priceTiers
      ?.map((tier, i) => ({ minQty: tier.minQty, i }))
      .filter(({ minQty }) => totalVariantQty >= minQty)
      .sort((a, b) => b.minQty - a.minQty)[0]?.i ?? -1;

  const navigateMedia = (dir: -1 | 1) =>
    setActiveMedia((prev) => Math.max(0, Math.min(totalMedia - 1, prev + dir)));

  const characteristics: { label: string; value: string }[] = [
    ...(product.categoryName ? [{ label: 'Category', value: product.categoryName }] : []),
    { label: 'In stock', value: `${product.stock} ${t('product.units')}` },
    ...(minQty > 1 ? [{ label: 'Min. order', value: `${minQty} ${t('product.units')}` }] : []),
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

        {/* LEFT — media gallery + characteristics */}
        <div className="space-y-4">

          {/* Main photo */}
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
                    activeMedia === i ? 'border-primary' : 'border-primary/10 hover:border-primary/30'
                  }`}
                >
                  <Image src={img} alt="" fill className="object-cover" />
                </button>
              ))}
            </div>
          )}

          {/* Characteristics — left column, under photos */}
          {characteristics.length > 0 && (
            <div className="rounded-xl border border-primary/10 bg-surface-deep p-4">
              <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-primary/50">
                Characteristics
              </h2>
              <div className="divide-y divide-primary/5">
                {characteristics.map((char, i) => (
                  <div key={i} className="flex justify-between gap-4 py-2.5">
                    <span className="text-sm text-cream/40">{char.label}</span>
                    <span className="text-sm font-medium text-cream text-right">{char.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT — product info */}
        <div className="flex flex-col gap-4 rounded-2xl border border-primary/10 bg-surface-deep p-6">

          <h1 className="font-display text-2xl font-medium text-cream leading-snug">
            {product.name}
          </h1>

          {product.categoryName && (
            <p className="text-xs text-cream/35 tracking-wide">{product.categoryName}</p>
          )}

          {product.description && (
            <p className="text-sm leading-relaxed text-cream/50">{product.description}</p>
          )}

          {/* Non-variant: qty + price tiers + subtotal + cart */}
          {!hasVariants && (
            <div className="mt-auto flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-cream/40">Qty</span>
                  <QuantityInput value={quantity} min={minQty} onChange={setQuantity} />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-sm text-cream/40">per unit</span>
                  <span className="text-xl font-semibold tabular-nums text-primary">
                    {formatPrice(effectivePrice)}
                  </span>
                </div>
                <div className="hidden items-baseline gap-2 sm:flex">
                  <span className="text-cream/20">=</span>
                  <span className="text-xl font-bold tabular-nums text-cream">
                    {formatPrice(subtotal)}
                  </span>
                </div>
              </div>

              {product.priceTiers && product.priceTiers.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity(minQty)}
                    className={`rounded-full px-3 py-1 text-xs transition-colors cursor-pointer hover:ring-1 hover:ring-primary/40 ${
                      activeTierIndex === -1 ? 'bg-primary/20 text-primary' : 'bg-surface text-cream/25 hover:text-cream/50'
                    }`}
                  >
                    Base: {formatPrice(product.basePrice)}
                  </button>
                  {product.priceTiers.map((tier, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setQuantity(tier.minQty)}
                      className={`rounded-full px-3 py-1 text-xs transition-colors cursor-pointer hover:ring-1 hover:ring-primary/40 ${
                        i === activeTierIndex ? 'bg-primary/20 text-primary' : 'bg-surface text-cream/25 hover:text-cream/50'
                      }`}
                    >
                      {tier.minQty}+ {t('product.units')}: {formatPrice(tier.price)}
                    </button>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-primary/15 bg-surface p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-cream">Subtotal</span>
                  <span className="text-xl font-semibold tabular-nums text-primary">
                    {formatPrice(subtotal)}
                  </span>
                </div>
              </div>

              <Button
                size="lg"
                className="w-full gap-2"
                disabled={!inStock}
                onClick={() => { addItem(product, quantity); router.push('/cart'); }}
              >
                <ShoppingCart className="h-5 w-5" />
                {inStock ? t('product.addToCart') : t('product.outOfStock')}
              </Button>

              <p className="text-center text-xs text-cream/25">
                {inStock ? `${product.stock} ${t('product.inStock')}` : t('product.unavailable')}
                {minQty > 1 && ` · ${t('product.minOrder')} ${minQty} ${t('product.units')}`}
              </p>
            </div>
          )}

          {/* Variant: stock hint only */}
          {hasVariants && (
            <p className="mt-auto text-xs text-cream/25">
              {inStock ? `${product.stock} ${t('product.inStock')}` : t('product.unavailable')}
              {minQty > 1 && ` · ${t('product.minOrder')} ${minQty} ${t('product.units')}`}
            </p>
          )}
        </div>
      </div>

      {/* ── VARIANT MATRIX: full width ─────────────────────────────── */}
      {hasVariants && rowAxis && (
        <div className="mb-6 rounded-2xl border border-primary/10 bg-surface-deep p-6">
          <p className="mb-4 text-[10px] font-semibold uppercase tracking-widest text-cream/30">
            {colAxis
              ? `${rowAxis.characteristicNameRu ?? rowAxis.characteristicName} × ${colAxis.characteristicNameRu ?? colAxis.characteristicName}`
              : (rowAxis.characteristicNameRu ?? rowAxis.characteristicName)}
          </p>

          <div className="overflow-x-auto">
            <table className="text-sm">
              <thead>
                <tr className="text-[11px] text-cream/40">
                  <th className="py-1 pr-6 text-left font-normal min-w-[110px]" />
                  {colAxis
                    ? colAxis.values.map((cv) => (
                        <th key={cv.id} className="px-3 py-1 font-medium">
                          {cv.valueRu ?? cv.value}
                        </th>
                      ))
                    : <th className="px-3 py-1 text-right font-medium">{t('product.qty') || 'Qty'}</th>}
                </tr>
              </thead>
              <tbody>
                {rowAxis.values.map((rv) => (
                  <tr key={rv.id} className="border-t border-primary/5">
                    <td className="py-2 pr-6 text-cream/70 whitespace-nowrap">
                      {rv.valueRu ?? rv.value}
                    </td>
                    {(colAxis ? colAxis.values : [null]).map((cv, ci) => {
                      const variant = findVariant(rv.id, cv?.id);
                      const disabled = !variant || variant.status !== ProductStatus.ACTIVE;
                      const variantMin = variant?.minOrderQty ?? 1;
                      const currentQty = variant ? (variantQty[variant.id] ?? 0) : 0;
                      return (
                        <td key={cv?.id ?? `c-${ci}`} className="px-2 py-1.5">
                          <div className="flex flex-col items-center gap-0.5">
                            <input
                              type="number"
                              min={0}
                              disabled={disabled}
                              value={currentQty}
                              onChange={(e) => {
                                if (!variant) return;
                                let n = Math.max(0, parseInt(e.target.value || '0', 10));
                                if (n > 0 && n < variantMin) {
                                  const prev = variantQty[variant.id] ?? 0;
                                  n = prev >= variantMin ? 0 : variantMin;
                                }
                                setVariantQty((prev) => ({ ...prev, [variant.id]: n }));
                              }}
                              className="w-16 rounded-md border border-primary/15 bg-surface px-2 py-1 text-center tabular-nums text-cream disabled:opacity-30 focus:outline-none focus:border-primary/60"
                            />
                            {!disabled && variantMin > 1 && (
                              <span className="text-[9px] tabular-nums text-cream/30">
                                min {variantMin}
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── ORDER SUMMARY + DISCOUNT + CART ────────────────────────── */}
      {hasVariants && (
        <div className="mb-6 rounded-2xl border border-primary/10 bg-surface-deep p-6">

          {/* Summary table */}
          <h2 className="mb-4 text-[10px] font-semibold uppercase tracking-widest text-primary/50">
            Order Summary
          </h2>

          {selectedLines.length === 0 ? (
            <p className="py-6 text-center text-sm text-cream/25">
              {t('product.selectVariants') || 'Select quantities in the table above'}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-primary/10 text-[11px] text-cream/40">
                  <th className="pb-2 text-left font-normal">
                    {t('product.variant') || 'Variant'}
                  </th>
                  <th className="pb-2 pr-3 text-right font-normal">
                    {t('product.qty') || 'Qty'}
                  </th>
                  <th className="pb-2 pr-3 text-right font-normal">
                    {t('product.unitPrice') || 'Unit price'}
                  </th>
                  <th className="pb-2 text-right font-normal">
                    {t('product.total') || 'Total'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-primary/5">
                {selectedLines.map((line) => (
                  <tr key={line.id}>
                    <td className="py-2.5 text-cream/70">{line.label}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-cream">
                      {line.qty} {t('product.units')}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-cream/50">
                      {formatPrice(line.unitPrice)}
                    </td>
                    <td className="py-2.5 text-right tabular-nums font-medium text-primary">
                      {formatPrice(line.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-primary/20">
                  <td colSpan={2} className="pt-4 text-sm text-cream/40">
                    {totalVariantQty} {t('product.units')}
                  </td>
                  <td className="pt-4 pr-3 text-right text-sm font-semibold text-cream">
                    Subtotal
                  </td>
                  <td className="pt-4 text-right">
                    <span className="text-2xl font-bold tabular-nums text-primary">
                      {formatPrice(totalVariantSubtotal)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {/* Volume discount block */}
          {product.priceTiers && product.priceTiers.length > 0 && (
            <div className="mt-5 border-t border-primary/10 pt-5">
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-cream/25">
                {t('product.volumeDiscount') || 'Volume Discount'}
              </p>
              <div className="flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs ${
                    variantActiveTierIndex === -1
                      ? 'bg-primary/20 text-primary'
                      : 'bg-surface text-cream/25'
                  }`}
                >
                  Base: {formatPrice(product.basePrice)}
                </span>
                {product.priceTiers.map((tier, i) => (
                  <span
                    key={i}
                    className={`rounded-full px-3 py-1 text-xs ${
                      i === variantActiveTierIndex
                        ? 'bg-primary/20 text-primary'
                        : 'bg-surface text-cream/25'
                    }`}
                  >
                    {tier.minQty}+ {t('product.units')}: {formatPrice(tier.price)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Add to cart */}
          <div className="mt-6 border-t border-primary/10 pt-6">
            <Button
              size="lg"
              className="w-full gap-2"
              disabled={totalVariantQty === 0 || isAddingVariants}
              onClick={addVariantsToCart}
            >
              <ShoppingCart className="h-5 w-5" />
              {isAddingVariants
                ? (t('product.adding') || 'Adding…')
                : (t('product.addToCart') + (totalVariantQty > 0 ? ` (${totalVariantQty})` : ''))}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
