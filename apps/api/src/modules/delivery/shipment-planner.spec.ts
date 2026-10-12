import { DeliveryType } from '@zarify/shared-types';
import { laneCost, planDelivery, type PlannerLine, type PlannerRate, type PlannerWarehouse } from './shipment-planner';

const wh = (over: Partial<PlannerWarehouse>): PlannerWarehouse => ({
  id: 'w',
  name: 'W',
  country: 'CN',
  city: 'Guangzhou',
  isDefault: false,
  isActive: true,
  sortOrder: 0,
  ...over,
});

const rate = (over: Partial<PlannerRate>): PlannerRate => ({
  warehouseId: 'gz',
  zoneId: 'msk',
  deliveryType: DeliveryType.TRUCK,
  ratePerKg: 50,
  ratePerM3: 3000,
  fixedFee: 1000,
  minCharge: 0,
  transitDaysMin: 10,
  transitDaysMax: 20,
  ...over,
});

const line = (over: Partial<PlannerLine>): PlannerLine => ({
  productId: 'p',
  warehouseIds: [],
  weightKg: 1,
  volumeM3: 0.001,
  quantity: 10,
  ...over,
});

const guangzhou = wh({ id: 'gz', name: 'Гуанчжоу', isDefault: true });
const istanbul = wh({ id: 'ist', name: 'Стамбул', country: 'TR', city: 'Istanbul', sortOrder: 1 });

describe('laneCost', () => {
  test('charges the larger of weight and volume, plus the fixed fee', () => {
    // 20 kg × 50 = 1000 vs 0.5 m³ × 3000 = 1500 → volume
    expect(laneCost(rate({}), 20, 0.5)).toEqual({ weightCost: 1000, volumeCost: 1500, appliedCost: 'volume', cost: 2500 });
  });

  test('raises a small shipment to the minimum charge', () => {
    expect(laneCost(rate({ minCharge: 3000 }), 2, 0.01)).toEqual(
      expect.objectContaining({ appliedCost: 'minimum', cost: 4000 }),
    );
  });
});

describe('planDelivery', () => {
  test('ships unassigned products from the default warehouse', () => {
    const result = planDelivery({
      lines: [line({ productId: 'a' }), line({ productId: 'b', weightKg: 2 })],
      warehouses: [guangzhou, istanbul],
      zoneIds: ['msk'],
      rates: [rate({})],
      deliveryType: DeliveryType.TRUCK,
    });

    expect(result.available).toBe(true);
    expect(result.shipments).toHaveLength(1);
    // 30 kg × 50 = 1500 vs 0.02 m³ × 3000 = 60 → 1500 + 1000
    expect(result.shipments[0]).toEqual(expect.objectContaining({ warehouseId: 'gz', lineCount: 2, weightKg: 30, cost: 2500 }));
    expect(result.cost).toBe(2500);
  });

  test('splits a cart across warehouses and adds up the shipments', () => {
    const result = planDelivery({
      lines: [line({ productId: 'a' }), line({ productId: 'b', warehouseIds: ['ist'] })],
      warehouses: [guangzhou, istanbul],
      zoneIds: ['msk'],
      rates: [rate({}), rate({ warehouseId: 'ist', ratePerKg: 30, fixedFee: 500, transitDaysMin: 5, transitDaysMax: 9 })],
      deliveryType: DeliveryType.TRUCK,
    });

    expect(result.shipments.map((s) => [s.warehouseId, s.cost])).toEqual([
      ['gz', 1500], // 10 kg × 50 + 1000
      ['ist', 800], // 10 kg × 30 + 500
    ]);
    expect(result.cost).toBe(2300);
    // The slower shipment sets the window.
    expect([result.transitDaysMin, result.transitDaysMax]).toEqual([10, 20]);
  });

  test('picks the first assigned warehouse that can ship the lane', () => {
    const result = planDelivery({
      lines: [line({ warehouseIds: ['gz', 'ist'] })],
      warehouses: [guangzhou, istanbul],
      zoneIds: ['msk'],
      rates: [rate({ warehouseId: 'ist', deliveryType: DeliveryType.AIR })],
      deliveryType: DeliveryType.AIR,
    });

    expect(result.shipments.map((s) => s.warehouseId)).toEqual(['ist']);
  });

  test('is unavailable when a warehouse in the cart has no rate for the lane', () => {
    const result = planDelivery({
      lines: [line({}), line({ warehouseIds: ['ist'] })],
      warehouses: [guangzhou, istanbul],
      zoneIds: ['msk'],
      rates: [rate({})],
      deliveryType: DeliveryType.TRUCK,
    });

    expect(result).toEqual(expect.objectContaining({ available: false, cost: null, unavailableReason: 'NO_RATE' }));
  });

  test('is unavailable without a zone', () => {
    const result = planDelivery({
      lines: [line({})], warehouses: [guangzhou], zoneIds: [], rates: [rate({})], deliveryType: DeliveryType.TRUCK,
    });
    expect(result.unavailableReason).toBe('NO_ZONE');
  });

  test('is unavailable when no default warehouse serves an unassigned product', () => {
    const result = planDelivery({
      lines: [line({})], warehouses: [istanbul], zoneIds: ['msk'], rates: [rate({ warehouseId: 'ist' })], deliveryType: DeliveryType.TRUCK,
    });
    expect(result.unavailableReason).toBe('NO_WAREHOUSE');
  });

  test('a lane the city zone does not price falls back to the country zone', () => {
    const result = planDelivery({
      lines: [line({})],
      warehouses: [guangzhou],
      zoneIds: ['msk', 'ru'],
      rates: [
        rate({ zoneId: 'msk', deliveryType: DeliveryType.AIR, ratePerKg: 150 }),
        rate({ zoneId: 'ru', deliveryType: DeliveryType.TRUCK, ratePerKg: 80, fixedFee: 0 }),
      ],
      deliveryType: DeliveryType.TRUCK,
    });

    expect(result.available).toBe(true);
    expect(result.cost).toBe(800); // 10 kg × 80 from the country zone
  });

  test('the city zone rate wins over the country zone for the same lane', () => {
    const result = planDelivery({
      lines: [line({})],
      warehouses: [guangzhou],
      zoneIds: ['msk', 'ru'],
      rates: [rate({ zoneId: 'ru', ratePerKg: 80, fixedFee: 0 }), rate({ zoneId: 'msk', ratePerKg: 40, fixedFee: 0 })],
      deliveryType: DeliveryType.TRUCK,
    });

    expect(result.cost).toBe(400);
  });

  test('ignores inactive warehouses', () => {
    const result = planDelivery({
      lines: [line({ warehouseIds: ['ist'] })],
      warehouses: [guangzhou, { ...istanbul, isActive: false }],
      zoneIds: ['msk'],
      rates: [rate({}), rate({ warehouseId: 'ist' })],
      deliveryType: DeliveryType.TRUCK,
    });
    expect(result.unavailableReason).toBe('NO_WAREHOUSE');
  });
});
