import type { Currency } from '@prisma/client';
import type { Decimal } from '@prisma/client/runtime/library';

/** ISO 4217 numeric codes used by the Alfa RBS gateway. */
const CURRENCY_NUMERIC: Record<Currency, string> = {
  RUB: '643',
  USD: '840',
  CNY: '156',
  TRY: '949',
};

/**
 * Convert a ledger Decimal amount to the RBS minor-unit integer (kopecks /
 * cents). RBS rejects fractional amounts.
 */
export function toMinorUnits(amount: Decimal): number {
  return Math.round(amount.toNumber() * 100);
}

/** Format a minor-unit integer back to the "61.73" string the ledger compares. */
export function fromMinorUnits(minor: number): string {
  return (minor / 100).toFixed(2);
}

export function currencyNumeric(currency: Currency): string {
  return CURRENCY_NUMERIC[currency];
}
