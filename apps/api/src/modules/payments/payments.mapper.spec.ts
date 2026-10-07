import { Decimal } from '@prisma/client/runtime/library';
import type { Payment } from '@prisma/client';
import { toPaymentView } from './payments.mapper';

const payment = (failureReason: string | null): Payment =>
  ({
    id: 'p1',
    orderId: 'o1',
    methodId: null,
    provider: 'TEST',
    purpose: 'DEPOSIT',
    status: 'FAILED',
    amount: new Decimal('500.00'),
    currency: 'RUB',
    providerPaymentId: 'test_p1',
    providerStatus: 'canceled',
    confirmationUrl: null,
    returnUrl: null,
    failureReason,
    reference: null,
    createdById: 'u1',
    recordedById: null,
    expiresAt: null,
    paidAt: null,
    createdAt: new Date('2026-10-07T10:00:00.000Z'),
    updatedAt: new Date('2026-10-07T10:00:00.000Z'),
  }) as Payment;

describe('toPaymentView', () => {
  test.each([
    'provider_unavailable',
    'declined_by_tester',
    'canceled_by_manager',
    'superseded',
    'order_cancelled',
    'expired',
  ])('passes the known failure code %s through', (code) => {
    expect(toPaymentView(payment(code)).failureReason).toBe(code);
  });

  test('never shows buyers raw provider text', () => {
    expect(toPaymentView(payment('connect ETIMEDOUT 10.0.0.7:443')).failureReason).toBe('payment_failed');
  });

  test('keeps a missing reason missing', () => {
    expect(toPaymentView(payment(null)).failureReason).toBeNull();
  });
});
