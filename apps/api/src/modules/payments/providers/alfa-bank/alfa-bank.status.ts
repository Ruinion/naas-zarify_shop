import { PaymentTxStatus } from '@prisma/client';

/**
 * RBS `orderStatus` → our PaymentTxStatus.
 * @see https://pay.alfabank.ru/documentation (getOrderStatusExtended)
 *
 * 0 registered / waiting
 * 1 held (pre-auth)
 * 2 authorized / deposited (paid)
 * 3 authorization canceled
 * 4 refunded
 * 5 ACS / 3DS in progress
 * 6 authorization declined
 */
export function mapAlfaOrderStatus(orderStatus: number): {
  status: PaymentTxStatus;
  providerStatus: string;
  failureReason?: string | null;
} {
  switch (orderStatus) {
    case 2:
      return { status: PaymentTxStatus.SUCCEEDED, providerStatus: String(orderStatus) };
    case 3:
      return {
        status: PaymentTxStatus.CANCELED,
        providerStatus: String(orderStatus),
        failureReason: 'canceled',
      };
    case 4:
      // Refunded after success — ledger treats this as canceled for v1.
      return {
        status: PaymentTxStatus.CANCELED,
        providerStatus: String(orderStatus),
        failureReason: 'refunded',
      };
    case 6:
      return {
        status: PaymentTxStatus.FAILED,
        providerStatus: String(orderStatus),
        failureReason: 'declined',
      };
    case 0:
    case 1:
    case 5:
    default:
      return { status: PaymentTxStatus.PENDING, providerStatus: String(orderStatus) };
  }
}
