'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@zarify/ui';
import {
  ProductStatus,
  ceilToLot,
  characteristicValueText,
  orderableVariants,
  roundToLot,
  type ProductMediaItem,
} from '@zarify/shared-types';
import { MediaSlide, MediaThumb, sortedMedia } from '@/components/product/ProductMedia';
import { trackAddToCart } from '@/lib/analytics';
import { cartApi, productsApi, type ProductDetail } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { interpolate, isolateLTR } from '@/lib/format';
import {
  activeTierIndex,
  discountPercent,
  isDiscounted,
  lineTotal,
  resolveUnitPrice,
} from '@/lib/pricing';
import { useCartStore } from '@/store/cart';
import { useFavoritesStore } from '@/store/favorites';
import { toast } from '@/store/toast';
import { CatalogText } from '@/components/i18n/CatalogText';
import { RatingSummary } from '@/components/rating/RatingStars';
import { EmptyState } from '@/components/shell/EmptyState';
import { IonIcon } from '@/components/shell/IonIcon';
import { HeaderAction, StackHeader } from '@/components/shell/StackHeader';
import { Stepper } from '@/components/shell/Stepper';
import { StickyFooter } from '@/components/shell/StickyFooter';

interface ProductMobileProps {
  id: string;
}

type Variant = NonNullable<ProductDetail['variants']>[number];

