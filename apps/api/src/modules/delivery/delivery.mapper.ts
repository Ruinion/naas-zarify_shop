import type {
  Country,
  DeliveryCalcResult,
  DeliveryRateDto,
  DeliveryTariffDto,
  DeliveryType,
  DeliveryZoneDto,
  WarehouseDto,
} from '@zarify/shared-types';
import type { PlannerRate, PlannerWarehouse } from './shipment-planner';

type Money = { toString(): string };

type WarehouseRow = {
  id: string;
  name: string;
  country: string;
  city: string;
  address: string | null;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  _count?: { products: number };
};

type ZoneRow = {
  id: string;
  country: string;
  name: string;
  cities: string[];
  isFallback: boolean;
  sortOrder: number;
};

type RateRow = {
  id: string;
  warehouseId: string;
  zoneId: string;
  deliveryType: string;
  ratePerKg: Money;
  ratePerM3: Money;
  fixedFee: Money;
  minCharge: Money;
  transitDaysMin: number | null;
  transitDaysMax: number | null;
};

export function toWarehouseDto(w: WarehouseRow): WarehouseDto {
  return {
    id: w.id,
    name: w.name,
    country: w.country,
    city: w.city,
    address: w.address,
    isDefault: w.isDefault,
    isActive: w.isActive,
    sortOrder: w.sortOrder,
    productCount: w._count?.products ?? 0,
  };
}

export function toDeliveryZoneDto(z: ZoneRow): DeliveryZoneDto {
  return {
    id: z.id,
    country: z.country as Country,
    name: z.name,
    cities: z.cities,
    isFallback: z.isFallback,
    sortOrder: z.sortOrder,
  };
}

export function toDeliveryRateDto(r: RateRow): DeliveryRateDto {
  return {
    id: r.id,
    warehouseId: r.warehouseId,
    zoneId: r.zoneId,
    deliveryType: r.deliveryType as DeliveryType,
    ratePerKg: Number(r.ratePerKg),
    ratePerM3: Number(r.ratePerM3),
    fixedFee: Number(r.fixedFee),
    minCharge: Number(r.minCharge),
    transitDaysMin: r.transitDaysMin,
    transitDaysMax: r.transitDaysMax,
  };
}

export const toPlannerWarehouse = (w: WarehouseRow): PlannerWarehouse => ({
  id: w.id,
  name: w.name,
  country: w.country,
  city: w.city,
  isDefault: w.isDefault,
  isActive: w.isActive,
  sortOrder: w.sortOrder,
});

export const toPlannerRate = (r: RateRow): PlannerRate => ({
  warehouseId: r.warehouseId,
  zoneId: r.zoneId,
  deliveryType: r.deliveryType,
  ratePerKg: Number(r.ratePerKg),
  ratePerM3: Number(r.ratePerM3),
  fixedFee: Number(r.fixedFee),
  minCharge: Number(r.minCharge),
  transitDaysMin: r.transitDaysMin,
  transitDaysMax: r.transitDaysMax,
});

/** A rate seen through the legacy one-tariff-per-country contract. */
export function toLegacyTariffDto(r: RateRow, country: string): DeliveryTariffDto {
  return {
    id: r.id,
    country: country as Country,
    deliveryType: r.deliveryType as DeliveryType,
    ratePerKg: Number(r.ratePerKg),
    ratePerM3: Number(r.ratePerM3),
    fixedFee: Number(r.fixedFee),
  };
}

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
