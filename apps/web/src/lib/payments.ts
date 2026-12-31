import { isAxiosError } from 'axios';
import type {
  BankTransferInstructions,
  PaymentStage,
  PaymentTxStatus,
} from '@zarify/shared-types';

/**
 * Pure rules behind the pay page and the order's payment card. The server
 * decides every amount and stage; these only turn its answers into UI choices.
 * (Same rules as apps/mobile/src/lib/payments.ts — keep them in step.)
 */

const PAYABLE_STAGES: readonly PaymentStage[] = ['AWAITING_DEPOSIT', 'AWAITING_BALANCE'];

export function isPayable(stage: PaymentStage, amountDue: number): boolean {
  return PAYABLE_STAGES.includes(stage) && amountDue > 0;
}

export function payCtaKey(stage: PaymentStage): string | null {
  if (stage === 'AWAITING_DEPOSIT') return 'payments.payDeposit';
  if (stage === 'AWAITING_BALANCE') return 'payments.payBalance';
  return null;
}

/** Tailwind classes per stage, matching the order-status badges. */
export const STAGE_BADGE: Record<PaymentStage, string> = {
  AWAITING_DEPOSIT: 'text-primary bg-primary/10',
  AWAITING_CONFIRMATION: 'text-blue-400 bg-blue-400/10',
  AWAITING_BALANCE: 'text-primary bg-primary/10',
  PAID: 'text-success bg-success/10',
  OVERPAID: 'text-error bg-error/10',
  REFUND_REVIEW: 'text-error bg-error/10',
  NONE: 'text-cream/40 bg-cream/5',
};

// ─── Polling an attempt after the hosted checkout ───

export type AttemptOutcome = 'succeeded' | 'failed' | 'pending';

/** Polls every 2 s for up to 30 s, then tells the buyer we will notify them. */
export const POLL_INTERVAL_MS = 2000;
export const POLL_BUDGET_MS = 30_000;

export function attemptOutcome(status: PaymentTxStatus): AttemptOutcome {
  if (status === 'SUCCEEDED') return 'succeeded';
  if (status === 'PENDING') return 'pending';
  return 'failed';
}

/**
 * A refusal that retrying will not change (a missing or foreign order or
 * attempt). Network errors, 5xx, timeouts and rate limits are worth a retry.
 */
export function isPermanentFailure(error: unknown): boolean {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  return status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** Buyer-facing message key for a refused attempt. */
export function payErrorKey(error: unknown): string {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  switch (status) {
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
      return 'payments.errors.generic';
  }
}

// ─── Formatting ───

/**
 * Order money is charged in roubles: an exact RUB amount, whatever the
 * display currency. Whole roubles unless there are kopecks: the figure has to
 * match the transfer, so it is never rounded away.
 */
export function formatRub(amount: number): string {
  const hasKopecks = Math.round(amount * 100) % 100 !== 0;
  const [whole, dec] = amount.toFixed(hasKopecks ? 2 : 0).split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${dec ? `.${dec}` : ''} ₽`;
}

/** The web dictionary has no interpolation: `{name}` placeholders are filled here. */
export function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.split(`{${key}}`).join(String(value)),
    template,
  );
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