/** Horizontal pager with dots: scroll-snap, like the app's ImageGallery. Photos and videos. */
function Gallery({ media, alt }: { media: ProductMediaItem[]; alt: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  // In a right-to-left session the pager scrolls into negative offsets, so
  // the page index is read from the magnitude and the target negated.
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    setIndex(Math.round(Math.abs(el.scrollLeft) / el.clientWidth));
  };

  const scrollTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const sign = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    el.scrollTo({ left: sign * i * el.clientWidth, behavior: 'smooth' });
  };

  if (media.length === 0) {
    return (
      <div className="flex aspect-square w-full items-center justify-center bg-surface-elevated">
        <IonIcon name="image-outline" size={64} className="text-muted" />
      </div>
    );
  }

  return (
    <div>
      <div
        ref={ref}
        onScroll={onScroll}
        className="no-scrollbar flex aspect-square w-full snap-x snap-mandatory overflow-x-auto bg-surface-elevated"
      >
        {media.map((item, i) => (
          <div key={item.id} className="relative h-full w-full shrink-0 snap-start">
            <MediaSlide item={item} alt={i === 0 ? alt : ''} sizes="100vw" priority={i === 0} active={i === index} />
          </div>
        ))}
      </div>
      {media.length > 1 ? (
        <>
          <div className="flex justify-center gap-1.5 pt-2.5" aria-hidden>
            {media.map((_, i) => (
              <span
                key={i}
                className={cn(
                  'motion-gallery-dot h-1.5 rounded-full',
                  i === index ? 'w-4 bg-primary' : 'w-1.5 bg-border-strong',
                )}
              />
            ))}
          </div>
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-4 pb-1 pt-3">
            {media.map((item, i) => (
              <button
                key={`thumb-${item.id}`}
                type="button"
                onClick={() => scrollTo(i)}
                className={cn(
                  'motion-thumb relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl border-2 bg-surface-elevated',
                  i === index ? 'is-active border-primary' : 'border-transparent',
                )}
                aria-current={i === index ? 'true' : undefined}
                aria-label={`${i + 1} / ${media.length}`}
              >
                <MediaThumb item={item} sizes="72px" />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

/**
 * The app's product screen: stack header with share + heart, gallery pager,
 * price at the selected quantity with the discount pill, the B2B minimum and
 * stock line, volume-discount chips, the "check the description" note, name,
 * description, product id — and the sticky footer with the stepper and the
 * three-line CTA. Products with variants list them as rows with their own
 * steppers; the CTA adds every chosen line.
 */
export function ProductMobile({ id }: ProductMobileProps) {
  const { t, formatCatalogPrice, locale } = useI18n();
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const syncCart = useCartStore((s) => s.syncWithServer);
  const cartItem = useCartStore((s) =>
    s.items.find((i) => i.productId === id && !i.variantId),
  );
  const isFavorite = useFavoritesStore((s) => s.items.some((p) => p.id === id));
  const toggleFavorite = useFavoritesStore((s) => s.toggle);

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [draftQty, setDraftQty] = useState(1);
  const [variantQty, setVariantQty] = useState<Record<string, number>>({});
  const [isAddingVariants, setIsAddingVariants] = useState(false);
  const seededFor = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setIsError(false);
    productsApi
      .get(id)
      .then((p) => {
        if (!active) return;
        setProduct(p);
        // Seed the draft quantity once per product — locale refetches must not reset it.
        if (seededFor.current !== p.id) {
          seededFor.current = p.id;
          setDraftQty(Math.max(1, p.minOrderQty ?? 1));
        }
      })
      .catch(() => {
        if (active) setIsError(true);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, locale, attempt]);

  const media = useMemo(() => sortedMedia(product?.media), [product]);

  if (isLoading && !product) {
    return (
      <div className="flex flex-1 flex-col">
        <StackHeader title="" backHref="/" />
        <div className="aspect-square w-full bg-surface-elevated animate-pulse-soft" />
        <div className="space-y-3 px-4 pt-4">
          <span className="block h-8 w-1/2 rounded-lg bg-surface-elevated animate-pulse-soft" />
          <span className="block h-4 w-2/3 rounded-lg bg-surface-elevated animate-pulse-soft" />
          <span className="mt-4 block h-24 rounded-xl bg-surface-elevated animate-pulse-soft" />
        </div>
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="flex flex-1 flex-col">
        <StackHeader title="" backHref="/" />
        <EmptyState
          icon="alert-circle-outline"
          title={t('shell.error')}
          action={
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="t-strong h-11 rounded-xl bg-primary px-6 text-[15px] text-ink">
              {t('shell.retry')}
            </button>
          }
        />
      </div>
    );
  }

  const inStock = product.status === ProductStatus.ACTIVE;
  const minQty = Math.max(1, product.minOrderQty ?? 1);
  const variants: Variant[] = product.variants ?? [];
  const hasVariants = variants.length > 0;
  // Only variants a buyer can order are listed; hidden or sold-out ones are not.
  const orderable = orderableVariants(variants);
  const quantity = cartItem ? cartItem.quantity : draftQty;
  const unitPrice = resolveUnitPrice(product, quantity);
  const discounted = isDiscounted(product, quantity);
  const discountPct = discountPercent(product, quantity);
  const total = lineTotal(product, quantity);
  const sortedTiers = [...(product.priceTiers ?? [])].sort((a, b) => a.minQty - b.minQty);
  const tierChips = [{ minQty, price: product.basePrice }, ...sortedTiers];
  const activeChip = activeTierIndex(product, quantity) + 1;
  const units = (count: number) => interpolate(t('shell.units'), { count });

  const totalVariantQty = Object.values(variantQty).reduce((s, n) => s + (n || 0), 0);
  const totalVariantSubtotal = Object.entries(variantQty).reduce((sum, [vid, qty]) => {
    const v = variants.find((x) => x.id === vid);
    return sum + (v?.price ?? 0) * (qty || 0);
  }, 0);

  const setQuantity = (next: number) => {
    const clamped = roundToLot(next, minQty);
    if (cartItem) {
      void updateQuantity(product.id, clamped, null);
    } else {
      setDraftQty(clamped);
    }
  };

  const handleRemove = () => {
    void removeItem(product.id, null);
    setDraftQty(minQty);
  };

  const handleAddToCart = () => {
    void addItem(product, quantity);
  };

  const handleFavorite = () => {
    const added = toggleFavorite(product);
    toast.info(t(added ? 'shell.favoritesAdded' : 'shell.favoritesRemoved'));
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, text: `${product.name} · ${product.sku}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.info(t('shell.productLinkCopied'));
    } catch {
      // The share sheet was dismissed, or the clipboard is unavailable.
    }
  };

  const addVariantsToCart = async () => {
    const lines = Object.entries(variantQty).filter(([, n]) => n > 0);
    if (lines.length === 0) return;
    setIsAddingVariants(true);
    try {
      for (const [variantId, qty] of lines) {
        await cartApi.addItem(product.id, qty, variantId);
        const variant = variants.find((v) => v.id === variantId);
        trackAddToCart(product, qty, variant ? { label: variantLabel(variant), price: variant.price } : null);
      }
      await syncCart();
      setVariantQty({});
      toast.success(t('shell.productAddedToCart'));
    } catch {
      toast.error(t('product.addToCartError'));
    } finally {
      setIsAddingVariants(false);
    }
  };

  const variantLabel = (v: Variant) => v.values.map((vv) => characteristicValueText(vv, locale)).join(' / ');

  const renderCta = () => {
    if (!inStock) {
      return (
        <div className="t-strong flex min-h-[52px] flex-1 items-center justify-center rounded-xl bg-surface-elevated px-3 text-base text-cream-dim" aria-disabled>
          {t('shell.outOfStock')}
        </div>
      );
    }
    if (hasVariants) {
      return (
        <button
          type="button"
          onClick={addVariantsToCart}
          disabled={totalVariantQty === 0 || isAddingVariants}
          className="motion-cta t-strong flex min-h-[52px] flex-1 flex-col items-center justify-center rounded-xl bg-primary px-3 py-1 text-ink disabled:bg-surface-elevated disabled:text-cream-dim"
        >
          <span className="text-[15px] leading-[18px]">
            {t('shell.productAddToCart')}
            {totalVariantQty > 0 ? ` (${totalVariantQty})` : ''}
          </span>
          {totalVariantQty > 0 ? (
            <span className="t-price text-base leading-5 text-ink">{formatCatalogPrice(totalVariantSubtotal)}</span>
          ) : null}
        </button>
      );
    }
    if (cartItem) {
      return (
        <button
          type="button"
          onClick={() => router.push('/cart')}
          data-testid="go-to-cart"
          className="motion-cta t-strong flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-[17px] text-ink"
        >
          {t('shell.productGoToCart')}
          <IonIcon name="chevron-forward" size={18} className="rtl:-scale-x-100" />
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={handleAddToCart}
        aria-label={`${t('shell.productAddToCart')}, ${formatCatalogPrice(total)}`}
        data-testid="add-to-cart"
        className="motion-cta flex min-h-[52px] flex-1 flex-col items-center justify-center rounded-xl bg-primary px-3 py-1 text-ink"
      >
        {/* Stacked: label / total / "qty × unit", so an 8-digit amount never truncates. */}
        <span className="t-strong text-[15px] leading-[18px]">{t('shell.productAddToCart')}</span>
        <span className="t-price text-base leading-5 text-ink">{formatCatalogPrice(total)}</span>
        <span className="t-label text-[11px] leading-[14px] opacity-70">
          {interpolate(t('shell.productPerUnitLine'), { qty: quantity, price: formatCatalogPrice(unitPrice) })}
        </span>
      </button>
    );
  };

  return (
    <div className="flex flex-1 flex-col">
      <StackHeader
        title={<CatalogText text={product.name} textLang={product.nameLang} />}
        backHref="/"
        right={
          <>
            <HeaderAction icon="share-outline" label={t('shell.productShare')} onClick={handleShare} />
            <HeaderAction
              icon={isFavorite ? 'heart' : 'heart-outline'}
              label={t(isFavorite ? 'shell.favoritesRemoveLabel' : 'shell.favoritesAddLabel')}
              onClick={handleFavorite}
              active={isFavorite}
            />
          </>
        }
      />

      <Gallery media={media} alt={product.name} />

      {/* Price at the selected quantity + "/pc" + discount pill; the second
          line carries the B2B minimum and the stock state. */}
      <div className="px-4 pt-4">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="t-price text-[30px] leading-9 tracking-tight">{formatCatalogPrice(unitPrice)}</span>
          <span className="t-label text-base text-cream-dim">{t('shell.perUnit')}</span>
          {discounted && discountPct > 0 ? (
            <span className="t-title self-center rounded-full bg-primary/20 px-2 py-0.5 text-xs text-primary-light">
              {isolateLTR(interpolate(t('shell.discountPct'), { pct: discountPct }))}
            </span>
          ) : null}
        </div>
        <p className="t-body mt-1.5 text-[13px] text-cream-dim">
          {interpolate(t('shell.stockLinePrefix'), { units: units(minQty) })}
          <span className={cn(!inStock && 't-label text-error')}>
            {inStock ? t('shell.inStock') : t('shell.outOfStock')}
          </span>
        </p>
      </div>

      {sortedTiers.length > 0 ? (
        <div className="mx-4 mt-3.5 rounded-xl bg-surface-elevated p-4">
          <h2 className="t-strong text-base text-cream">{t('shell.volumeTitle')}</h2>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {tierChips.map((tier, i) => {
              const active = i === activeChip;
              return (
                <button
                  key={`${tier.minQty}-${tier.price}`}
                  type="button"
                  // A tier from 50 with a lot of 12 starts paying off at 60.
                  onClick={() => !hasVariants && setQuantity(ceilToLot(tier.minQty, minQty))}
                  aria-pressed={active}
                  className={cn(
                    't-label min-h-11 rounded-xl border-[1.5px] px-3 py-2.5 text-[13px] tabular-nums transition-colors',
                    active
                      ? 'border-primary bg-primary/10 text-primary-light'
                      : 'border-border bg-surface text-cream',
                  )}
                >
                  {interpolate(t('shell.tierChip'), { units: units(tier.minQty), price: formatCatalogPrice(tier.price) })}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {hasVariants ? (
        <div className="mx-4 mt-3.5 rounded-xl bg-surface-elevated p-4">
          <h2 className="t-strong text-base text-cream">{t('shell.productVariants')}</h2>
          {orderable.length === 0 ? (
            <p className="t-body mt-2 text-[13px] text-cream-dim">{t('shell.outOfStock')}</p>
          ) : null}
          <ul className="mt-2 divide-y divide-border">
            {orderable.map((v) => {
              const vMin = Math.max(1, v.minOrderQty ?? 1);
              const qty = variantQty[v.id] ?? 0;
              return (
                <li key={v.id} data-testid="variant-row" className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="t-label truncate text-sm text-cream">{variantLabel(v)}</p>
                    <p className="t-price text-[13px]">{formatCatalogPrice(v.price)}</p>
                  </div>
                  {qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => setVariantQty((prev) => ({ ...prev, [v.id]: vMin }))}
                      aria-label={`${t('shell.productAddToCart')}: ${variantLabel(v)}`}
                      className="flex h-10 w-11 items-center justify-center rounded-[10px] border border-border bg-surface text-cream"
                    >
                      <IonIcon name="add" size={22} />
                    </button>
                  ) : (
                    <Stepper
                      size="row"
                      value={qty}
                      lot={vMin}
                      inCart
                      onChange={(next) => setVariantQty((prev) => ({ ...prev, [v.id]: next }))}
                      onRemove={() => setVariantQty((prev) => ({ ...prev, [v.id]: 0 }))}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="mx-4 mt-3.5 flex gap-3 rounded-xl bg-surface-elevated p-4">
        <IonIcon name="information-circle-outline" size={22} className="shrink-0 text-cream" />
        <div className="min-w-0 flex-1">
          <p className="t-strong mb-1.5 text-base text-cream">{t('shell.productCheckTitle')}</p>
          <p className="t-body text-[13px] leading-[19px] text-cream-dim">{t('shell.productCheckBody')}</p>
        </div>
      </div>

      <div className="space-y-2.5 px-4 pb-2 pt-[18px]">
        <h1 className="t-strong text-[22px] leading-7 text-cream">
          <CatalogText text={product.name} textLang={product.nameLang} />
        </h1>
        {typeof product.rating === 'number' ? (
          <RatingSummary rating={product.rating} ratingCount={product.ratingCount} />
        ) : null}
        {product.description?.trim() ? (
          <p className="t-body whitespace-pre-line text-[15px] leading-6 text-cream-dim">
            <CatalogText text={product.description} textLang={product.descriptionLang} />
          </p>
        ) : null}
      </div>

      <div className="px-4 pb-6 pt-2.5">
        <p className="t-body mb-0.5 text-[13px] text-cream-dim">{t('shell.productId')}</p>
        <p className="t-title select-all text-base text-cream">{product.sku}</p>
      </div>

      <StickyFooter>
        <div className="flex items-center gap-3">
          {inStock && !hasVariants ? (
            <Stepper
              value={quantity}
              lot={minQty}
              inCart={Boolean(cartItem)}
              onChange={setQuantity}
              onRemove={handleRemove}
            />
          ) : null}
          {renderCta()}
        </div>
      </StickyFooter>
    </div>
  );
}
