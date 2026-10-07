import { OrderStatus, PaymentPurpose, PaymentStatus } from '@prisma/client';
import {
  computeDepositAmount,
  computeFinalTotal,
  derivePaymentState,
  settleOrder,
  type OrderMoney,
} from './payment-state';

/**
 * The money stages of an order: deposit → manager confirmation → balance.
 * Every amount here is RUB with kopeck precision, as stored on `orders`.
 */
const order = (overrides: Partial<OrderMoney> = {}): OrderMoney => ({
  status: OrderStatus.NEW,
  depositAmount: '500.00',
  finalTotal: null,
  paidAmount: '0.00',
  ...overrides,
});

describe('computeDepositAmount', () => {
  test('takes the percentage of the total and rounds half-up to kopecks', () => {
    // 1234.57 × 5% = 61.7285 → 61.73
    expect(computeDepositAmount('1234.57', '5').toFixed(2)).toBe('61.73');
  });

  test('rounds an exact half kopeck up', () => {
    // 10.10 × 5% = 0.505 → 0.51
    expect(computeDepositAmount('10.10', '5').toFixed(2)).toBe('0.51');
  });

  test('is zero when the deposit percent is zero', () => {
    expect(computeDepositAmount('99999.99', '0').toFixed(2)).toBe('0.00');
  });

  test('equals the total at one hundred percent', () => {
    expect(computeDepositAmount('1500.40', '100').toFixed(2)).toBe('1500.40');
  });
});

describe('computeFinalTotal', () => {
  test('adds the final delivery cost and a signed adjustment to the subtotal', () => {
    expect(computeFinalTotal('10000.00', '1500.00', '-2000.00').toFixed(2)).toBe('9500.00');
  });

  test('treats a missing adjustment as zero', () => {
    expect(computeFinalTotal('10000.00', '1500.00', null).toFixed(2)).toBe('11500.00');
  });
});

describe('derivePaymentState', () => {
  test('a new order with nothing paid awaits its deposit', () => {
    const state = derivePaymentState(order());

    expect(state.stage).toBe('AWAITING_DEPOSIT');
    expect(state.purpose).toBe(PaymentPurpose.DEPOSIT);
    expect(state.amountDue.toFixed(2)).toBe('500.00');
    expect(state.paymentStatus).toBe(PaymentStatus.UNPAID);
  });

  test('a partly paid deposit leaves the remainder of the deposit due', () => {
    const state = derivePaymentState(order({ paidAmount: '200.00' }));

    expect(state.stage).toBe('AWAITING_DEPOSIT');
    expect(state.amountDue.toFixed(2)).toBe('300.00');
    expect(state.paymentStatus).toBe(PaymentStatus.PARTIAL);
  });

  test('a covered deposit waits for the manager and nothing is payable', () => {
    const state = derivePaymentState(order({ paidAmount: '500.00' }));

    expect(state.stage).toBe('AWAITING_CONFIRMATION');
    expect(state.purpose).toBeNull();
    expect(state.amountDue.toFixed(2)).toBe('0.00');
    expect(state.paymentStatus).toBe(PaymentStatus.PARTIAL);
  });

  test('a zero deposit skips straight to awaiting confirmation', () => {
    const state = derivePaymentState(order({ depositAmount: '0.00' }));

    expect(state.stage).toBe('AWAITING_CONFIRMATION');
    expect(state.amountDue.toFixed(2)).toBe('0.00');
    expect(state.paymentStatus).toBe(PaymentStatus.UNPAID);
  });

  test('a confirmed order owes the final total minus what was paid', () => {
    const state = derivePaymentState(
      order({ status: OrderStatus.CONFIRMED, finalTotal: '9500.00', paidAmount: '500.00' }),
    );

    expect(state.stage).toBe('AWAITING_BALANCE');
    expect(state.purpose).toBe(PaymentPurpose.BALANCE);
    expect(state.amountDue.toFixed(2)).toBe('9000.00');
    expect(state.paymentStatus).toBe(PaymentStatus.PARTIAL);
  });

  test('a confirmed order paid in full is paid', () => {
    const state = derivePaymentState(
      order({ status: OrderStatus.PAID, finalTotal: '9500.00', paidAmount: '9500.00' }),
    );

    expect(state.stage).toBe('PAID');
    expect(state.purpose).toBeNull();
    expect(state.amountDue.toFixed(2)).toBe('0.00');
    expect(state.paymentStatus).toBe(PaymentStatus.PAID);
  });

  test('paying more than the final total is flagged as overpaid', () => {
    const state = derivePaymentState(
      order({ status: OrderStatus.PAID, finalTotal: '400.00', paidAmount: '500.00' }),
    );

    expect(state.stage).toBe('OVERPAID');
    expect(state.amountDue.toFixed(2)).toBe('0.00');
    expect(state.paymentStatus).toBe(PaymentStatus.PAID);
  });

  test('a balance stays payable after the order moves on to shipping', () => {
    const state = derivePaymentState(
      order({ status: OrderStatus.SHIPPED, finalTotal: '9500.00', paidAmount: '500.00' }),
    );

    expect(state.stage).toBe('AWAITING_BALANCE');
    expect(state.amountDue.toFixed(2)).toBe('9000.00');
  });

  test('a cancelled order with money on it needs a refund review', () => {
    const state = derivePaymentState(
      order({ status: OrderStatus.CANCELLED, paidAmount: '500.00' }),
    );

    expect(state.stage).toBe('REFUND_REVIEW');
    expect(state.purpose).toBeNull();
    expect(state.amountDue.toFixed(2)).toBe('0.00');
  });

  test('a cancelled order with nothing paid has no payment stage', () => {
    const state = derivePaymentState(order({ status: OrderStatus.CANCELLED }));

    expect(state.stage).toBe('NONE');
    expect(state.amountDue.toFixed(2)).toBe('0.00');
    expect(state.paymentStatus).toBe(PaymentStatus.UNPAID);
  });
});

describe('settleOrder', () => {
  const now = new Date('2026-10-06T12:00:00.000Z');

  test('a confirmed order that is fully paid becomes paid, dated now', () => {
    const settled = settleOrder(
      { ...order({ status: OrderStatus.CONFIRMED, finalTotal: '9500.00', paidAmount: '9500.00' }), paidAt: null },
      now,
    );

    expect(settled).toEqual({ status: OrderStatus.PAID, paymentStatus: PaymentStatus.PAID, paidAt: now });
  });

  test('keeps the original paid date of an order that was already paid', () => {
    const earlier = new Date('2026-10-01T09:00:00.000Z');

    const settled = settleOrder(
      { ...order({ status: OrderStatus.PAID, finalTotal: '100.00', paidAmount: '150.00' }), paidAt: earlier },
      now,
    );

    expect(settled.paidAt).toBe(earlier);
  });

  test('a partly paid order keeps its status and has no paid date', () => {
    const settled = settleOrder({ ...order({ paidAmount: '500.00' }), paidAt: null }, now);

    expect(settled).toEqual({ status: OrderStatus.NEW, paymentStatus: PaymentStatus.PARTIAL, paidAt: null });
  });

  test('an order shipped on credit stays in its fulfilment status once paid', () => {
    const settled = settleOrder(
      { ...order({ status: OrderStatus.SHIPPED, finalTotal: '9500.00', paidAmount: '9500.00' }), paidAt: null },
      now,
    );

    expect(settled.status).toBe(OrderStatus.SHIPPED);
    expect(settled.paymentStatus).toBe(PaymentStatus.PAID);
  });
});
