import { NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { TestCheckoutService } from './test-checkout.service';
import { TestProvider } from './test.provider';
import { signTestCheckout } from './test-checkout.signature';
import { renderTestCheckoutPage } from './test-checkout.page';
import { PaymentLedgerService } from '../../payment-ledger.service';
import { FakePrisma } from '../../testing/fake-prisma';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { NotificationsService } from '../../../notifications/notifications.service';

const SECRET = 'a-test-signing-secret-that-is-long-enough';

describe('TestCheckoutService', () => {
  let db: FakePrisma;
  let service: TestCheckoutService;
  let env: Record<string, string>;

  beforeEach(() => {
    db = new FakePrisma();
    env = {
      PAYMENTS_TEST_PROVIDER_ENABLED: 'true',
      PAYMENTS_TEST_SIGNING_SECRET: SECRET,
      API_PUBLIC_URL: 'https://api.example.com',
    };
    const config = { get: jest.fn((key: string, fallback?: string) => env[key] ?? fallback) };
    const ledger = new PaymentLedgerService(
      db as unknown as PrismaService,
      { create: jest.fn().mockResolvedValue(undefined) } as unknown as NotificationsService,
    );
    service = new TestCheckoutService(
      db as unknown as PrismaService,
      ledger,
      new TestProvider(config as unknown as ConfigService),
      config as unknown as ConfigService,
    );
  });

  const testPayment = async (overrides: Record<string, unknown> = {}) => {
    const order = db.addOrder({ userId: db.addUser().id });
    const payment = await db.payment.create({
      data: {
        orderId: order.id,
        provider: 'TEST',
        purpose: 'DEPOSIT',
        amount: '500.00',
        currency: 'RUB',
        createdById: order.userId,
        returnUrl: 'zarify://orders/x/pay',
        ...overrides,
      },
    });
    return { order, payment, sig: signTestCheckout(payment.id, SECRET) };
  };

  test('shows the order and amount of a signed pending test payment', async () => {
    const { order, payment, sig } = await testPayment();

    await expect(service.view(payment.id, sig)).resolves.toEqual({
      orderNumber: order.orderNumber,
      amount: '500.00',
      currency: 'RUB',
      purpose: 'DEPOSIT',
      status: 'PENDING',
    });
  });

  test('paying settles the payment and sends the buyer back with its id', async () => {
    const { order, payment, sig } = await testPayment();

    const back = await service.complete(payment.id, sig, 'pay');

    expect(back).toBe(`zarify://orders/x/pay?paymentId=${payment.id}`);
    expect(db.findPayment(payment.id).status).toBe('SUCCEEDED');
    expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('500.00');
  });

  test('declining fails the payment and leaves the order unpaid', async () => {
    const { order, payment, sig } = await testPayment();

    await service.complete(payment.id, sig, 'decline');

    expect(db.findPayment(payment.id).status).toBe('FAILED');
    expect(db.findPayment(payment.id).failureReason).toBe('declined_by_tester');
    expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('0.00');
  });

  test('completing twice is harmless', async () => {
    const { order, payment, sig } = await testPayment();

    await service.complete(payment.id, sig, 'pay');
    await service.complete(payment.id, sig, 'decline');

    expect(db.findPayment(payment.id).status).toBe('SUCCEEDED');
    expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('500.00');
  });

  test('a bad signature is indistinguishable from a missing payment', async () => {
    const { payment } = await testPayment();

    await expect(service.view(payment.id, 'f'.repeat(64))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.complete(payment.id, undefined, 'pay')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(db.findPayment(payment.id).status).toBe('PENDING');
  });

  test('an expired test payment can no longer be paid', async () => {
    const { order, payment, sig } = await testPayment({
      expiresAt: new Date(Date.now() - 1000),
    });

    const back = await service.complete(payment.id, sig, 'pay');

    expect(back).toBe(`zarify://orders/x/pay?paymentId=${payment.id}`);
    expect(db.findPayment(payment.id)).toEqual(
      expect.objectContaining({ status: 'CANCELED', failureReason: 'expired' }),
    );
    expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('0.00');
  });

  test('the provider gives test payments a limited lifetime', async () => {
    const provider = new TestProvider({
      get: (key: string) => env[key],
    } as unknown as ConfigService);

    const result = await provider.createPayment({ paymentId: 'p1' } as never);

    expect(result.expiresAt!.getTime() - Date.now()).toBeGreaterThan(29 * 60 * 1000);
    expect(result.expiresAt!.getTime() - Date.now()).toBeLessThanOrEqual(30 * 60 * 1000);
  });

  test('only test-provider payments can be settled here', async () => {
    const { payment, sig } = await testPayment({ provider: 'BANK_TRANSFER' });

    await expect(service.complete(payment.id, sig, 'pay')).rejects.toBeInstanceOf(NotFoundException);
  });

  test('does not exist where the test provider is switched off', async () => {
    const { payment, sig } = await testPayment();
    env.PAYMENTS_TEST_PROVIDER_ENABLED = 'false';

    expect(service.isEnabled()).toBe(false);
    await expect(service.view(payment.id, sig)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('renderTestCheckoutPage', () => {
  test('escapes every value it prints', () => {
    const html = renderTestCheckoutPage(
      {
        orderNumber: '<script>alert(1)</script>',
        amount: '500.00',
        currency: 'RUB',
        purpose: 'DEPOSIT',
        status: 'PENDING',
      },
      'payment-1',
      'sig"onmouseover="x',
    );

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('value="sig&quot;onmouseover=&quot;x"');
  });

  test('offers pay and decline while pending, and only a notice once settled', () => {
    const view = { orderNumber: 'ZS-1', amount: '500.00', currency: 'RUB', purpose: 'DEPOSIT' } as const;

    const pending = renderTestCheckoutPage({ ...view, status: 'PENDING' }, 'p', 's');
    const settled = renderTestCheckoutPage({ ...view, status: 'SUCCEEDED' }, 'p', 's');

    expect(pending).toContain('value="pay"');
    expect(pending).toContain('value="decline"');
    expect(settled).not.toContain('value="pay"');
  });
});
