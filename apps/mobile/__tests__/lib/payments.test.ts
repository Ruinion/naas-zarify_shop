import '../helpers/disable-expo-lazy-fetch';
import {
  attemptOutcome,
  bankTransferRows,
  isPayable,
  payCtaKey,
  payErrorKey,
  paymentResultState,
  payScreenPath,
  pollBudgetMs,
  shouldKeepPolling,
  stageTone,
  POLL_BUDGET_CLOSED_MS,
  POLL_BUDGET_MS,
} from '@/lib/payments';
import type { BankTransferInstructions } from '@/types';

describe('isPayable', () => {
  it('is true only for the deposit and balance stages with money due', () => {
    expect(isPayable('AWAITING_DEPOSIT', 500)).toBe(true);
    expect(isPayable('AWAITING_BALANCE', 9000)).toBe(true);
    expect(isPayable('AWAITING_BALANCE', 0)).toBe(false);
    expect(isPayable('AWAITING_CONFIRMATION', 0)).toBe(false);
    expect(isPayable('PAID', 0)).toBe(false);
  });
});

describe('payCtaKey', () => {
  it('names the deposit or the balance', () => {
    expect(payCtaKey('AWAITING_DEPOSIT')).toBe('payments.payDeposit');
    expect(payCtaKey('AWAITING_BALANCE')).toBe('payments.payBalance');
    expect(payCtaKey('PAID')).toBeNull();
  });
});

describe('stageTone', () => {
  it('maps every stage to a tone', () => {
    expect(stageTone('AWAITING_DEPOSIT')).toBe('warning');
    expect(stageTone('AWAITING_CONFIRMATION')).toBe('info');
    expect(stageTone('AWAITING_BALANCE')).toBe('warning');
    expect(stageTone('PAID')).toBe('success');
    expect(stageTone('OVERPAID')).toBe('danger');
    expect(stageTone('REFUND_REVIEW')).toBe('danger');
    expect(stageTone('NONE')).toBe('muted');
  });
});

describe('attemptOutcome and polling', () => {
  // Budgets are time-based: a fetch counter lives on the cached query, so a
  // reused attempt id would start a second visit with the budget already spent.
  it('classifies attempt statuses', () => {
    expect(attemptOutcome('SUCCEEDED')).toBe('succeeded');
    expect(attemptOutcome('FAILED')).toBe('failed');
    expect(attemptOutcome('CANCELED')).toBe('failed');
    expect(attemptOutcome('PENDING')).toBe('pending');
  });

  it('waits longer after the checkout sent the buyer back than after they closed it', () => {
    expect(pollBudgetMs('returned')).toBe(POLL_BUDGET_MS);
    expect(pollBudgetMs('closed')).toBe(POLL_BUDGET_CLOSED_MS);
    expect(POLL_BUDGET_CLOSED_MS).toBeLessThan(POLL_BUDGET_MS);
  });

  it('polls an unknown or pending attempt until the budget runs out or a read fails', () => {
    const live = { timedOut: false, errored: false };
    expect(shouldKeepPolling(null, live)).toBe(true);
    expect(shouldKeepPolling('pending', live)).toBe(true);
    expect(shouldKeepPolling('pending', { timedOut: true, errored: false })).toBe(false);
    expect(shouldKeepPolling(null, { timedOut: false, errored: true })).toBe(false);
  });

  it('never polls a settled attempt', () => {
    const live = { timedOut: false, errored: false };
    expect(shouldKeepPolling('succeeded', live)).toBe(false);
    expect(shouldKeepPolling('failed', live)).toBe(false);
  });
});

describe('paymentResultState', () => {
  const base = { outcome: null, timedOut: false, errored: false, via: 'returned' } as const;

  it('shows a settled outcome as soon as it is known, whatever else happened', () => {
    expect(paymentResultState({ ...base, outcome: 'succeeded' })).toBe('succeeded');
    expect(paymentResultState({ ...base, outcome: 'failed', via: 'closed', timedOut: true })).toBe('failed');
  });

  it('keeps checking while the attempt is unknown or pending within the budget', () => {
    expect(paymentResultState(base)).toBe('checking');
    expect(paymentResultState({ ...base, outcome: 'pending' })).toBe('checking');
  });

  it('says the payment is on its way once the budget runs out after a return', () => {
    expect(paymentResultState({ ...base, outcome: 'pending', timedOut: true })).toBe('pending');
  });

  it('says the payment was not completed when the buyer closed the checkout and nothing settled', () => {
    expect(paymentResultState({ ...base, outcome: 'pending', via: 'closed', timedOut: true })).toBe(
      'notCompleted',
    );
  });

  it('stops spinning when the attempt cannot be read', () => {
    expect(paymentResultState({ ...base, errored: true })).toBe('pending');
    expect(paymentResultState({ ...base, errored: true, via: 'closed' })).toBe('notCompleted');
  });
});

describe('payErrorKey', () => {
  it('maps API refusals to buyer-facing messages', () => {
    expect(payErrorKey(409)).toBe('payments.errors.nothingDue');
    expect(payErrorKey(400)).toBe('payments.errors.unavailable');
    expect(payErrorKey(429)).toBe('payments.errors.tooMany');
    expect(payErrorKey(502)).toBe('payments.errors.provider');
    expect(payErrorKey(undefined)).toBe('payments.errors.provider');
    expect(payErrorKey(500)).toBeNull();
  });
});

describe('payScreenPath', () => {
  it('points at the pay screen of the order', () => {
    expect(payScreenPath('o-1')).toBe('/orders/o-1/pay');
  });
});

describe('bankTransferRows', () => {
  const instructions: BankTransferInstructions = {
    recipient: 'ООО «Зарифай»',
    inn: '7701234567',
    kpp: null,
    bankName: 'ПАО Сбербанк',
    bik: '044525225',
    account: '40702810938000012345',
    corrAccount: null,
    swift: null,
    iban: null,
    amount: 500,
    currency: 'RUB',
    paymentPurpose: 'Оплата по заказу ZS-1 (предоплата 5%)',
  };

  it('lists the filled requisites in a fixed order and leaves out empty ones', () => {
    expect(bankTransferRows(instructions).map((row) => row.labelKey)).toEqual([
      'payments.bankRecipient',
      'payments.bankInn',
      'payments.bankName',
      'payments.bankBik',
      'payments.bankAccount',
      'payments.bankPurpose',
    ]);
  });

  it('copies the raw value of each requisite', () => {
    expect(bankTransferRows(instructions)[4]).toEqual({
      labelKey: 'payments.bankAccount',
      value: '40702810938000012345',
    });
  });
});
