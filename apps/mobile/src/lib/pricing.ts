import type { PriceTier } from '@/types';

/**
 * Volume-discount pricing, mirroring the API's CartService.calculateUnitPrice:
 * tiers are sorted by minQty and the deepest tier whose minQty <= quantity
 * wins; below the first tier the base price applies. The server remains the
 * source of truth at checkout — these helpers only make the client show the
 * same numbers before the order exists.
 */

interface PricedProduct {
  price: number;
  priceTiers?: PriceTier[] | null;
}

/** Cents-safe rounding so 3 × 39.2 does not render as 117.60000000000001. */
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function sortedTiers(product: PricedProduct): PriceTier[] {
  return [...(product.priceTiers ?? [])].sort((a, b) => a.minQty - b.minQty);
}

/** Index into the minQty-sorted tier list that applies at `quantity`, or -1. */
export function activeTierIndex(product: PricedProduct, quantity: number): number {
  if (!Number.isFinite(quantity)) return -1;
  const tiers = sortedTiers(product);
  let index = -1;
  tiers.forEach((tier, i) => {
    if (quantity >= tier.minQty) index = i;
  });
  return index;
}

/** Unit price the buyer actually pays for `quantity` units. */
export function resolveUnitPrice(product: PricedProduct, quantity: number): number {
  const tiers = sortedTiers(product);
  const index = activeTierIndex(product, quantity);
  return index === -1 ? product.price : tiers[index].price;
}

/** Line total at the tier-resolved unit price. */
export function lineTotal(product: PricedProduct, quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  return roundMoney(resolveUnitPrice(product, quantity) * quantity);
}

/** True when the resolved unit price is below the base price. */
export function isDiscounted(product: PricedProduct, quantity: number): boolean {
  return resolveUnitPrice(product, quantity) < product.price;
}

/** Lowest reachable unit price — the "from X" figure on catalog cards. */
export function minUnitPrice(product: PricedProduct): number {
  return Math.min(product.price, ...(product.priceTiers ?? []).map((t) => t.price));
}
