import { ratingCountForm } from '@zarify/shared-types';
import { interpolate } from '@/lib/format';

export { formatRating, rateableProducts, RATING_MAX } from '@zarify/shared-types';

const COUNT_KEYS = {
  one: 'rating.countOne',
  few: 'rating.countFew',
  many: 'rating.countMany',
} as const;

/** "3 оценки" / "1 rating": how many real buyer ratings stand behind a score. */
export function ratingCountLabel(t: (key: string) => string, locale: string, count: number): string {
  return interpolate(t(COUNT_KEYS[ratingCountForm(locale, count)]), { n: count });
}

/** How much of the star at `index` (0–4) is gold for a score: 0 empty, 1 full. */
export function starFill(score: number, index: number): number {
  return Math.min(1, Math.max(0, score - index));
}
