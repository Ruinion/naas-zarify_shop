import type { BankTransferInstructions, PaymentStage, PaymentTxStatus } from '@/types';

/**
 * Pure rules behind the pay screen and the order's payment card. The server
 * decides every amount and stage; these only turn its answers into UI choices.
 */

const PAYABLE_STAGES: readonly PaymentStage[] = ['AWAITING_DEPOSIT', 'AWAITING_BALANCE'];

/** Whether the buyer can pay something on the order right now. */
export function isPayable(stage: PaymentStage, amountDue: number): boolean {
  return PAYABLE_STAGES.includes(stage) && amountDue > 0;
}

/** Label for the "pay" call to action, or null when nothing is payable. */
export function payCtaKey(stage: PaymentStage): 'payments.payDeposit' | 'payments.payBalance' | null {
  if (stage === 'AWAITING_DEPOSIT') return 'payments.payDeposit';
  if (stage === 'AWAITING_BALANCE') return 'payments.payBalance';
  return null;
}

export type StageTone = 'warning' | 'info' | 'success' | 'danger' | 'muted';

const STAGE_TONE: Record<PaymentStage, StageTone> = {
  AWAITING_DEPOSIT: 'warning',
  AWAITING_CONFIRMATION: 'info',
  AWAITING_BALANCE: 'warning',
  PAID: 'success',
  OVERPAID: 'danger',
  REFUND_REVIEW: 'danger',
  NONE: 'muted',
};

export function stageTone(stage: PaymentStage): StageTone {
  return STAGE_TONE[stage];
}

// ─── Polling an attempt after the hosted checkout ───

export type AttemptOutcome = 'succeeded' | 'failed' | 'pending';

/**
 * How the buyer got back from the hosted checkout: sent back by it (they
 * finished something there) or by closing it themselves.
 */
export type TrackedVia = 'returned' | 'closed';

export type PaymentResultState = 'checking' | 'succeeded' | 'failed' | 'pending' | 'notCompleted';

export const POLL_INTERVAL_MS = 2000;
/** After a return the webhook may lag: wait up to 30 s before "we will notify you". */
export const POLL_BUDGET_MS = 30_000;
/** After the buyer closed the checkout a payment is unlikely: a short look is enough. */
export const POLL_BUDGET_CLOSED_MS = 6_000;

export function attemptOutcome(status: PaymentTxStatus): AttemptOutcome {
  if (status === 'SUCCEEDED') return 'succeeded';
  if (status === 'PENDING') return 'pending';
  return 'failed';
}

export function pollBudgetMs(via: TrackedVia): number {
  return via === 'closed' ? POLL_BUDGET_CLOSED_MS : POLL_BUDGET_MS;
}

/** `null` outcome: the attempt has not been read yet. */
export function shouldKeepPolling(
  outcome: AttemptOutcome | null,
  state: { timedOut: boolean; errored: boolean },
): boolean {
  return !state.timedOut && !state.errored && (outcome === null || outcome === 'pending');
}

/**
 * What the pay screen says about a tracked attempt. A settled outcome always
 * wins; an unsettled one stops "checking" when the budget runs out or the
 * attempt cannot be read, so the screen never spins forever.
 */
export function paymentResultState(input: {
  outcome: AttemptOutcome | null;
  timedOut: boolean;
  errored: boolean;
  via: TrackedVia;
}): PaymentResultState {
  if (input.outcome === 'succeeded' || input.outcome === 'failed') return input.outcome;
  if (!input.timedOut && !input.errored) return 'checking';
  return input.via === 'closed' ? 'notCompleted' : 'pending';
}

/**
 * Buyer-facing message for a refused attempt, by HTTP status. `undefined` is a
 * network failure. Null means "use the generic error".
 */
export function payErrorKey(httpStatus: number | undefined): string | null {
  switch (httpStatus) {
    case 409:
      return 'payments.errors.nothingDue';
    case 400:
      return 'payments.errors.unavailable';
    case 429:
      return 'payments.errors.tooMany';
    case undefined:
    case 502:
    case 503:
    case 504:
      return 'payments.errors.provider';
    default:
      return null;
  }
}

/** The pay screen of an order; also the hosted checkout's return target. */
export function payScreenPath(orderId: string): string {
  return `/orders/${orderId}/pay`;
}

// ─── Bank transfer ───

export interface BankTransferRow {
  labelKey: string;
  value: string;
}

const BANK_ROWS: ReadonlyArray<[keyof BankTransferInstructions, string]> = [
  ['recipient', 'payments.bankRecipient'],
  ['inn', 'payments.bankInn'],
  ['kpp', 'payments.bankKpp'],
  ['bankName', 'payments.bankName'],
  ['bik', 'payments.bankBik'],
  ['account', 'payments.bankAccount'],
  ['corrAccount', 'payments.bankCorrAccount'],
  ['swift', 'payments.bankSwift'],
  ['iban', 'payments.bankIban'],
  ['paymentPurpose', 'payments.bankPurpose'],
];

/** The requisites to show (and copy), in bank-form order; empty ones left out. */
export function bankTransferRows(instructions: BankTransferInstructions): BankTransferRow[] {
  return BANK_ROWS.flatMap(([field, labelKey]) => {
    const value = instructions[field];
    return typeof value === 'string' && value.trim() !== '' ? [{ labelKey, value }] : [];
  });
}
