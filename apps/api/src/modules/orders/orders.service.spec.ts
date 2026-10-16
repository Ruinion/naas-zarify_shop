import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Decimal } from '@prisma/client/runtime/library';
import { OrdersService } from './orders.service';
import { PaymentSettingsService } from '../payments/payment-settings.service';
import { FakePrisma } from '../payments/testing/fake-prisma';
import type { PrismaService } from '../prisma/prisma.service';
import type { CartService } from '../cart/cart.service';
import type { DeliveryService } from '../delivery/delivery.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { RatingsService } from '../ratings/ratings.service';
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
  let buyerId: string;
  let managerId: string;

  beforeEach(() => {
    db = new FakePrisma();
    db.settings = { id: 1, depositPercent: new Decimal(5) };
    cart = {
      getCart: jest.fn().mockResolvedValue({
        items: [
          {
            product: { id: 'p1', name: 'Футболка', sku: 'TS-1' },
            variant: null,
            variantLabel: null,
            quantity: 100,
            unitPrice: 95,
            total: 9500,
          },
        ],
        subtotal: 9500,
        totalWeight: 20,
        totalVolume: 0.5,
      }),
    };
    delivery = { priceForOrder: jest.fn().mockResolvedValue({ cost: 500, breakdown: null }) };
    notifications = { create: jest.fn().mockResolvedValue(undefined) };
    service = new OrdersService(
      db as unknown as PrismaService,
      cart as unknown as CartService,
      delivery as unknown as DeliveryService,
      notifications as unknown as NotificationsService,
      new PaymentSettingsService(db as unknown as PrismaService),
      { myRatings: jest.fn().mockResolvedValue(new Map()) } as unknown as RatingsService,
      allAccess as unknown as StaffScopeService,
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
