'use client';

import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@zarify/ui';
import { ProductStatus } from '@zarify/shared-types';
import { useCartStore } from '@/store/cart';
import { useFavoritesStore } from '@/store/favorites';
import { toast } from '@/store/toast';
import { useI18n } from '@/lib/i18n';
import { interpolate } from '@/lib/format';
import { minUnitPrice } from '@/lib/pricing';
import { formatRating } from '@/lib/rating';
import type { Product } from '@/lib/api';
import { CatalogText } from '@/components/i18n/CatalogText';
import { StarGlyph } from '@/components/rating/RatingStars';
import { IonIcon } from '@/components/shell/IonIcon';
import { useShell } from '@/components/shell/ShellProvider';

interface ProductCardProps {
  product: Product;
  /** 'home' shows the category line under the name; 'compact' hides it. */
  variant?: 'home' | 'compact';
  /** First row of a grid above the fold. */
  priority?: boolean;
}

/**
 * Catalog card, mirroring the app's ProductCard: portrait image (aspect
 * 0.86) with a round gold quick-add button and a heart in the corners; under
 * it "from {best tier price}", then "from {minQty} pcs", the name, and a
 * muted category line.
 *
 * The text block is fixed-height so grid rows never jump — every line owns
 * an explicit height: price 20, min-qty 14, name 38 (2 × 19), category 14,
 * with a 6 px top pad and 2 px gaps. ProductCardSkeleton reserves the same
 * rows. One card for every breakpoint; desktop grids just show more columns.
 */
export function ProductCard({ product, variant = 'home', priority = false }: ProductCardProps) {
  const { t, formatCatalogPrice, locale } = useI18n();
  const { isMobile } = useShell();
  const addItem = useCartStore((s) => s.addItem);
  const isFavorite = useFavoritesStore((s) => s.items.some((p) => p.id === product.id));
  const toggleFavorite = useFavoritesStore((s) => s.toggle);

  const inStock = product.status === ProductStatus.ACTIVE;
  const hasTiers = (product.priceTiers?.length ?? 0) > 0;
  const minQty = Math.max(1, product.minOrderQty ?? 1);
  const imageUrl = product.thumbnailUrl ?? undefined;
  const category = product.subcategoryName ?? product.categoryName ?? '';
  // Products saved on the device before ratings existed (favorites, cart) carry none: no chip.
  const rating = typeof product.rating === 'number' ? formatRating(product.rating, locale) : null;

  const handleFavorite = () => {
    const added = toggleFavorite(product);
    toast.info(t(added ? 'shell.favoritesAdded' : 'shell.favoritesRemoved'));
  };

  const handleQuickAdd = () => {
    void addItem(product, minQty);
  };

  return (
    <article className="relative flex flex-col" data-testid="product-card">
      <div className="relative aspect-[0.86] w-full overflow-hidden rounded-[14px] border border-border bg-surface-elevated">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt=""
            fill
            priority={priority}
            sizes="(max-width: 767px) 50vw, (max-width: 1279px) 25vw, 16vw"
            className="object-cover"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/placeholders/product.svg"
            alt=""
            className="h-full w-full object-cover opacity-80"
          />
        )}

        {!inStock && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60">
            <span className="t-label rounded-full bg-surface px-3 py-1 text-xs text-cream-dim">
              {t('shell.outOfStock')}
            </span>
          </div>
        )}

        {/* The whole tile opens the product; the two round buttons sit above it. */}
        <Link
          href={`/product/${product.id}`}
          target={isMobile ? undefined : '_blank'}
          rel={isMobile ? undefined : 'noopener noreferrer'}
          aria-label={rating ? `${product.name}, ${interpolate(t('rating.a11y'), { value: rating })}` : product.name}
          className="absolute inset-0 z-[1] rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        />

        {rating ? (
          // Bottom start corner (the heart and the cart button own the others);
          // clicks pass through to the product link underneath.
          <span
            aria-hidden="true"
            data-testid="rating-chip"
            className="t-strong pointer-events-none absolute bottom-2 start-2 z-[2] flex h-6 items-center gap-1 rounded-full bg-surface-deep/[0.72] pe-2 ps-1.5 text-xs tabular-nums text-cream"
          >
            <StarGlyph size={13} className="text-primary-light" />
            {rating}
          </span>
        ) : null}

        <button
          type="button"
          onClick={handleFavorite}
          aria-label={t(isFavorite ? 'shell.favoritesRemoveLabel' : 'shell.favoritesAddLabel')}
          aria-pressed={isFavorite}
          data-testid="favorite-toggle"
          className="absolute end-2 top-2 z-[2] flex h-[34px] w-[34px] items-center justify-center rounded-full bg-surface-deep/[0.65] transition-transform active:scale-90"
        >
          <IonIcon
            name={isFavorite ? 'heart' : 'heart-outline'}
            size={20}
            className={isFavorite ? 'text-primary' : 'text-cream'}
          />
        </button>

        <button
          type="button"
          onClick={handleQuickAdd}
          disabled={!inStock}
          aria-label={t('shell.productAddToCart')}
          data-testid="quick-add"
          className={cn(
            'absolute bottom-2 end-2 z-[2] flex h-[42px] w-[42px] items-center justify-center rounded-full transition-transform active:scale-90',
            inStock
              ? 'bg-primary text-ink shadow-[0_4px_12px_rgba(212,175,55,0.45)]'
              : 'bg-surface-elevated text-muted',
          )}
        >
          <IonIcon name="cart-outline" size={20} />
        </button>
      </div>

      <div className="flex flex-col gap-0.5 pt-1.5">
        <p className="t-price h-5 truncate text-base leading-5">
          {hasTiers ? (
            <span className="t-body text-xs text-cream-dim">{t('shell.from')} </span>
          ) : null}
          {formatCatalogPrice(minUnitPrice(product))}
        </p>
        <p className="t-body h-3.5 truncate text-[11px] leading-[14px] text-cream-dim">
          {interpolate(t('shell.fromUnits'), {
            units: interpolate(t('shell.units'), { count: minQty }),
          })}
        </p>
        <p className="t-label line-clamp-2 h-[38px] text-sm leading-[19px] text-cream">
          <CatalogText text={product.name} textLang={product.nameLang} />
        </p>
        {variant === 'home' ? (
          <p className="t-body h-3.5 truncate text-[11px] leading-[14px] text-cream-dim">
            {category || ' '}
          </p>
        ) : null}
      </div>
    </article>
  );
}
