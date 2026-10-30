'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, ShoppingCart, Plus, Minus } from 'lucide-react';
import { Button } from '@zarify/ui';
import { QuantityInput } from '@/components/ui/quantity-input';
import { useCartStore } from '@/store/cart';
import { toast } from '@/store/toast';
import { productsApi, cartApi, type ProductDetail } from '@/lib/api';
import { trackAddToCart } from '@/lib/analytics';
import {
  ProductStatus,
  availableAxisValues,
  ceilToLot,
  characteristicNameText,
  characteristicValueText,
  roundToLot,
  stepLot,
} from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';
import { ProductMobile } from '@/components/product/ProductMobile';
import { MediaSlide, MediaThumb, sortedMedia } from '@/components/product/ProductMedia';
import { RatingSummary } from '@/components/rating/RatingStars';
import { useShell } from '@/components/shell/ShellProvider';

/** The app's product screen on phones; the two-column page on desktop. */
export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isMobile, ready } = useShell();
  if (!ready) return null;
  return isMobile ? <ProductMobile id={id} /> : <ProductDesktop id={id} />;
}

function ProductDesktop({ id }: { id: string }) {
  const { t, formatCatalogPrice, locale } = useI18n();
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

  // Name and description are resolved by the API, so a locale switch needs a
  // re-fetch — without re-seeding the quantity already chosen.
  useEffect(() => {
    if (!id || !product) return;
    productsApi.get(id).then(setProduct).catch(() => {});
  }, [locale]); // eslint-disable-line react-hooks/exhaustive-deps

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
  // An axis lists every value of its characteristic (all shoe sizes); the
  // matrix shows only those an orderable variant uses.
  const rowValues = rowAxis ? availableAxisValues(rowAxis, variants) : [];
  const colValues = colAxis ? availableAxisValues(colAxis, variants) : [];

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
      const label = variant.values.map((vv) => characteristicValueText(vv, locale)).join(' / ');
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
        const line = selectedLines.find((l) => l.id === variantId);
        trackAddToCart(product, qty, line ? { label: line.label, price: line.unitPrice } : null);
      }
      await syncCart();
      toast.success(`${product.name} ${t('product.addedToCart')}`, t('product.inCart'));
    } catch {
      toast.error(t('product.addToCartError'));
    } finally {
      setIsAddingVariants(false);
    }
  };

  const mediaItems = sortedMedia(product.media);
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
    setActiveMedia((prev) => (prev + dir + totalMedia) % totalMedia);

  const variantAxisIds = new Set(axes.map((a) => a.characteristicId));

  const characteristics: { label: string; value: string }[] = [
    ...product.characteristics
      .filter((c) => !variantAxisIds.has(c.characteristicId))
      .map((c) => {
        const value = characteristicValueText(c, locale);
        return { label: characteristicNameText(c, locale), value: c.unit ? `${value} ${c.unit}` : value };
      }),
    { label: t('product.minOrder') || 'Min. order', value: `${minQty} ${t('product.units')}` },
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

          {/* Main photo or video */}
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-primary/10 bg-surface-deep">
            {mediaItems[activeMedia] ? (
              <MediaSlide
                key={mediaItems[activeMedia].id}
                item={mediaItems[activeMedia]}
                alt={product.name}
                sizes="(min-width: 768px) 50vw, 100vw"
                priority
                active
              />
            ) : (
              <div className="flex h-full items-center justify-center text-cream/15">
                <ShoppingCart className="h-20 w-20" />
              </div>
            )}
            {totalMedia > 1 && (
              <button
                onClick={() => navigateMedia(-1)}
                aria-label="Previous image"
                className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-surface/80 border border-primary/20 text-cream/70 hover:text-primary hover:border-primary/50 backdrop-blur-sm transition-all"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            {totalMedia > 1 && (
              <button
                onClick={() => navigateMedia(1)}
                aria-label="Next image"
                className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-surface/80 border border-primary/20 text-cream/70 hover:text-primary hover:border-primary/50 backdrop-blur-sm transition-all"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
            {totalMedia > 1 && (
              // Over a video the counter moves up, clear of the player's controls.
              <div className={`pointer-events-none absolute ${mediaItems[activeMedia]?.type === 'video' ? 'top-3' : 'bottom-3'} right-3 rounded-full bg-surface/80 px-2 py-0.5 text-xs text-cream/40 backdrop-blur-sm tabular-nums`}>
                {activeMedia + 1} / {totalMedia}
              </div>
            )}
          </div>

          {/* Thumbnail strip */}
          {totalMedia > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {mediaItems.map((item, i) => (
                <button
                  key={item.id}
                  onClick={() => setActiveMedia(i)}
                  className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors ${
                    activeMedia === i ? 'border-primary' : 'border-primary/10 hover:border-primary/30'
                  }`}
                >
                  <MediaThumb item={item} sizes="64px" />
                </button>
              ))}
            </div>
          )}

        </div>

        {/* RIGHT — product info */}
        <div className="flex flex-col gap-4 rounded-2xl border border-primary/10 bg-surface-deep p-6">

          <h1 className="font-display text-2xl font-medium text-cream leading-snug">
            {product.name}
          </h1>

          {typeof product.rating === 'number' ? (
            <RatingSummary rating={product.rating} ratingCount={product.ratingCount} />
          ) : null}

          {product.categoryName && (
            <p className="text-xs text-cream/35 tracking-wide">{product.categoryName}</p>
          )}

          {product.description && (
            <div className="flex flex-col gap-1.5">
              <h2 className="text-sm font-semibold uppercase tracking-widest text-primary">
                {t('product.description')}
              </h2>
              <p className="text-sm leading-relaxed text-cream/50">{product.description}</p>
            </div>
          )}

          {/* Characteristics — right column, under description */}
          {characteristics.length > 0 && (
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-primary">
                {t('product.characteristics')}
              </h2>
              <div className="divide-y divide-primary/5">
                {characteristics.map((char, i) => (
                  <div key={i} data-testid="product-characteristic" className="flex justify-between gap-4 py-2.5">
                    <span className="text-sm text-cream/40">{char.label}</span>
                    <span className="text-sm font-medium text-cream text-right">{char.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ── VARIANT MATRIX: full width ─────────────────────────────── */}
      {hasVariants && rowAxis && (
        <div data-testid="variant-matrix" className="mb-6 rounded-2xl border border-primary/10 bg-surface-deep p-6">
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-widest text-primary">
            {t('product.variants')}
          </h2>
          <p className="mb-4 text-[10px] font-semibold uppercase tracking-widest text-cream/30">
            {colAxis
              ? `${characteristicNameText(rowAxis, locale)} × ${characteristicNameText(colAxis, locale)}`
              : characteristicNameText(rowAxis, locale)}
          </p>

          {rowValues.length === 0 ? (
            <p className="py-4 text-sm text-cream/40">{t('product.outOfStock')}</p>
          ) : (
            <div className="overflow-x-auto pb-2">
              <table className="text-sm">
                <thead>
                  <tr className="text-sm text-cream/70">
                    <th className="py-1 pr-6 text-left font-normal min-w-[110px]" />
                    {colAxis
                      ? colValues.map((cv) => (
                          <th key={cv.id} className="px-3 py-1 font-normal">
                            {characteristicValueText(cv, locale)}
                          </th>
                        ))
                      : <th className="px-3 py-1 text-right font-medium">{t('cart.qty')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {rowValues.map((rv) => (
                    <tr key={rv.id} data-testid="variant-row" className="border-t border-primary/5">
                      <td className="py-2 pr-6 text-cream/70 whitespace-nowrap">
                        {characteristicValueText(rv, locale)}
                      </td>
                      {(colAxis ? colValues : [null]).map((cv, ci) => {
                        const variant = findVariant(rv.id, cv?.id);
                        const disabled = !variant || variant.status !== ProductStatus.ACTIVE;
                        const variantMin = variant?.minOrderQty ?? 1;
                        const currentQty = variant ? (variantQty[variant.id] ?? 0) : 0;
                        return (
                          <td key={cv?.id ?? `c-${ci}`} className="px-2 py-1.5">
                            {disabled ? (
                              <div className="flex h-8 w-16 items-center justify-center">
                                <span className="text-cream/15">—</span>
                              </div>
                            ) : currentQty === 0 ? (
                              <button
                                onClick={() => variant && setVariantQty((prev) => ({ ...prev, [variant.id]: variantMin }))}
                                className="flex h-7 w-24 items-center justify-center rounded-md border border-primary/20 text-cream/35 transition-colors hover:border-primary/50 hover:text-primary"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            ) : (
                              <div className="flex items-center gap-1">
                                <button
                                  // One lot down; below one lot the variant leaves the selection.
                                  onClick={() => variant && setVariantQty((prev) => ({ ...prev, [variant.id]: currentQty <= variantMin ? 0 : stepLot(currentQty, variantMin, -1) }))}
                                  className="flex h-7 w-7 items-center justify-center rounded-md border border-primary/20 text-cream/40 transition-colors hover:border-primary/40 hover:text-cream"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  value={currentQty}
                                  onChange={(e) => {
                                    if (!variant) return;
                                    const raw = parseInt(e.target.value || '0', 10);
                                    if (!isNaN(raw) && raw >= 0) {
                                      setVariantQty((prev) => ({ ...prev, [variant.id]: raw }));
                                    }
                                  }}
                                  onBlur={(e) => {
                                    if (!variant) return;
                                    const raw = parseInt(e.target.value || '0', 10);
                                    // Whole lots only: a typed number rounds to the nearest lot.
                                    setVariantQty((prev) => ({
                                      ...prev,
                                      [variant.id]: isNaN(raw) || raw <= 0 ? 0 : roundToLot(raw, variantMin),
                                    }));
                                  }}
                                  className="w-8 rounded border border-primary/15 bg-surface px-1 py-0.5 text-center text-sm tabular-nums text-cream outline-none focus:border-primary/50 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                />
                                <button
                                  onClick={() => variant && setVariantQty((prev) => ({ ...prev, [variant.id]: stepLot(currentQty, variantMin, 1) }))}
                                  className="flex h-7 w-7 items-center justify-center rounded-md border border-primary/20 text-cream/40 transition-colors hover:border-primary/40 hover:text-cream"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── DISCOUNT BLOCK ───────────────────────────────────────────── */}
      {product.priceTiers && product.priceTiers.length > 0 && (() => {
        const currentTierIndex = hasVariants ? variantActiveTierIndex : activeTierIndex;
        // A tier from 50 with a lot of 12 starts paying off at 60.
        const handleTierClick = hasVariants ? undefined : (qty: number) => setQuantity(ceilToLot(qty, minQty));
        return (
          <div className="mb-6 rounded-2xl border border-primary/10 bg-surface-deep p-6">
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-primary">
                {t('product.volumePricingTitle')}
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleTierClick ? () => handleTierClick(minQty) : undefined}
                  disabled={!handleTierClick}
                  className={`rounded-full px-3 py-1 text-xs transition-colors ${handleTierClick ? 'cursor-pointer hover:ring-1 hover:ring-primary/40' : 'cursor-default'} ${
                    currentTierIndex === -1
                      ? 'bg-primary/20 text-primary'
                      : 'bg-surface-elevated text-cream/60'
                  }`}
                >
                  {minQty}+ {t('product.units')}: {formatCatalogPrice(product.basePrice)}
                </button>
                {product.priceTiers.map((tier, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={handleTierClick ? () => handleTierClick(tier.minQty) : undefined}
                    disabled={!handleTierClick}
                    className={`rounded-full px-3 py-1 text-xs transition-colors ${handleTierClick ? 'cursor-pointer hover:ring-1 hover:ring-primary/40' : 'cursor-default'} ${
                      i === currentTierIndex
                        ? 'bg-primary/20 text-primary'
                        : 'bg-surface-elevated text-cream/60'
                    }`}
                  >
                    {tier.minQty}+ {t('product.units')}: {formatCatalogPrice(tier.price)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── ORDER SUMMARY + CART ─────────────────────────────────────── */}
      <div className="mb-6 rounded-2xl border border-primary/10 bg-surface-deep p-6">

        <h2 className="mb-4 text-sm font-semibold uppercase tracking-widest text-primary">
          {t('product.orderSummaryTitle')}
        </h2>

        {hasVariants ? (
          selectedLines.length === 0 ? (
            <p className="py-6 text-center text-sm text-cream/25">
              {t('product.noneSelected')}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-primary/10 text-[11px] text-cream/40">
                  <th className="pb-2 w-8 text-left font-normal">№</th>
                  <th className="pb-2 text-left font-normal">{t('product.position')}</th>
                  <th className="pb-2 pr-3 text-right font-normal">{t('product.pricePerUnit')}</th>
                  <th className="pb-2 pr-3 text-right font-normal">{t('cart.qty')}</th>
                  <th className="pb-2 text-right font-normal">{t('product.lineTotal')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-primary/5">
                {selectedLines.map((line, idx) => (
                  <tr key={line.id}>
                    <td className="py-2.5 tabular-nums text-cream/30">{idx + 1}</td>
                    <td className="py-2.5 text-cream/70">{line.label}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-cream/50">
                      {formatCatalogPrice(line.unitPrice)}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-cream">
                      {line.qty} {t('product.units')}
                    </td>
                    <td className="py-2.5 text-right tabular-nums font-medium text-primary">
                      {formatCatalogPrice(line.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-primary/20">
                  <td colSpan={2} />
                  <td className="pt-4 pr-3 text-right text-sm font-semibold text-cream">
                    {t('cart.total')}
                  </td>
                  <td className="pt-4 pr-3 text-right tabular-nums text-sm text-cream">
                    {totalVariantQty} {t('product.units')}
                  </td>
                  <td className="pt-4 text-right">
                    <span className="text-base font-bold tabular-nums text-primary">
                      {formatCatalogPrice(totalVariantSubtotal)}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          )
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-primary/10 text-[11px] text-cream/40">
                <th className="pb-2 w-8 text-left font-normal">№</th>
                <th className="pb-2 text-left font-normal">{t('product.position')}</th>
                <th className="pb-2 pr-3 text-right font-normal">{t('product.pricePerUnit')}</th>
                <th className="pb-2 pr-3 text-right font-normal">{t('cart.qty')}</th>
                <th className="pb-2 text-right font-normal">{t('product.lineTotal')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-primary/5">
              <tr>
                <td className="py-2.5 tabular-nums text-cream/30">1</td>
                <td className="py-2.5 text-cream/70">{product.name}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums text-cream/50">
                  {formatCatalogPrice(effectivePrice)}
                </td>
                <td className="py-2.5 pr-3 text-right">
                  <div className="flex justify-end">
                    <QuantityInput value={quantity} lot={minQty} onChange={setQuantity} />
                  </div>
                </td>
                <td className="py-2.5 text-right tabular-nums font-medium text-primary">
                  {formatCatalogPrice(subtotal)}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-primary/20">
                <td colSpan={2} />
                <td className="pt-4 pr-3 text-right text-sm font-semibold text-cream">
                  {t('cart.total')}
                </td>
                <td className="pt-4 pr-3 text-right tabular-nums text-sm text-cream">
                  {quantity} {t('product.units')}
                </td>
                <td className="pt-4 text-right">
                  <span className="text-base font-bold tabular-nums text-primary">
                    {formatCatalogPrice(subtotal)}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        )}

        {/* Add to cart */}
        <div className="mt-6 border-t border-primary/10 pt-6">
          {hasVariants ? (
            <Button
              size="lg"
              className="w-full gap-2"
              disabled={totalVariantQty === 0 || isAddingVariants}
              onClick={addVariantsToCart}
            >
              <ShoppingCart className="h-5 w-5" />
              {isAddingVariants
                ? t('product.adding')
                : (t('product.addToCart') + (totalVariantQty > 0 ? ` (${totalVariantQty})` : ''))}
            </Button>
          ) : (
            <Button
              size="lg"
              className="w-full gap-2"
              disabled={!inStock}
              onClick={() => { addItem(product, quantity); }}
            >
              <ShoppingCart className="h-5 w-5" />
              {inStock ? t('product.addToCart') : t('product.outOfStock')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
