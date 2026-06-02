import type {
  Country,
  DeliveryCalcResult,
  DeliveryTariffDto,
  DeliveryType,
} from '@zarify/shared-types';

type DeliveryTariffRow = {
  id: string;
  country: string;
  deliveryType: string;
  ratePerKg: { toString(): string };
  ratePerM3: { toString(): string };
  fixedFee: { toString(): string };
};

export function toDeliveryTariffDto(t: DeliveryTariffRow): DeliveryTariffDto {
  return {
    id: t.id,
    country: t.country as Country,
    deliveryType: t.deliveryType as DeliveryType,
    ratePerKg: Number(t.ratePerKg),
    ratePerM3: Number(t.ratePerM3),
    fixedFee: Number(t.fixedFee),
  };
}

// Internal shape used by the calculator — pre-rounded floats with the chosen
// branch tag. The mapper just preserves them under the contract field names.
export type DeliveryCalcInternal = {
  country: Country | string;
  deliveryType: DeliveryType | string;
  cost: number;
  breakdown: {
    weightCost: number;
    volumeCost: number;
    appliedCost: 'weight' | 'volume';
    fixedFee: number;
  };
};

export function toDeliveryCalcResult(r: DeliveryCalcInternal): DeliveryCalcResult {
  return {
    country: r.country as Country,
    deliveryType: r.deliveryType as DeliveryType,
    cost: r.cost,
    breakdown: r.breakdown,
  };
}
