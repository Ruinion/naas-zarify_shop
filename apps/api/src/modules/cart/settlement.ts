import { Decimal } from '@prisma/client/runtime/library';
import { roundMoney } from '../payments/payment-state';

// Catalog prices are yuan (CATALOG_CURRENCY); orders are charged in roubles.
// One rule converts a cart, used both for the checkout figure (CartView.settlement)
// and for the order itself, so the two can never disagree: the unit price
// converts to the kopeck first, then multiplies by the quantity — an invoice's
// unit price × quantity is then exactly its line total.

export interface SettledLine {
  unitPrice: Decimal;
  total: Decimal;
}

/** One line at `rate` roubles per yuan. */
export function settleLine(unitPrice: Decimal.Value, quantity: number, rate: Decimal.Value): SettledLine {
  const unit = roundMoney(new Decimal(unitPrice).mul(rate));
  return { unitPrice: unit, total: unit.mul(quantity) };
}

/** Every line at `rate`, and their sum. */
export function settleCart(
  lines: ReadonlyArray<{ unitPrice: Decimal.Value; quantity: number }>,
  rate: Decimal.Value,
): { lines: SettledLine[]; subtotal: Decimal } {
  const settled = lines.map((line) => settleLine(line.unitPrice, line.quantity, rate));
  return { lines: settled, subtotal: settled.reduce((sum, line) => sum.add(line.total), new Decimal(0)) };
}
