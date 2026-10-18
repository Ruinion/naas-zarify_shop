// ─── Product rating (1–5) ───
//
// Every product starts from a shop baseline between 4.70 and 4.90, drawn once
// when the product is created (a database default). Buyers rate a product
// after an order with it is delivered: one rating per buyer per product, which
// they can change. The score shown on cards and product pages blends the two:
// the baseline weighs as much as RATING_BASELINE_WEIGHT buyer ratings, so the
// first real ratings move it gradually and many ratings dominate it.
//
// `ratingCount` on the wire counts real buyer ratings only; the baseline is
// never presented as ratings that buyers gave.

export const RATING_MIN = 1;
export const RATING_MAX = 5;
/** How many buyer ratings the shop baseline is worth in the blend. */
export const RATING_BASELINE_WEIGHT = 10;

/** The score buyers see: baseline blended with their ratings, one decimal, 1–5. */
export function productRating(base: number, sum: number, count: number): number {
  const raw = (base * RATING_BASELINE_WEIGHT + sum) / (RATING_BASELINE_WEIGHT + Math.max(0, count));
  const clamped = Math.min(RATING_MAX, Math.max(RATING_MIN, raw));
  return Math.round(clamped * 10) / 10;
}

/** A buyer's rating: a whole number of stars from 1 to 5. */
export function isRatingValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= RATING_MIN && value <= RATING_MAX;
}

/**
 * "4,8" for Russian, Turkish and Spanish readers, "4.8" for English and
 * Persian (Latin digits, like the prices next to it).
 */
export function formatRating(value: number, lang: string): string {
  const text = value.toFixed(1);
  return lang === 'ru' || lang === 'tr' || lang === 'es' ? text.replace('.', ',') : text;
}

/**
 * Which form "N ratings" takes. Russian has three (1 оценка, 3 оценки,
 * 5 оценок), English and Spanish two (1 valoración, 5 valoraciones); Turkish
 * and Persian keep the noun singular after a number. Neither client ships a
 * plural engine (Hermes has no Intl.PluralRules), so the rule lives here.
 */
export type RatingCountForm = 'one' | 'few' | 'many';

export function ratingCountForm(lang: string, count: number): RatingCountForm {
  const n = Math.abs(Math.trunc(count));
  if (lang === 'ru') {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return 'one';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
    return 'many';
  }
  if (lang === 'en' || lang === 'es') return n === 1 ? 'one' : 'many';
  return 'many';
}

/** Body of PUT /products/:id/rating. */
export interface RateProductDto {
  /** 1–5 stars. */
  value: number;
}

/** Answer of PUT /products/:id/rating: the product's new score. */
export interface ProductRatingResult {
  productId: string;
  rating: number;
  /** Real buyer ratings, the one just given included. */
  ratingCount: number;
  myRating: number;
}

/** One product of a delivered order, as the "rate the items" card lists it. */
export interface RateableProduct {
  productId: string;
  name: string;
  thumbnailUrl: string | null;
  /** The buyer's current rating of the product, null until they rate it. */
  myRating: number | null;
}

/**
 * The products of an order, once each: an order lists one line per variant,
 * but a rating belongs to the product. The variant suffix the order snapshot
 * appends to the name ("Платье — Красный / S") is dropped.
 */
export function rateableProducts(
  items: ReadonlyArray<{
    productId: string;
    name: string;
    variantLabel: string | null;
    thumbnailUrl: string | null;
    myRating?: number | null;
  }>,
): RateableProduct[] {
  const seen = new Map<string, RateableProduct>();
  for (const item of items) {
    if (seen.has(item.productId)) continue;
    const suffix = item.variantLabel ? ` — ${item.variantLabel}` : '';
    const name = suffix && item.name.endsWith(suffix) ? item.name.slice(0, -suffix.length) : item.name;
    seen.set(item.productId, {
      productId: item.productId,
      name,
      thumbnailUrl: item.thumbnailUrl,
      myRating: item.myRating ?? null,
    });
  }
  return [...seen.values()];
}
