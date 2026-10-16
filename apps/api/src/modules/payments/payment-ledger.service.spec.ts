import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Currency, PaymentTxStatus } from '@prisma/client';
import { PaymentLedgerService } from './payment-ledger.service';
import { FakePrisma } from './testing/fake-prisma';
import type { PrismaService } from '../prisma/prisma.service';
import type { NotificationsService } from '../notifications/notifications.service';

describe('PaymentLedgerService', () => {
  let db: FakePrisma;
  let notifications: { create: jest.Mock };
  let ledger: PaymentLedgerService;
  let buyerId: string;
  let managerId: string;

  const succeeded = (amount: string) => ({
    status: PaymentTxStatus.SUCCEEDED,
    providerStatus: 'succeeded',
    amount,
    currency: Currency.RUB,
  });

  beforeEach(() => {
    db = new FakePrisma();
    notifications = { create: jest.fn().mockResolvedValue(undefined) };
    ledger = new PaymentLedgerService(
      db as unknown as PrismaService,
      notifications as unknown as NotificationsService,
    );
    buyerId = db.addUser().id;
    managerId = db.addUser({ role: 'MANAGER' }).id;
  });

  const pendingPayment = async (orderId: string, amount: string, purpose = 'DEPOSIT') =>
    db.payment.create({
      data: { orderId, provider: 'TEST', purpose, amount, currency: 'RUB', createdById: buyerId },
    });

  describe('applyProviderStatus', () => {
    test('a successful deposit records the money and leaves the order awaiting confirmation', async () => {
      const order = db.addOrder({ userId: buyerId });
      const payment = await pendingPayment(order.id, '500.00');

      const changed = await ledger.applyProviderStatus(payment.id, succeeded('500.00'));

      expect(changed).toBe(true);
      expect(db.findPayment(payment.id).status).toBe('SUCCEEDED');
      expect(db.findPayment(payment.id).paidAt).toBeInstanceOf(Date);
      const updated = db.findOrder(order.id);
      expect(updated.paidAmount.toFixed(2)).toBe('500.00');
      expect(updated.paymentStatus).toBe('PARTIAL');
      expect(updated.status).toBe('NEW');
      expect(db.locks).toContain(order.id);
    });

    test('applying the same result twice changes nothing the second time', async () => {
      const order = db.addOrder({ userId: buyerId });
      const payment = await pendingPayment(order.id, '500.00');

      await ledger.applyProviderStatus(payment.id, succeeded('500.00'));
      const second = await ledger.applyProviderStatus(payment.id, succeeded('500.00'));

      expect(second).toBe(false);
      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('500.00');
      expect(notifications.create.mock.calls.filter(([id]) => id === buyerId)).toHaveLength(1);
    });

    test('a failed payment is recorded without touching the order money', async () => {
      const order = db.addOrder({ userId: buyerId });
      const payment = await pendingPayment(order.id, '500.00');

      const changed = await ledger.applyProviderStatus(payment.id, {
        status: PaymentTxStatus.FAILED,
        providerStatus: 'canceled',
        amount: '500.00',
        currency: Currency.RUB,
        failureReason: 'insufficient_funds',
      });

      expect(changed).toBe(true);
      expect(db.findPayment(payment.id).status).toBe('FAILED');
      expect(db.findPayment(payment.id).failureReason).toBe('insufficient_funds');
      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('0.00');
      expect(notifications.create).not.toHaveBeenCalled();
    });

    test('a success whose amount differs from the attempt is not applied and is logged', async () => {
      const order = db.addOrder({ userId: buyerId });
      const payment = await pendingPayment(order.id, '500.00');

      const changed = await ledger.applyProviderStatus(payment.id, succeeded('50.00'));

      expect(changed).toBe(false);
      expect(db.findPayment(payment.id).status).toBe('PENDING');
      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('0.00');
      expect(db.events).toEqual([
        expect.objectContaining({ eventType: 'amount_mismatch', paymentId: payment.id }),
      ]);
    });

    test('a success in another currency is not applied', async () => {
      const order = db.addOrder({ userId: buyerId });
      const payment = await pendingPayment(order.id, '500.00');

      const changed = await ledger.applyProviderStatus(payment.id, {
        ...succeeded('500.00'),
        currency: Currency.USD,
      });

      expect(changed).toBe(false);
      expect(db.findPayment(payment.id).status).toBe('PENDING');
    });

    test('a pending report only refreshes the raw provider status', async () => {
      const order = db.addOrder({ userId: buyerId });
      const payment = await pendingPayment(order.id, '500.00');

      const changed = await ledger.applyProviderStatus(payment.id, {
        status: PaymentTxStatus.PENDING,
        providerStatus: 'waiting_for_capture',
        amount: '500.00',
        currency: Currency.RUB,
      });

      expect(changed).toBe(false);
      expect(db.findPayment(payment.id).status).toBe('PENDING');
      expect(db.findPayment(payment.id).providerStatus).toBe('waiting_for_capture');
    });

    test('paying the balance of a confirmed order marks the order paid', async () => {
      const order = db.addOrder({
        userId: buyerId,
        status: 'CONFIRMED',
        finalTotal: '9500.00',
        paidAmount: '500.00',
        paymentStatus: 'PARTIAL',
      });
      const deposit = await pendingPayment(order.id, '500.00');
      await db.payment.update({ where: { id: deposit.id }, data: { status: 'SUCCEEDED' } });
      const balance = await pendingPayment(order.id, '9000.00', 'BALANCE');

      await ledger.applyProviderStatus(balance.id, succeeded('9000.00'));

      const updated = db.findOrder(order.id);
      expect(updated.status).toBe('PAID');
      expect(updated.paymentStatus).toBe('PAID');
      expect(updated.paidAmount.toFixed(2)).toBe('9500.00');
      expect(updated.paidAt).toBeInstanceOf(Date);
    });

    test('the paid amount is recomputed from the ledger, not incremented', async () => {
      // A stale denormalised value must heal on the next recompute.
      const order = db.addOrder({ userId: buyerId, paidAmount: '123.00' });
      const first = await pendingPayment(order.id, '200.00');
      await db.payment.update({ where: { id: first.id }, data: { status: 'SUCCEEDED' } });
      const second = await pendingPayment(order.id, '300.00');

      await ledger.applyProviderStatus(second.id, succeeded('300.00'));

      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('500.00');
    });

    test('an unknown payment id is ignored', async () => {
      await expect(ledger.applyProviderStatus('nope', succeeded('1.00'))).resolves.toBe(false);
    });

    test('notifies the buyer that the payment arrived', async () => {
      const order = db.addOrder({ userId: buyerId });
      const payment = await pendingPayment(order.id, '500.00');

      await ledger.applyProviderStatus(payment.id, succeeded('500.00'));

      expect(notifications.create).toHaveBeenCalledWith(
        buyerId,
        expect.objectContaining({
          type: 'order_status',
          metadata: expect.objectContaining({ orderId: order.id, isPaymentUpdate: true }),
        }),
      );
    });

    test("tells the order country's managers and the owners, not other regions or blocked staff", async () => {
      const owner = db.addUser({ role: 'OWNER' }).id;
      const managerRu = db.addUser({ role: 'MANAGER', managedCountries: ['RU'] }).id;
      const managerBy = db.addUser({ role: 'MANAGER', managedCountries: ['BY'] }).id;
      const blockedRu = db.addUser({ role: 'MANAGER', managedCountries: ['RU'], isBlocked: true }).id;
      const order = db.addOrder({ userId: buyerId, country: 'RU' });
      const payment = await pendingPayment(order.id, '500.00');

      await ledger.applyProviderStatus(payment.id, succeeded('500.00'));

      const told = notifications.create.mock.calls.map(([id]) => id);
      expect(told).toEqual(expect.arrayContaining([buyerId, owner, managerRu]));
      expect(told).not.toContain(managerBy);
      expect(told).not.toContain(blockedRu);
      // The default manager of this spec has no countries yet.
      expect(told).not.toContain(managerId);
    });

    test('settling one attempt voids our other pending attempts for the same stage', async () => {
      const order = db.addOrder({ userId: buyerId });
      const invoice = await db.payment.create({
        data: { orderId: order.id, provider: 'BANK_TRANSFER', purpose: 'DEPOSIT', amount: '500.00', currency: 'RUB', createdById: buyerId },
      });
      const hosted = await db.payment.create({
        data: { orderId: order.id, provider: 'YOOKASSA', purpose: 'DEPOSIT', amount: '500.00', currency: 'RUB', createdById: buyerId },
      });
      const paid = await pendingPayment(order.id, '500.00');

      await ledger.applyProviderStatus(paid.id, succeeded('500.00'));

      expect(db.findPayment(invoice.id)).toEqual(
        expect.objectContaining({ status: 'CANCELED', failureReason: 'superseded' }),
      );
      // A real provider may still capture its payment: never voided locally.
      expect(db.findPayment(hosted.id).status).toBe('PENDING');
    });

    test('a notification failure does not undo the payment', async () => {
      notifications.create.mockRejectedValue(new Error('push down'));
      const order = db.addOrder({ userId: buyerId });
      const payment = await pendingPayment(order.id, '500.00');

      await expect(ledger.applyProviderStatus(payment.id, succeeded('500.00'))).resolves.toBe(true);
      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('500.00');
    });
  });

  describe('recordManualPayment', () => {
    test('records off-system money as a succeeded bank transfer by the manager', async () => {
      const order = db.addOrder({ userId: buyerId });

      await ledger.recordManualPayment(order.id, managerId, {
        amount: 500,
        reference: 'п/п № 123 от 06.10.2026',
      });

      expect(db.payments).toEqual([
        expect.objectContaining({
          orderId: order.id,
          provider: 'BANK_TRANSFER',
          purpose: 'DEPOSIT',
          status: 'SUCCEEDED',
          reference: 'п/п № 123 от 06.10.2026',
          createdById: managerId,
          recordedById: managerId,
          methodId: null,
        }),
      ]);
      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('500.00');
    });

    test('defaults the purpose to balance once the order is confirmed', async () => {
      const order = db.addOrder({ userId: buyerId, status: 'CONFIRMED', finalTotal: '9500.00' });

      await ledger.recordManualPayment(order.id, managerId, { amount: 9500, reference: 'ref' });

      expect(db.payments[0].purpose).toBe('BALANCE');
      expect(db.findOrder(order.id).status).toBe('PAID');
    });

    test('uses the given received date as the paid date', async () => {
      const order = db.addOrder({ userId: buyerId });

      await ledger.recordManualPayment(order.id, managerId, {
        amount: 500,
        reference: 'ref',
        receivedAt: '2026-10-01T10:00:00.000Z',
      });

      expect(db.payments[0].paidAt).toEqual(new Date('2026-10-01T10:00:00.000Z'));
    });

    test('rejects an unknown order', async () => {
      await expect(
        ledger.recordManualPayment('nope', managerId, { amount: 1, reference: 'ref' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    test('refuses money on a cancelled order', async () => {
      const order = db.addOrder({ userId: buyerId, status: 'CANCELLED' });

      await expect(
        ledger.recordManualPayment(order.id, managerId, { amount: 500, reference: 'ref' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    test('refuses the same bank reference twice, so a double submit is not double money', async () => {
      const order = db.addOrder({ userId: buyerId });
      await ledger.recordManualPayment(order.id, managerId, { amount: 500, reference: 'п/п № 7' });

      await expect(
        ledger.recordManualPayment(order.id, managerId, { amount: 500, reference: ' п/п № 7 ' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(db.payments).toHaveLength(1);
    });

    test('refuses more than is still owed on the order', async () => {
      // Unconfirmed: the estimate (10 000) bounds it, so a buyer may prepay in full.
      const order = db.addOrder({ userId: buyerId });

      await expect(
        ledger.recordManualPayment(order.id, managerId, { amount: 10000.01, reference: 'ref' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        ledger.recordManualPayment(order.id, managerId, { amount: 10000, reference: 'ref' }),
      ).resolves.toBeDefined();
    });

    test('records more than is owed when the manager confirms the money really arrived', async () => {
      // The buyer paid by card and by transfer: the ledger must show the
      // overpayment so it can be refunded, not hide it.
      const order = db.addOrder({ userId: buyerId, status: 'CONFIRMED', finalTotal: '9500.00' });
      await ledger.recordManualPayment(order.id, managerId, { amount: 9500, reference: 'card' });

      await ledger.recordManualPayment(order.id, managerId, {
        amount: 9500,
        reference: 'п/п № 8',
        allowOverpayment: true,
      });

      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('19000.00');
    });

    test('refuses a received date in the future', async () => {
      const order = db.addOrder({ userId: buyerId });
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      await expect(
        ledger.recordManualPayment(order.id, managerId, { amount: 500, reference: 'ref', receivedAt: tomorrow }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('voids our pending attempts, whose amounts the record makes stale', async () => {
      const order = db.addOrder({ userId: buyerId });
      const invoice = await db.payment.create({
        data: { orderId: order.id, provider: 'BANK_TRANSFER', purpose: 'DEPOSIT', amount: '500.00', currency: 'RUB', createdById: buyerId },
      });

      await ledger.recordManualPayment(order.id, managerId, { amount: 500, reference: 'ref' });

      expect(db.findPayment(invoice.id).status).toBe('CANCELED');
    });
  });
});
