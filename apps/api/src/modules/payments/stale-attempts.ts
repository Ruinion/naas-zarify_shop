import { PaymentProvider, PaymentTxStatus, type PaymentPurpose, type Prisma } from '@prisma/client';

/**
 * Pending attempts we can void without risking money that is really moving:
 * an invoice a manager settles by hand, and the fake TEST checkout. A real
 * hosted provider may still capture a payment the buyer already opened, so its
 * attempts are never voided here — a late success is still recorded (and shows
 * as OVERPAID / refund review) rather than lost.
 */
export const LOCALLY_VOIDABLE_PROVIDERS: PaymentProvider[] = [
  PaymentProvider.BANK_TRANSFER,
  PaymentProvider.TEST,
];

/** Public failure codes a voided attempt carries. */
export type VoidReason = 'superseded' | 'order_cancelled';

/**
 * Cancels the order's voidable PENDING attempts, e.g. when a new price or a
 * manual record makes their amounts stale. Run inside the transaction that
 * holds the order lock (order-lock.ts).
 */
export async function voidStaleAttempts(
  tx: Prisma.TransactionClient,
  orderId: string,
  reason: VoidReason,
  scope: { purpose?: PaymentPurpose; exceptPaymentId?: string } = {},
): Promise<number> {
  const { count } = await tx.payment.updateMany({
    where: {
      orderId,
      status: PaymentTxStatus.PENDING,
      provider: { in: LOCALLY_VOIDABLE_PROVIDERS },
      ...(scope.purpose ? { purpose: scope.purpose } : {}),
      ...(scope.exceptPaymentId ? { id: { not: scope.exceptPaymentId } } : {}),
    },
    data: { status: PaymentTxStatus.CANCELED, providerStatus: 'voided', failureReason: reason },
  });
  return count;
}
