'use client';

import { cn } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { interpolate } from '@/lib/format';
import { formatRating, ratingCountLabel, starFill } from '@/lib/rating';

const STAR_PATH = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z';
const STARS = [0, 1, 2, 3, 4] as const;

/** One solid star in the current text color. Decorative. */
export function StarGlyph({ size, className }: { size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" className={className}>
      <path d={STAR_PATH} />
    </svg>
  );
}

/**
 * Five read-only stars for a product's score: a grey star under a gold copy
 * clipped to the filled share (4.8 = four full and 80 % of the fifth).
 */
export function RatingStars({ value, size = 16, className }: { value: number; size?: number; className?: string }) {
  return (
    <span className={cn('inline-flex gap-0.5', className)} aria-hidden="true">
      {STARS.map((index) => (
        <span key={index} className="relative block shrink-0" style={{ width: size, height: size }}>
          <StarGlyph size={size} className="absolute inset-0 text-border-strong" />
          <span className="absolute inset-y-0 start-0 overflow-hidden" style={{ width: `${starFill(value, index) * 100}%` }}>
            <StarGlyph size={size} className="text-primary" />
          </span>
        </span>
      ))}
    </span>
  );
}

/**
 * Stars, the score and, once buyers have rated, how many ratings there are.
 * The count stays hidden at zero: the shop baseline is never presented as
 * buyers' ratings.
 */
export function RatingSummary({ rating, ratingCount }: { rating: number; ratingCount?: number }) {
  const { t, locale } = useI18n();
  const value = formatRating(rating, locale);
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="img"
      aria-label={interpolate(t('rating.a11y'), { value })}
      data-testid="product-rating"
    >
      <RatingStars value={rating} />
      <span className="t-strong text-[15px] tabular-nums text-cream">{value}</span>
      {ratingCount ? (
        <span className="t-body text-sm text-cream-dim">· {ratingCountLabel(t, locale, ratingCount)}</span>
      ) : null}
    </div>
  );
}
