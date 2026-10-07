import { OrderStatus, PaymentPurpose, PaymentStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

/**
 * Where an order stands money-wise. This module is the single interpreter of
 * order money: services, mappers and clients read the stage from here and never
 * re-derive it from raw columns.
 *
 *   AWAITING_DEPOSIT → AWAITING_CONFIRMATION → AWAITING_BALANCE → PAID | OVERPAID
 *   (cancelled: NONE when nothing was paid, REFUND_REVIEW when money is on it)
 */
export type PaymentStage =
  | 'AWAITING_DEPOSIT'
  | 'AWAITING_CONFIRMATION'
  | 'AWAITING_BALANCE'
  | 'PAID'
  | 'OVERPAID'
  | 'REFUND_REVIEW'
  | 'NONE';

export interface OrderMoney {
  status: OrderStatus;
  depositAmount: Decimal.Value;
  /** Null until a manager confirms the order. */
  finalTotal: Decimal.Value | null;
  /** Σ amount of SUCCEEDED payments. */
  paidAmount: Decimal.Value;
}

export interface PaymentState {
  stage: PaymentStage;
  /** What the buyer can pay right now; zero when nothing is payable. */
  amountDue: Decimal;
  /** Which stage a payment made now would settle; null when nothing is payable. */
  purpose: PaymentPurpose | null;
  /** The legacy enum, kept in step with the ledger for existing clients. */
  paymentStatus: PaymentStatus;
}

const ZERO = new Decimal(0);

/** Kopeck precision, half-up — the rounding every stored money column uses. */
export function roundMoney(value: Decimal.Value): Decimal {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function computeDepositAmount(total: Decimal.Value, percent: Decimal.Value): Decimal {
  return roundMoney(new Decimal(total).mul(percent).div(100));
}

export function computeFinalTotal(
  subtotal: Decimal.Value,
  finalDeliveryCost: Decimal.Value,
  priceAdjustment: Decimal.Value | null,
): Decimal {
  return roundMoney(new Decimal(subtotal).add(finalDeliveryCost).add(priceAdjustment ?? 0));
}

export function derivePaymentState(order: OrderMoney): PaymentState {
  const paid = new Decimal(order.paidAmount);
  const finalTotal = order.finalTotal === null ? null : new Decimal(order.finalTotal);
  const paymentStatus = legacyPaymentStatus(paid, finalTotal);

  if (order.status === OrderStatus.CANCELLED) {
    return {
      stage: paid.gt(0) ? 'REFUND_REVIEW' : 'NONE',
      amountDue: ZERO,
      purpose: null,
      paymentStatus,
    };
  }

  if (finalTotal === null) {
    const deposit = new Decimal(order.depositAmount);
    if (paid.lt(deposit)) {
      return {
        stage: 'AWAITING_DEPOSIT',
        amountDue: deposit.sub(paid),
        purpose: PaymentPurpose.DEPOSIT,
        paymentStatus,
      };
    }
    return { stage: 'AWAITING_CONFIRMATION', amountDue: ZERO, purpose: null, paymentStatus };
  }

  if (paid.lt(finalTotal)) {
    return {
      stage: 'AWAITING_BALANCE',
      amountDue: finalTotal.sub(paid),
      purpose: PaymentPurpose.BALANCE,
      paymentStatus,
    };
  }

  return {
    stage: paid.gt(finalTotal) ? 'OVERPAID' : 'PAID',
    amountDue: ZERO,
    purpose: null,
    paymentStatus,
  };
}

export interface OrderSettlement {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paidAt: Date | null;
}

/**
 * The order columns that follow from its money: the legacy payment status, the
 * fully-paid date, and CONFIRMED → PAID once the balance is in. Orders already
 * past PAID (e.g. shipped on credit) keep their fulfilment status.
 */
export function settleOrder(
  order: OrderMoney & { paidAt: Date | null },
  now: Date = new Date(),
): OrderSettlement {
  const { paymentStatus } = derivePaymentState(order);
  const fullyPaid = paymentStatus === PaymentStatus.PAID;
  return {
    status: fullyPaid && order.status === OrderStatus.CONFIRMED ? OrderStatus.PAID : order.status,
    paymentStatus,
    paidAt: fullyPaid ? (order.paidAt ?? now) : null,
  };
}

function legacyPaymentStatus(paid: Decimal, finalTotal: Decimal | null): PaymentStatus {
  if (paid.lte(0)) return PaymentStatus.UNPAID;
  if (finalTotal !== null && paid.gte(finalTotal)) return PaymentStatus.PAID;
  return PaymentStatus.PARTIAL;
}
