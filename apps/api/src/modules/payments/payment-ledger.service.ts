import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentProvider,
  PaymentPurpose,
  PaymentStatus,
  PaymentTxStatus,
  Prisma,
  Role,
  type Order,
  type Payment,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { derivePaymentState, settleOrder } from './payment-state';
import { lockOrder } from './order-lock';
import { voidStaleAttempts } from './stale-attempts';
import type { ProviderStatus } from './providers/payment-provider';

export interface ManualPaymentInput {
  amount: Decimal.Value;
  /** Defaults to whatever the order is waiting for. */
  purpose?: PaymentPurpose;
  reference: string;
  receivedAt?: string | Date;
  /**
   * The manager confirms the money really arrived although it exceeds what is
   * owed (e.g. the buyer paid twice). The order then reads as overpaid.
   */
  allowOverpayment?: boolean;
}

export interface SettleOptions {
  /** Manager who confirmed the money arrived (offline methods). */
  recordedById?: string;
  reference?: string;
  paidAt?: Date;
}

interface Settled {
  payment: Payment;
  order: Order | null;
}

/**
 * The only writer of order money. Settles payment attempts and keeps
 * `orders.paid_amount` = Σ SUCCEEDED payments, with the order's payment status,
 * paid date and CONFIRMED → PAID transition derived from it (payment-state.ts).
 *
 * Idempotent by construction: each write locks the order row, re-reads the
 * attempt, acts only on PENDING attempts, and recomputes the paid amount from
 * the ledger instead of incrementing it. Webhooks, the reconcile job and the
 * test checkout can all report the same result without double counting.
 */
