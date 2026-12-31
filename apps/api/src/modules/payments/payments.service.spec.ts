import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@prisma/client';
import { PaymentsService } from './payments.service';
import { PaymentLedgerService } from './payment-ledger.service';
import { PaymentProviderRegistry } from './providers/provider-registry';
import { BankTransferProvider } from './providers/bank-transfer/bank-transfer.provider';
import type { PaymentProviderAdapter } from './providers/payment-provider';
import { FakePrisma } from './testing/fake-prisma';
import type { PrismaService } from '../prisma/prisma.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { JwtUser } from '../auth/decorators/current-user.decorator';
import type { RedisService } from '../redis/redis.service';
import { StaffScopeService } from '../access/staff-scope.service';

const RETURN_URL = 'zarify://orders/x/pay';

const requisites = {
  recipient: 'ООО «Зарифай»',
  inn: '7701234567',
  bankName: 'ПАО Сбербанк',
  bik: '044525225',
  account: '40702810938000012345',
};

describe('PaymentsService', () => {
  let db: FakePrisma;
  let hosted: jest.Mocked<PaymentProviderAdapter>;
  let service: PaymentsService;
  let buyer: JwtUser;
  let manager: JwtUser;
  let redis: { checkRateLimit: jest.Mock };

  beforeEach(() => {
    db = new FakePrisma();
    hosted = {
      provider: PaymentProvider.TEST,
      kind: 'online',
      isConfigured: jest.fn().mockReturnValue(true),
      validateSettings: jest.fn().mockReturnValue([]),
      createPayment: jest.fn(async (input) => ({
        action: { type: 'redirect' as const, url: `https://pay.example/${input.paymentId}` },
        providerPaymentId: `prov-${input.paymentId}`,
        providerStatus: 'pending',
      })),
    };
    const registry = new PaymentProviderRegistry([hosted, new BankTransferProvider()]);
    const notifications = { create: jest.fn().mockResolvedValue(undefined) };
    const ledger = new PaymentLedgerService(
      db as unknown as PrismaService,
      notifications as unknown as NotificationsService,
    );
    const config = {
      get: jest.fn((key: string) =>
        key === 'PAYMENT_RETURN_URL_PREFIXES' ? 'zarify://,https://shop.example.com/' : undefined,
      ),
    };
    redis = { checkRateLimit: jest.fn().mockResolvedValue({ allowed: true, remaining: 9, retryAfter: 0 }) };
    service = new PaymentsService(
      db as unknown as PrismaService,
      registry,
      ledger,
      config as unknown as ConfigService,
      redis as unknown as RedisService,
      new StaffScopeService(db as unknown as PrismaService),
    );

    const buyerRow = db.addUser();
    buyer = { sub: buyerRow.id, email: buyerRow.email, role: 'BUYER' };
    // A manager of every country; the regional rules have their own tests below.
    const managerRow = db.addUser({ role: 'MANAGER', managedCountries: ['RU', 'BY', 'TR'], isBlocked: false });
    manager = { sub: managerRow.id, email: managerRow.email, role: 'MANAGER' };
    db.addMethod({ code: 'test', provider: 'TEST', sortOrder: 90 });
    db.addMethod({
      code: 'bank_transfer',
      provider: 'BANK_TRANSFER',
      sortOrder: 20,
      name: 'Банковский перевод по счёту',
      nameEn: 'Bank transfer (invoice)',
      settings: requisites,
    });
    db.addMethod({ code: 'yookassa', provider: 'YOOKASSA', countries: ['RU'], sortOrder: 10 });
  });

  describe('listMethodsForOrder', () => {
    test('offers the ready methods for the order region and stage, in the request language', async () => {
      const order = db.addOrder({ userId: buyer.sub, country: 'RU' });

      const methods = await service.listMethodsForOrder(order.id, buyer, 'en');

      // yookassa has no adapter registered in this test → hidden.
      expect(methods).toEqual([
        {
          code: 'bank_transfer',
          provider: 'BANK_TRANSFER',
          flow: 'offline',
          name: 'Bank transfer (invoice)',
          description: null,
        },
        { code: 'test', provider: 'TEST', flow: 'redirect', name: 'Test payment', description: null },
      ]);
    });

    test('offers nothing while the order waits for the manager', async () => {
      const order = db.addOrder({ userId: buyer.sub, paidAmount: '500.00' });

      await expect(service.listMethodsForOrder(order.id, buyer, 'ru')).resolves.toEqual([]);
    });

    test("hides another buyer's order", async () => {
      const order = db.addOrder({ userId: 'someone-else' });

      await expect(service.listMethodsForOrder(order.id, buyer, 'ru')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('createAttempt', () => {
    test('charges the amount the server computed and returns the provider action', async () => {
      const order = db.addOrder({ userId: buyer.sub });

      const created = await service.createAttempt(order.id, buyer, {
        methodCode: 'test',
        returnUrl: RETURN_URL,
      });

      const row = db.findPayment(created.payment.id);
      expect(row.amount.toFixed(2)).toBe('500.00');
      expect(row.purpose).toBe('DEPOSIT');
      expect(row.provider).toBe('TEST');
      expect(row.providerPaymentId).toBe(`prov-${row.id}`);
      expect(row.confirmationUrl).toBe(`https://pay.example/${row.id}`);
      expect(row.returnUrl).toBe(RETURN_URL);
      expect(created.action).toEqual({ type: 'redirect', url: `https://pay.example/${row.id}` });
      expect(created.payment).toEqual(
        expect.objectContaining({ amount: 500, purpose: 'DEPOSIT', status: 'PENDING', methodCode: 'test' }),
      );
      // The provider sends the buyer back with the attempt id, which the client
      // could not know when it chose the return URL.
      expect(hosted.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentId: row.id,
          description: `Оплата по заказу ${order.orderNumber} (предоплата 5%)`,
          returnUrl: `${RETURN_URL}?paymentId=${row.id}`,
        }),
      );
    });

    test('charges the balance once the order is confirmed', async () => {
      const order = db.addOrder({
        userId: buyer.sub,
        status: 'CONFIRMED',
        finalTotal: '9500.00',
        paidAmount: '500.00',
      });

      const created = await service.createAttempt(order.id, buyer, {
        methodCode: 'test',
        returnUrl: RETURN_URL,
      });

      expect(created.payment.amount).toBe(9000);
      expect(created.payment.purpose).toBe('BALANCE');
    });

    test('refuses when nothing is payable', async () => {
      const order = db.addOrder({ userId: buyer.sub, paidAmount: '500.00' });

      await expect(
        service.createAttempt(order.id, buyer, { methodCode: 'test', returnUrl: RETURN_URL }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    test('refuses a method that is not offered for the order', async () => {
      const order = db.addOrder({ userId: buyer.sub, country: 'TR' });

      await expect(
        service.createAttempt(order.id, buyer, { methodCode: 'yookassa', returnUrl: RETURN_URL }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('refuses an unknown method code', async () => {
      const order = db.addOrder({ userId: buyer.sub });

      await expect(
        service.createAttempt(order.id, buyer, { methodCode: 'nope', returnUrl: RETURN_URL }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    test('refuses a hosted-page method without an allowed return URL', async () => {
      const order = db.addOrder({ userId: buyer.sub });

      await expect(
        service.createAttempt(order.id, buyer, {
          methodCode: 'test',
          returnUrl: 'https://evil.example/steal',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createAttempt(order.id, buyer, { methodCode: 'test' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.payments).toEqual([]);
    });

    test('reuses a pending attempt for the same stage, method and return URL', async () => {
      const order = db.addOrder({ userId: buyer.sub });
      const dto = { methodCode: 'test', returnUrl: RETURN_URL };

      const first = await service.createAttempt(order.id, buyer, dto);
      const second = await service.createAttempt(order.id, buyer, dto);

      expect(second.payment.id).toBe(first.payment.id);
      expect(second.action).toEqual(first.action);
      expect(hosted.createPayment).toHaveBeenCalledTimes(1);
    });

    test('claims the attempt under the order row lock, so concurrent taps cannot both create one', async () => {
      const order = db.addOrder({ userId: buyer.sub });

      await service.createAttempt(order.id, buyer, { methodCode: 'test', returnUrl: RETURN_URL });

      expect(db.locks).toContain(order.id);
    });

    test('re-reads the amount due under the lock', async () => {
      const order = db.addOrder({ userId: buyer.sub });
      // Money arrives between the buyer opening the pay screen and tapping pay.
      const findUnique = db.order.findUnique;
      db.order.findUnique = async (args) => {
        const row = await findUnique(args);
        db.order.findUnique = findUnique;
        await db.order.update({ where: { id: order.id }, data: { paidAmount: '500.00' } });
        return row;
      };

      await expect(
        service.createAttempt(order.id, buyer, { methodCode: 'test', returnUrl: RETURN_URL }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(db.payments).toEqual([]);
    });

    test('starts a new attempt when the buyer comes back from another platform', async () => {
      const order = db.addOrder({ userId: buyer.sub });

      const mobile = await service.createAttempt(order.id, buyer, {
        methodCode: 'test',
        returnUrl: RETURN_URL,
      });
      const web = await service.createAttempt(order.id, buyer, {
        methodCode: 'test',
        returnUrl: 'https://shop.example.com/orders/x/pay',
      });

      expect(web.payment.id).not.toBe(mobile.payment.id);
      // The superseded attempt can no longer be paid on top of the new one.
      expect(db.findPayment(mobile.payment.id)).toEqual(
        expect.objectContaining({ status: 'CANCELED', failureReason: 'superseded' }),
      );
    });

    test('marks the attempt failed and reports a gateway error when the provider fails', async () => {
      hosted.createPayment.mockRejectedValueOnce(new Error('connect ETIMEDOUT 10.0.0.7:443'));
      const order = db.addOrder({ userId: buyer.sub });

      await expect(
        service.createAttempt(order.id, buyer, { methodCode: 'test', returnUrl: RETURN_URL }),
      ).rejects.toBeInstanceOf(BadGatewayException);
      // A stable code only: provider internals stay in the server log.
      expect(db.payments).toEqual([
        expect.objectContaining({ status: 'FAILED', failureReason: 'provider_unavailable' }),
      ]);
    });

    test('limits how fast one buyer can start attempts', async () => {
      redis.checkRateLimit.mockResolvedValueOnce({ allowed: false, remaining: 0, retryAfter: 42 });
      const order = db.addOrder({ userId: buyer.sub });

      await expect(
        service.createAttempt(order.id, buyer, { methodCode: 'test', returnUrl: RETURN_URL }),
      ).rejects.toMatchObject({ status: 429 });
      expect(redis.checkRateLimit).toHaveBeenCalledWith(`ratelimit:payments:create:${buyer.sub}`, 10, 60);
      expect(db.payments).toEqual([]);
    });

    test('keeps working when the rate limiter is down', async () => {
      redis.checkRateLimit.mockRejectedValueOnce(new Error('ECONNREFUSED'));
      const order = db.addOrder({ userId: buyer.sub });

      await expect(
        service.createAttempt(order.id, buyer, { methodCode: 'test', returnUrl: RETURN_URL }),
      ).resolves.toBeDefined();
    });

    test('returns transfer instructions for a bank transfer and needs no return URL', async () => {
      const order = db.addOrder({ userId: buyer.sub });

      const created = await service.createAttempt(order.id, buyer, { methodCode: 'bank_transfer' });

      expect(created.action).toEqual({
        type: 'bank_transfer',
        instructions: expect.objectContaining({
          recipient: 'ООО «Зарифай»',
          amount: 500,
          paymentPurpose: `Оплата по заказу ${order.orderNumber} (предоплата 5%)`,
        }),
      });
      expect(db.findPayment(created.payment.id).status).toBe('PENDING');
    });

    test("refuses another buyer's order", async () => {
      const order = db.addOrder({ userId: 'someone-else' });

      await expect(
        service.createAttempt(order.id, buyer, { methodCode: 'test', returnUrl: RETURN_URL }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getAttempt', () => {
    test('a buyer reads their own attempt', async () => {
      const order = db.addOrder({ userId: buyer.sub });
      const created = await service.createAttempt(order.id, buyer, {
        methodCode: 'test',
        returnUrl: RETURN_URL,
      });

      const view = await service.getAttempt(order.id, created.payment.id, buyer);

      expect(view.id).toBe(created.payment.id);
      expect(view.status).toBe('PENDING');
    });

    test("a buyer cannot read another buyer's attempt", async () => {
      const order = db.addOrder({ userId: 'someone-else' });
      const payment = await db.payment.create({
        data: { orderId: order.id, provider: 'TEST', purpose: 'DEPOSIT', amount: '500', currency: 'RUB', createdById: 'someone-else' },
      });

      await expect(service.getAttempt(order.id, payment.id, buyer)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    test('an attempt is only found under its own order', async () => {
      const mine = db.addOrder({ userId: buyer.sub });
      const other = db.addOrder({ userId: buyer.sub });
      const created = await service.createAttempt(mine.id, buyer, {
        methodCode: 'test',
        returnUrl: RETURN_URL,
      });

      await expect(service.getAttempt(other.id, created.payment.id, buyer)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('manager actions on bank transfers', () => {
    test('marking a pending transfer received settles it and updates the order', async () => {
      const order = db.addOrder({ userId: buyer.sub });
      const created = await service.createAttempt(order.id, buyer, { methodCode: 'bank_transfer' });

      await service.markReceived(created.payment.id, manager, { reference: 'п/п № 77' });

      const row = db.findPayment(created.payment.id);
      expect(row.status).toBe('SUCCEEDED');
      expect(row.reference).toBe('п/п № 77');
      expect(row.recordedById).toBe(manager.sub);
      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('500.00');
    });

    test('refuses a received date in the future', async () => {
      const order = db.addOrder({ userId: buyer.sub });
      const created = await service.createAttempt(order.id, buyer, { methodCode: 'bank_transfer' });
      const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      await expect(
        service.markReceived(created.payment.id, manager, { reference: 'x', receivedAt: nextWeek }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.findPayment(created.payment.id).status).toBe('PENDING');
    });

    test('a hosted-page attempt cannot be marked received by hand', async () => {
      const order = db.addOrder({ userId: buyer.sub });
      const created = await service.createAttempt(order.id, buyer, {
        methodCode: 'test',
        returnUrl: RETURN_URL,
      });

      await expect(
        service.markReceived(created.payment.id, manager, { reference: 'x' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    test('a settled transfer cannot be marked received again', async () => {
      const order = db.addOrder({ userId: buyer.sub });
      const created = await service.createAttempt(order.id, buyer, { methodCode: 'bank_transfer' });
      await service.markReceived(created.payment.id, manager, { reference: 'x' });

      await expect(
        service.markReceived(created.payment.id, manager, { reference: 'x' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    test('cancelling a pending transfer leaves the order money untouched', async () => {
      const order = db.addOrder({ userId: buyer.sub });
      const created = await service.createAttempt(order.id, buyer, { methodCode: 'bank_transfer' });

      await service.cancelAttempt(created.payment.id, manager);

      expect(db.findPayment(created.payment.id).status).toBe('CANCELED');
      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('0.00');
    });

    test('an unknown attempt is reported as not found', async () => {
      await expect(service.cancelAttempt('nope', manager)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('regional managers', () => {
    const managerOf = (countries: string[], extra: Record<string, unknown> = {}): JwtUser => {
      const row = db.addUser({ role: 'MANAGER', managedCountries: countries, isBlocked: false, ...extra });
      return { sub: row.id, email: row.email, role: 'MANAGER' };
    };

    test('a manager of another country cannot mark a transfer received', async () => {
      const order = db.addOrder({ userId: buyer.sub, country: 'RU' });
      const created = await service.createAttempt(order.id, buyer, { methodCode: 'bank_transfer' });

      await expect(
        service.markReceived(created.payment.id, managerOf(['BY']), { reference: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(db.findPayment(created.payment.id).status).toBe('PENDING');
    });

    test('a manager of another country cannot record money by hand', async () => {
      const order = db.addOrder({ userId: buyer.sub, country: 'TR' });

      await expect(
        service.recordManualPayment(order.id, managerOf(['RU']), { amount: '100', reference: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('0.00');
    });

    test('a blocked manager loses their countries', async () => {
      const order = db.addOrder({ userId: buyer.sub, country: 'RU' });
      const created = await service.createAttempt(order.id, buyer, { methodCode: 'bank_transfer' });

      await expect(
        service.cancelAttempt(created.payment.id, managerOf(['RU'], { isBlocked: true })),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    test('the manager of the order country may act on it', async () => {
      const order = db.addOrder({ userId: buyer.sub, country: 'BY' });
      const created = await service.createAttempt(order.id, buyer, { methodCode: 'bank_transfer' });

      await service.cancelAttempt(created.payment.id, managerOf(['BY']));

      expect(db.findPayment(created.payment.id).status).toBe('CANCELED');
    });
  });
});
