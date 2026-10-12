import type {
  DeliveryOptionQuote,
  DeliveryShipmentQuote,
  DeliveryType,
  DeliveryUnavailableReason,
} from '@zarify/shared-types';

/**
 * Prices a cart to one destination zone, per transport. Pure: the checkout
 * quote and order creation both run it, so the price a buyer sees is the
 * price the order stores.
 *
 * Each line ships from one of its product's warehouses (or the default
 * warehouse when the product has none). Lines are grouped into one shipment
 * per warehouse, and every shipment is priced on its own lane:
 *   variable = max(weight × rate/kg, volume × rate/m³), floored at minCharge
 *   cost     = variable + fixedFee
 */

export interface PlannerLine {
  productId: string;
  /** Warehouses the product is assigned to; empty = default warehouse. */
  warehouseIds: string[];
  /** Per unit. */
  weightKg: number;
  /** Per unit. */
  volumeM3: number;
  quantity: number;
}

export interface PlannerWarehouse {
  id: string;
  name: string;
  country: string;
  city: string;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface PlannerRate {
  warehouseId: string;
  zoneId: string;
  deliveryType: DeliveryType | string;
  ratePerKg: number;
  ratePerM3: number;
  fixedFee: number;
  minCharge: number;
  transitDaysMin: number | null;
  transitDaysMax: number | null;
}

const round = (n: number, places: number): number => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

function unavailable(
  deliveryType: DeliveryType,
  reason: DeliveryUnavailableReason,
): DeliveryOptionQuote {
  return {
    deliveryType,
    available: false,
    cost: null,
    transitDaysMin: null,
    transitDaysMax: null,
    shipments: [],
    unavailableReason: reason,
  };
}

/** Variable cost of one lane with its floor; exported for the legacy calculator. */
export function laneCost(
  rate: Pick<PlannerRate, 'ratePerKg' | 'ratePerM3' | 'fixedFee' | 'minCharge'>,
  weightKg: number,
  volumeM3: number,
): { weightCost: number; volumeCost: number; appliedCost: 'weight' | 'volume' | 'minimum'; cost: number } {
  const weightCost = round(weightKg * rate.ratePerKg, 2);
  const volumeCost = round(volumeM3 * rate.ratePerM3, 2);
  let variable = Math.max(weightCost, volumeCost);
  let appliedCost: 'weight' | 'volume' | 'minimum' = weightCost >= volumeCost ? 'weight' : 'volume';
  if (variable < rate.minCharge) {
    variable = rate.minCharge;
    appliedCost = 'minimum';
  }
  return { weightCost, volumeCost, appliedCost, cost: round(variable + rate.fixedFee, 2) };
}

export function planDelivery(input: {
  lines: readonly PlannerLine[];
  warehouses: readonly PlannerWarehouse[];
  /**
   * Zones to price from, most specific first: the address's city zone, then
   * its country's rest-of-country zone. Each lane takes the first zone that
   * has a rate, so a city zone only needs the transports it prices
   * differently. Empty = the address is in no zone.
   */
  zoneIds: readonly string[];
  rates: readonly PlannerRate[];
  deliveryType: DeliveryType;
}): DeliveryOptionQuote {
  const { lines, warehouses, zoneIds, rates, deliveryType } = input;
  if (zoneIds.length === 0) return unavailable(deliveryType, 'NO_ZONE');

  const active = [...warehouses]
    .filter((w) => w.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const byId = new Map(active.map((w) => [w.id, w]));
  const fallback = active.find((w) => w.isDefault) ?? null;
  const rateFor = (warehouseId: string): PlannerRate | undefined => {
    for (const zoneId of zoneIds) {
      const rate = rates.find(
        (r) => r.warehouseId === warehouseId && r.zoneId === zoneId && r.deliveryType === deliveryType,
      );
      if (rate) return rate;
    }
    return undefined;
  };

  // Pick a warehouse per line: the first (by sortOrder) of its candidates
  // that can ship this lane. Candidates keep the warehouse sort order rather
  // than the assignment order so the choice is stable.
  const groups = new Map<string, PlannerLine[]>();
  for (const line of lines) {
    const assigned = line.warehouseIds.length
      ? active.filter((w) => line.warehouseIds.includes(w.id))
      : fallback
        ? [fallback]
        : [];
    if (assigned.length === 0) return unavailable(deliveryType, 'NO_WAREHOUSE');
    const chosen = assigned.find((w) => rateFor(w.id));
    if (!chosen) return unavailable(deliveryType, 'NO_RATE');
    groups.set(chosen.id, [...(groups.get(chosen.id) ?? []), line]);
  }
  if (groups.size === 0) return unavailable(deliveryType, 'NO_WAREHOUSE');

  const shipments: DeliveryShipmentQuote[] = [];
  for (const [warehouseId, group] of groups) {
    const warehouse = byId.get(warehouseId)!;
    const rate = rateFor(warehouseId)!;
    const weightKg = round(group.reduce((s, l) => s + l.weightKg * l.quantity, 0), 3);
    const volumeM3 = round(group.reduce((s, l) => s + l.volumeM3 * l.quantity, 0), 4);
    const priced = laneCost(rate, weightKg, volumeM3);
    shipments.push({
      warehouseId,
      warehouseName: warehouse.name,
      warehouseCountry: warehouse.country,
      warehouseCity: warehouse.city,
      lineCount: group.length,
      weightKg,
      volumeM3,
      ratePerKg: rate.ratePerKg,
      ratePerM3: rate.ratePerM3,
      fixedFee: rate.fixedFee,
      minCharge: rate.minCharge,
      appliedCost: priced.appliedCost,
      cost: priced.cost,
      transitDaysMin: rate.transitDaysMin,
      transitDaysMax: rate.transitDaysMax,
    });
  }
  shipments.sort((a, b) => (byId.get(a.warehouseId)!.sortOrder - byId.get(b.warehouseId)!.sortOrder));

  const maxOf = (pick: (s: DeliveryShipmentQuote) => number | null): number | null => {
    const values = shipments.map(pick).filter((v): v is number => v !== null);
    return values.length ? Math.max(...values) : null;
  };

  return {
    deliveryType,
    available: true,
    cost: round(shipments.reduce((s, sh) => s + sh.cost, 0), 2),
    transitDaysMin: maxOf((s) => s.transitDaysMin),
    transitDaysMax: maxOf((s) => s.transitDaysMax),
    shipments,
    unavailableReason: null,
  };
}
