// ─── Variant options a buyer can order ───
//
// A product's variant axis lists every value of its characteristic — all shoe
// sizes 15–48 — so the admin can generate variants from it. A product comes in
// only some of them, and only ACTIVE variants can be ordered (the API refuses
// the rest), so the storefronts show just the values such a variant uses.
// Structural types keep this file free of imports (index.ts re-exports it).

interface VariantLike {
  /** ProductStatus; only 'ACTIVE' can be ordered. */
  status: string;
  values: ReadonlyArray<{ characteristicId: string; valueId: string }>;
}

/** The variants a buyer can order: the ACTIVE ones. */
export function orderableVariants<V extends { status: string }>(variants: readonly V[]): V[] {
  return variants.filter((v) => v.status === 'ACTIVE');
}

/**
 * The values of `axis` that at least one orderable variant uses, in the
 * axis's own order. With two axes, each keeps the values used together with
 * any value of the other; a missing combination stays an empty cell.
 */
export function availableAxisValues<T extends { id: string }>(
  axis: { characteristicId: string; values: readonly T[] },
  variants: readonly VariantLike[],
): T[] {
  const used = new Set(
    orderableVariants(variants).flatMap((v) =>
      v.values.filter((value) => value.characteristicId === axis.characteristicId).map((value) => value.valueId),
    ),
  );
  return axis.values.filter((value) => used.has(value.id));
}