@Injectable()
export class PaymentLedgerService {
  private readonly logger = new Logger(PaymentLedgerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Moves a PENDING attempt to the status a provider reported. Returns true when
   * this call changed the attempt; false when it was already final, unknown, or
   * the report was rejected.
   */
  async applyProviderStatus(
    paymentId: string,
    report: ProviderStatus,
    options: SettleOptions = {},
  ): Promise<boolean> {
    if (report.status === PaymentTxStatus.PENDING) {
      await this.prisma.payment.updateMany({
        where: { id: paymentId, status: PaymentTxStatus.PENDING },
        data: { providerStatus: report.providerStatus },
      });
      return false;
    }

    const outcome = await this.prisma.$transaction(async (tx): Promise<Settled | null> => {
      const head = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!head) return null;

      await lockOrder(tx, head.orderId);
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment || payment.status !== PaymentTxStatus.PENDING) return null;

      if (report.status === PaymentTxStatus.SUCCEEDED && !matchesAttempt(payment, report)) {
        await this.recordMismatch(tx, payment, report);
        return null;
      }

      const succeeded = report.status === PaymentTxStatus.SUCCEEDED;
      const settled = await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: report.status,
          providerStatus: report.providerStatus,
          failureReason: report.failureReason ?? null,
          paidAt: succeeded ? (options.paidAt ?? report.paidAt ?? new Date()) : null,
          recordedById: options.recordedById,
          reference: options.reference ?? payment.reference,
        },
      });

      if (!succeeded) return { payment: settled, order: null };

      // The stage this attempt paid is settled: our other open attempts for it
      // would only invite paying twice.
      await voidStaleAttempts(tx, payment.orderId, 'superseded', {
        purpose: payment.purpose,
        exceptPaymentId: payment.id,
      });
      return { payment: settled, order: await this.recompute(tx, payment.orderId) };
    });

    if (!outcome) return false;
    if (outcome.order) await this.notifyPaymentReceived(outcome.order, outcome.payment);
    return true;
  }

  /**
   * Records money that reached the account outside the app (manager action).
   * Guarded against the usual bookkeeping slips: a double submit (same bank
   * reference), a typo larger than what is owed (unless `allowOverpayment`), a
   * date in the future, and money booked onto a cancelled order.
   */
  async recordManualPayment(
    orderId: string,
    managerId: string,
    input: ManualPaymentInput,
  ): Promise<Settled> {
    const paidAt = receivedDate(input.receivedAt);
    const reference = input.reference.trim();
    const amount = new Decimal(input.amount);

    const outcome = await this.prisma.$transaction(async (tx): Promise<Settled> => {
      await lockOrder(tx, orderId);
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new NotFoundException('Order not found');
      await this.assertRecordable(tx, order, reference, amount, input.allowOverpayment === true);

      const purpose =
        input.purpose ??
        derivePaymentState(order).purpose ??
        (order.finalTotal === null ? PaymentPurpose.DEPOSIT : PaymentPurpose.BALANCE);

      const payment = await tx.payment.create({
        data: {
          orderId,
          provider: PaymentProvider.BANK_TRANSFER,
          purpose,
          status: PaymentTxStatus.SUCCEEDED,
          amount,
          currency: order.currency,
          reference,
          providerStatus: 'manual',
          createdById: managerId,
          recordedById: managerId,
          paidAt,
        },
      });

      // The amount still due just changed: open invoices for the old amount are stale.
      await voidStaleAttempts(tx, orderId, 'superseded');
      return { payment, order: await this.recompute(tx, orderId) };
    });

    await this.notifyPaymentReceived(outcome.order as Order, outcome.payment);
    return outcome;
  }

  private async assertRecordable(
    tx: Prisma.TransactionClient,
    order: Order,
    reference: string,
    amount: Decimal,
    allowOverpayment: boolean,
  ): Promise<void> {
    if (order.status === OrderStatus.CANCELLED) {
      throw new ConflictException('Cannot record money on a cancelled order');
    }
    const duplicate = await tx.payment.findFirst({
      where: { orderId: order.id, reference, status: PaymentTxStatus.SUCCEEDED },
    });
    if (duplicate) {
      throw new ConflictException(`A payment with reference "${reference}" is already recorded`);
    }
    // Unconfirmed orders are bounded by the estimate, so a buyer may prepay in
    // full. Above that is a typo unless the manager says otherwise.
    const owed = new Decimal(order.finalTotal ?? order.total).sub(order.paidAmount);
    if (amount.gt(owed) && !allowOverpayment) {
      throw new BadRequestException(
        `The amount exceeds what is still owed on this order (${owed.toFixed(2)} ${order.currency}). ` +
          'If this money really arrived, record it as an overpayment.',
      );
    }
  }

  /** Re-derives the order's money columns from its SUCCEEDED payments. */
  private async recompute(tx: Prisma.TransactionClient, orderId: string): Promise<Order> {
    const sum = await tx.payment.aggregate({
      where: { orderId, status: PaymentTxStatus.SUCCEEDED },
      _sum: { amount: true },
    });
    const paidAmount = sum._sum.amount ?? new Decimal(0);
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId } });

    return tx.order.update({
      where: { id: orderId },
      data: { paidAmount, ...settleOrder({ ...order, paidAmount }) },
    });
  }

  private async recordMismatch(
    tx: Prisma.TransactionClient,
    payment: Payment,
    report: ProviderStatus,
  ): Promise<void> {
    const error =
      `Provider reported ${report.amount} ${report.currency} for an attempt of ` +
      `${new Decimal(payment.amount).toFixed(2)} ${payment.currency}; not applied`;
    await tx.paymentEvent.create({
      data: {
        provider: payment.provider,
        eventType: 'amount_mismatch',
        providerObjectId: payment.providerPaymentId,
        paymentId: payment.id,
        payload: { ...report, paidAt: report.paidAt?.toISOString() ?? null },
        error,
      },
    });
    this.logger.error(`Payment ${payment.id}: ${error}`);
  }

  /** Post-commit side effect: a failure here must never undo a settled payment. */
  private async notifyPaymentReceived(order: Order, payment: Payment): Promise<void> {
    const amount = new Decimal(payment.amount).toFixed(2);
    const fullyPaid = order.paymentStatus === PaymentStatus.PAID;
    const metadata = {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.paymentStatus,
      amount: Number(amount),
      currency: payment.currency,
      purpose: payment.purpose,
      titleKey: 'notifications.paymentStatusTitle',
      isPaymentUpdate: true,
    };

    try {
      await this.notifications.create(order.userId, {
        title: 'Оплата получена',
        body:
          `Заказ ${order.orderNumber}: получено ${amount} ${payment.currency}.` +
          (fullyPaid ? ' Заказ оплачен полностью.' : ''),
        type: 'order_status',
        metadata,
      });

      // The managers of the order's country and every owner (as StaffScopeService.staffIdsFor).
      const managers = await this.prisma.user.findMany({
        where: {
          isBlocked: false,
          OR: [{ role: Role.OWNER }, { role: Role.MANAGER, managedCountries: { has: order.country } }],
        },
        select: { id: true },
      });
      await Promise.all(
        managers
          .filter((m) => m.id !== payment.recordedById)
          .map((m) =>
            this.notifications.create(m.id, {
              title: 'Получена оплата',
              body: `Заказ ${order.orderNumber}: ${amount} ${payment.currency} (${
                payment.purpose === PaymentPurpose.DEPOSIT ? 'предоплата' : 'доплата'
              })`,
              type: 'order_status',
              metadata,
            }),
          ),
      );
    } catch (err) {
      this.logger.warn(
        `Payment ${payment.id} settled but notifying failed: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}

// Clocks of a manager's laptop and the server disagree a little.
const CLOCK_SKEW_MS = 5 * 60 * 1000;

/** When money arrived, per a manager: defaults to now, never in the future. */
export function receivedDate(value: string | Date | undefined): Date {
  if (value === undefined) return new Date();
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.getTime() > Date.now() + CLOCK_SKEW_MS) {
    throw new BadRequestException('receivedAt must be a date that is not in the future');
  }
  return date;
}

function matchesAttempt(payment: Payment, report: ProviderStatus): boolean {
  return report.currency === payment.currency && new Decimal(report.amount).eq(payment.amount);
}
