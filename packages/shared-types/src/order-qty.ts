// ─── Order quantities: whole lots of the minimum order quantity ───
//
// A product (or a variant with its own minimum) sells in lots of its minimum
// order quantity: with «Мин. партия» 12 a buyer orders 12, 24, 36… and never
// 13 or 30. The API refuses anything else (cart and order creation); the
// clients' steppers move a whole lot at a time and round a typed number to the
// nearest lot, so a buyer rarely meets the refusal.

/** Hard ceiling for one cart line, so a typo cannot order 10^9 units. */
export const MAX_LINE_QUANTITY = 9999;

/** API error `code` (400) for a quantity that is not a whole number of lots; the body also carries `lot`. */
export const NOT_WHOLE_LOTS = 'NOT_WHOLE_LOTS';

/**
 * The lot a product sells in: its minimum order quantity. Anything that is not
 * a positive whole number (missing, 0, a bad import) counts as 1, i.e. no lot.
 */
export function lotSize(minOrderQty: number | null | undefined): number {
  return typeof minOrderQty === 'number' && Number.isInteger(minOrderQty) && minOrderQty > 0
    ? minOrderQty
    : 1;
}

/** True when `quantity` is a whole, positive number of lots. */
export function isWholeLots(quantity: number, minOrderQty: number | null | undefined): boolean {
  const lot = lotSize(minOrderQty);
  return Number.isInteger(quantity) && quantity >= lot && quantity % lot === 0;
}

/** The largest whole number of lots that fits under `max` (at least one lot). */
export function maxLotQuantity(minOrderQty: number | null | undefined, max = MAX_LINE_QUANTITY): number {
  const lot = lotSize(minOrderQty);
  return Math.max(lot, Math.floor(max / lot) * lot);
}

/**
 * The valid quantity nearest to `quantity`: a whole number of lots, at least
 * one lot and at most `max`. Halves round up (18 with lot 12 → 24). A value
 * that is not a number becomes one lot.
 */
export function roundToLot(
  quantity: number,
  minOrderQty: number | null | undefined,
  max = MAX_LINE_QUANTITY,
): number {
  const lot = lotSize(minOrderQty);
  if (!Number.isFinite(quantity)) return lot;
  const nearest = Math.round(quantity / lot) * lot;
  return Math.min(maxLotQuantity(lot, max), Math.max(lot, nearest));
}

/**
 * The smallest valid quantity of at least `quantity` — for "reach this tier":
 * a volume tier from 50 pcs with lot 12 starts paying off at 60.
 */
export function ceilToLot(
  quantity: number,
  minOrderQty: number | null | undefined,
  max = MAX_LINE_QUANTITY,
): number {
  const lot = lotSize(minOrderQty);
  if (!Number.isFinite(quantity)) return lot;
  return Math.min(maxLotQuantity(lot, max), Math.max(lot, Math.ceil(quantity / lot) * lot));
}

/**
 * One stepper press: the next lot up (`+1`) or down (`-1`). From a quantity
 * that is not a whole number of lots (an old cart line) the step lands on the
 * adjacent multiple, so 13 goes to 24 or 12. Never below one lot or above `max`.
 */
export function stepLot(
  quantity: number,
  minOrderQty: number | null | undefined,
  direction: 1 | -1,
  max = MAX_LINE_QUANTITY,
): number {
  const lot = lotSize(minOrderQty);
  const current = Number.isFinite(quantity) ? quantity : lot;
  const next =
    direction === 1
      ? (Math.floor(current / lot) + 1) * lot
      : (Math.ceil(current / lot) - 1) * lot;
  return Math.min(maxLotQuantity(lot, max), Math.max(lot, next));
}
