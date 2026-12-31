import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Decimal } from '@prisma/client/runtime/library';
import { OrdersService } from './orders.service';
import { PaymentSettingsService } from '../payments/payment-settings.service';
import { FakePrisma } from '../payments/testing/fake-prisma';
import type { PrismaService } from '../prisma/prisma.service';
import type { CartService } from '../cart/cart.service';
import type { DeliveryService } from '../delivery/delivery.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { RatingsService } from '../ratings/ratings.service';
import type { CurrencyService } from '../currency/currency.service';
import { StaffScopeService } from '../access/staff-scope.service';

/** The owner's view: every country. Regional rules have their own spec. */
const allAccess = {
  scopeOf: jest.fn().mockResolvedValue({ kind: 'all' }),
  covers: () => true,
  orderWhere: () => ({}),
  staffIdsFor: jest.fn().mockResolvedValue([]),
};

describe('OrdersService — deposit, confirmation and status rules', () => {
  let db: FakePrisma;
  let service: OrdersService;
  let cart: { getCart: jest.Mock };
  let delivery: { priceForOrder: jest.Mock };
  let notifications: { create: jest.Mock };
  let currency: { rateToRub: jest.Mock };
  let buyerId: string;
  let managerId: string;

  /** A cart line as CartService.getCart returns it: prices in yuan. */
  const cartLine = (overrides: Record<string, unknown> = {}) => ({
    product: { id: 'p1', name: 'Футболка', sku: 'TS-1', minOrderQty: 1 },
    variant: null,
    variantLabel: null,
    quantity: 100,
    unitPrice: 95,
    total: 9500,
    ...overrides,
  });

  beforeEach(() => {
    db = new FakePrisma();
    db.settings = { id: 1, depositPercent: new Decimal(5) };
    cart = {
      getCart: jest.fn().mockResolvedValue({
        items: [cartLine()],
        subtotal: 9500,
        totalWeight: 20,
        totalVolume: 0.5,
      }),
    };
    delivery = { priceForOrder: jest.fn().mockResolvedValue({ cost: 500, breakdown: null }) };
    notifications = { create: jest.fn().mockResolvedValue(undefined) };
    // One rouble per yuan keeps the deposit arithmetic below readable; the
    // conversion itself has its own tests.
    currency = { rateToRub: jest.fn().mockResolvedValue(1) };
    service = new OrdersService(
      db as unknown as PrismaService,
      cart as unknown as CartService,
      delivery as unknown as DeliveryService,
      notifications as unknown as NotificationsService,
      new PaymentSettingsService(db as unknown as PrismaService),
      { myRatings: jest.fn().mockResolvedValue(new Map()) } as unknown as RatingsService,
      allAccess as unknown as StaffScopeService,
      currency as unknown as CurrencyService,
    );
    buyerId = db.addUser().id;
    managerId = db.addUser({ role: 'MANAGER' }).id;
  });

  describe('create', () => {
    test('snapshots the deposit percent and amount from the payment settings', async () => {
      const address = db.addAddress({ userId: buyerId, country: 'RU' });

      const order = await service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' });

      const row = db.findOrder(order.id);
      expect(row.depositPercent.toString()).toBe('5');
      expect(row.depositAmount.toFixed(2)).toBe('500.00');
      expect(order.payment).toEqual(
        expect.objectContaining({ stage: 'AWAITING_DEPOSIT', amountDue: 500, depositAmount: 500 }),
      );
      expect(order.paymentStage).toBe('AWAITING_DEPOSIT');
    });

    test('a later settings change does not touch existing orders', async () => {
      const address = db.addAddress({ userId: buyerId });
      const order = await service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' });

      db.settings = { id: 1, depositPercent: new Decimal(50) };

      expect(db.findOrder(order.id).depositAmount.toFixed(2)).toBe('500.00');
    });

    test('takes the payment region from the delivery address', async () => {
      const address = db.addAddress({ userId: buyerId, country: 'BY' });

      const order = await service.create(buyerId, { addressId: address.id, deliveryType: 'RAILWAY' });

      expect(db.findOrder(order.id).country).toBe('BY');
      expect(delivery.priceForOrder).toHaveBeenCalledWith(
        buyerId,
        expect.objectContaining({ country: 'BY' }),
        'RAILWAY',
      );
    });

    test("refuses another user's address", async () => {
      const address = db.addAddress({ userId: 'someone-else' });

      await expect(
        service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.orders).toEqual([]);
    });

    test('refuses a country that contradicts the address', async () => {
      const address = db.addAddress({ userId: buyerId, country: 'RU' });

      await expect(
        service.create(buyerId, { addressId: address.id, country: 'TR', deliveryType: 'TRUCK' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('create — yuan catalog, rouble order', () => {
    beforeEach(() => {
      currency.rateToRub.mockResolvedValue(11.0763);
      cart.getCart.mockResolvedValue({
        items: [
          cartLine({ quantity: 12, unitPrice: 100, total: 1200 }),
          cartLine({
            product: { id: 'p2', name: 'Худи', sku: 'HD-1', minOrderQty: 6 },
            variant: { id: 'v1', sku: 'HD-1-RED', minOrderQty: 6 },
            variantLabel: 'Цвет: Красный',
            quantity: 6,
            unitPrice: 39.2,
            total: 235.2,
          }),
        ],
        subtotal: 1435.2,
        totalWeight: 5,
        totalVolume: 0.1,
      });
    });

    test('converts every line to roubles at the shop rate and stores that rate', async () => {
      const address = db.addAddress({ userId: buyerId });

      const order = await service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' });

      expect(currency.rateToRub).toHaveBeenCalledWith('CNY');
      const lines = db.orderItems.filter((line) => line.orderId === order.id);
      // 100 ¥ × 11.0763 = 1107.63 ₽; 39.20 ¥ × 11.0763 = 434.19 ₽
      expect(lines.map((l) => [l.unitPrice.toFixed(2), l.total.toFixed(2)])).toEqual([
        ['1107.63', '13291.56'],
        ['434.19', '2605.14'],
      ]);
      const row = db.findOrder(order.id);
      expect(row.subtotal.toFixed(2)).toBe('15896.70');
      expect(row.total.toFixed(2)).toBe('16396.70'); // + 500 ₽ delivery
      expect(row.depositAmount.toFixed(2)).toBe('819.84'); // 5 %
      expect(row.currency).toBe('RUB');
      expect(row.catalogRate.toString()).toBe('11.0763');
    });

    test('uses the rate the cart was just priced at, without asking again', async () => {
      cart.getCart.mockResolvedValue({
        items: [cartLine({ quantity: 12, unitPrice: 100, total: 1200 })],
        subtotal: 1200,
        settlement: { currency: 'RUB', rate: 12.5, subtotal: 15000 },
        totalWeight: 1,
        totalVolume: 0.01,
      });
      const address = db.addAddress({ userId: buyerId });

      const order = await service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' });

      expect(currency.rateToRub).not.toHaveBeenCalled();
      const row = db.findOrder(order.id);
      expect(row.catalogRate.toString()).toBe('12.5');
      expect(row.subtotal.toFixed(2)).toBe('15000.00');
    });

    test('tells the buyer the rouble amounts', async () => {
      const address = db.addAddress({ userId: buyerId });

      await service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' });

      expect(notifications.create).toHaveBeenCalledWith(
        buyerId,
        expect.objectContaining({
          body: expect.stringContaining('16396.70 RUB'),
          metadata: expect.objectContaining({ total: 16396.7, depositAmount: 819.84, currency: 'RUB' }),
        }),
      );
    });

    test('places no order while the shop has no yuan rate', async () => {
      currency.rateToRub.mockRejectedValue(new ServiceUnavailableException('no rate'));
      const address = db.addAddress({ userId: buyerId });

      await expect(
        service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' }),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(db.orders).toEqual([]);
      expect(db.clearedCarts).toEqual([]);
    });

    test('refuses a line that is not a whole number of lots, naming the product', async () => {
      cart.getCart.mockResolvedValue({
        items: [cartLine({ product: { id: 'p1', name: 'Футболка', sku: 'TS-1', minOrderQty: 12 }, quantity: 13 })],
        subtotal: 1235,
        totalWeight: 1,
        totalVolume: 0.01,
      });
      const address = db.addAddress({ userId: buyerId });

      const attempt = service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' });

      await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' }),
      ).rejects.toThrow(/TS-1.*multiple of 12/);
      expect(db.orders).toEqual([]);
    });

    test("checks a variant line against the variant's own lot", async () => {
      cart.getCart.mockResolvedValue({
        items: [
          cartLine({
            product: { id: 'p2', name: 'Худи', sku: 'HD-1', minOrderQty: 12 },
            variant: { id: 'v1', sku: 'HD-1-RED', minOrderQty: 5 },
            quantity: 10,
          }),
        ],
        subtotal: 950,
        totalWeight: 1,
        totalVolume: 0.01,
      });
      const address = db.addAddress({ userId: buyerId });

      await expect(
        service.create(buyerId, { addressId: address.id, deliveryType: 'TRUCK' }),
      ).resolves.toBeDefined();
    });
  });

  describe('confirm', () => {
    const depositPaidOrder = (overrides: Record<string, unknown> = {}) =>
      db.addOrder({ userId: buyerId, paidAmount: '500.00', paymentStatus: 'PARTIAL', ...overrides });

    test('fixes the final price from delivery cost and adjustment and makes the balance due', async () => {
      const order = depositPaidOrder();

      const detail = await service.confirm(order.id, managerId, {
        finalDeliveryCost: 1500,
        priceAdjustment: -2000,
        adjustmentNote: 'Скидка за объём',
      });

      const row = db.findOrder(order.id);
      expect(row.status).toBe('CONFIRMED');
      expect(row.finalDeliveryCost.toFixed(2)).toBe('1500.00');
      expect(row.priceAdjustment.toFixed(2)).toBe('-2000.00');
      expect(row.adjustmentNote).toBe('Скидка за объём');
      expect(row.finalTotal.toFixed(2)).toBe('9000.00');
      expect(row.confirmedById).toBe(managerId);
      expect(row.confirmedAt).toBeInstanceOf(Date);
      expect(detail.payment).toEqual(
        expect.objectContaining({ stage: 'AWAITING_BALANCE', amountDue: 8500, finalTotal: 9000 }),
      );
      expect(db.locks).toContain(order.id);
      expect(notifications.create).toHaveBeenCalledWith(
        buyerId,
        expect.objectContaining({ metadata: expect.objectContaining({ status: 'CONFIRMED' }) }),
      );
    });

    test('defaults the final delivery cost to the estimate and the adjustment to zero', async () => {
      const order = depositPaidOrder();

      await service.confirm(order.id, managerId, {});

      const row = db.findOrder(order.id);
      expect(row.finalTotal.toFixed(2)).toBe('10000.00');
      expect(row.priceAdjustment.toFixed(2)).toBe('0.00');
    });

    test('refuses before the deposit has arrived', async () => {
      const order = db.addOrder({ userId: buyerId });

      await expect(service.confirm(order.id, managerId, {})).rejects.toBeInstanceOf(ConflictException);
    });

    test('a zero-deposit order can be confirmed straight away', async () => {
      const order = db.addOrder({ userId: buyerId, depositPercent: '0', depositAmount: '0' });

      await service.confirm(order.id, managerId, {});

      expect(db.findOrder(order.id).status).toBe('CONFIRMED');
    });

    test('requires a note for a price adjustment', async () => {
      const order = depositPaidOrder();

      await expect(
        service.confirm(order.id, managerId, { priceAdjustment: -100 }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('refuses a final total that is not positive', async () => {
      const order = depositPaidOrder();

      await expect(
        service.confirm(order.id, managerId, { priceAdjustment: -10000, adjustmentNote: 'x' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('an order its payments already cover becomes paid at once', async () => {
      const order = db.addOrder({ userId: buyerId, paidAmount: '10000.00', depositAmount: '10000.00' });

      await service.confirm(order.id, managerId, {});

      const row = db.findOrder(order.id);
      expect(row.status).toBe('PAID');
      expect(row.paymentStatus).toBe('PAID');
      expect(row.paidAt).toBeInstanceOf(Date);
    });

    test('a confirmed order can be re-priced', async () => {
      const order = depositPaidOrder({ status: 'CONFIRMED', finalTotal: '10000.00' });

      await service.confirm(order.id, managerId, { priceAdjustment: 500, adjustmentNote: 'Упаковка' });

      expect(db.findOrder(order.id).finalTotal.toFixed(2)).toBe('10500.00');
    });

    test('refuses once the order is in fulfilment', async () => {
      const order = depositPaidOrder({ status: 'PROCESSING', finalTotal: '10000.00' });

      await expect(service.confirm(order.id, managerId, {})).rejects.toBeInstanceOf(ConflictException);
    });

    test('reports an unknown order', async () => {
      await expect(service.confirm('nope', managerId, {})).rejects.toBeInstanceOf(NotFoundException);
    });

    test('voids our pending attempts, whose amounts the new price makes stale', async () => {
      const order = depositPaidOrder({ status: 'CONFIRMED', finalTotal: '10000.00' });
      const invoice = await db.payment.create({
        data: { orderId: order.id, provider: 'BANK_TRANSFER', purpose: 'BALANCE', amount: '9500.00', currency: 'RUB', createdById: buyerId },
      });

      await service.confirm(order.id, managerId, { priceAdjustment: -500, adjustmentNote: 'Скидка' });

      expect(db.findPayment(invoice.id)).toEqual(
        expect.objectContaining({ status: 'CANCELED', failureReason: 'superseded' }),
      );
    });
  });

  describe('updateStatus', () => {
    test.each(['UNPAID', 'PARTIAL', 'PAID'])(
      'refuses to set the payment-derived status %s by hand',
      async (status) => {
        const order = db.addOrder({ userId: buyerId });

        await expect(service.updateStatus(order.id, { status: status as never })).rejects.toBeInstanceOf(
          BadRequestException,
        );
      },
    );

    test('refuses to move an order back to NEW', async () => {
      const order = db.addOrder({ userId: buyerId, status: 'CONFIRMED', finalTotal: '10000.00' });

      await expect(
        service.updateStatus(order.id, { status: 'NEW' as never }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('cancelling voids our pending attempts under the order lock', async () => {
      const order = db.addOrder({ userId: buyerId });
      const invoice = await db.payment.create({
        data: { orderId: order.id, provider: 'BANK_TRANSFER', purpose: 'DEPOSIT', amount: '500.00', currency: 'RUB', createdById: buyerId },
      });

      await service.updateStatus(order.id, { status: 'CANCELLED' as never });

      expect(db.findOrder(order.id).status).toBe('CANCELLED');
      expect(db.findPayment(invoice.id)).toEqual(
        expect.objectContaining({ status: 'CANCELED', failureReason: 'order_cancelled' }),
      );
      expect(db.locks).toContain(order.id);
    });

    test('refuses CONFIRMED, which needs a final price', async () => {
      const order = db.addOrder({ userId: buyerId });

      await expect(
        service.updateStatus(order.id, { status: 'CONFIRMED' as never }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test.each(['PROCESSING', 'SHIPPED', 'DELIVERED'])(
      'refuses to move a NEW order into %s before its final price is confirmed',
      async (status) => {
        const order = db.addOrder({ userId: buyerId });

        await expect(
          service.updateStatus(order.id, { status: status as never }),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(db.findOrder(order.id).status).toBe('NEW');
      },
    );

    test('lets a NEW order be cancelled', async () => {
      const order = db.addOrder({ userId: buyerId });

      await service.updateStatus(order.id, { status: 'CANCELLED' as never });

      expect(db.findOrder(order.id).status).toBe('CANCELLED');
    });

    test('never reopens a cancelled order', async () => {
      const order = db.addOrder({ userId: buyerId, status: 'CANCELLED' });

      await expect(
        service.updateStatus(order.id, { status: 'PROCESSING' as never }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('lets a confirmed order start fulfilment before the balance is paid', async () => {
      const order = db.addOrder({ userId: buyerId, status: 'CONFIRMED', finalTotal: '10000.00' });

      await service.updateStatus(order.id, { status: 'PROCESSING' as never });

      expect(db.findOrder(order.id).status).toBe('PROCESSING');
    });

    test('still moves an order into fulfilment with a tracking number', async () => {
      const order = db.addOrder({ userId: buyerId, status: 'PAID' });

      await service.updateStatus(order.id, { status: 'SHIPPED' as never, trackingNumber: 'TR-1' });

      expect(db.findOrder(order.id)).toEqual(
        expect.objectContaining({ status: 'SHIPPED', trackingNumber: 'TR-1' }),
      );
    });
  });
});

describe('OrdersService — regional managers', () => {
  let db: FakePrisma;
  let service: OrdersService;
  let notifications: { create: jest.Mock };

  const staff = (role: 'MANAGER' | 'OWNER', countries: string[] = []) => {
    const row = db.addUser({ role, managedCountries: countries, isBlocked: false });
    return { sub: row.id, email: row.email, role };
  };

  beforeEach(() => {
    db = new FakePrisma();
    notifications = { create: jest.fn().mockResolvedValue(undefined) };
    service = new OrdersService(
      db as unknown as PrismaService,
      {} as CartService,
      {} as DeliveryService,
      notifications as unknown as NotificationsService,
      new PaymentSettingsService(db as unknown as PrismaService),
      { myRatings: jest.fn().mockResolvedValue(new Map()) } as unknown as RatingsService,
      new StaffScopeService(db as unknown as PrismaService),
      {} as CurrencyService,
    );
  });

  test("a manager may act on their country's orders only", async () => {
    const ru = db.addOrder({ country: 'RU' });
    const by = db.addOrder({ country: 'BY' });
    const managerRu = staff('MANAGER', ['RU']);

    await expect(service.assertStaffAccess(managerRu, ru.id)).resolves.toBeUndefined();
    await expect(service.assertStaffAccess(managerRu, by.id)).rejects.toBeInstanceOf(NotFoundException);
  });

  test('a manager without countries sees no order, the owner every one', async () => {
    const tr = db.addOrder({ country: 'TR' });

    await expect(service.assertStaffAccess(staff('MANAGER'), tr.id)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.assertStaffAccess(staff('OWNER'), tr.id)).resolves.toBeUndefined();
  });

  test('an unknown order is not found either way', async () => {
    await expect(service.assertStaffAccess(staff('OWNER'), 'nope')).rejects.toBeInstanceOf(NotFoundException);
  });
});
