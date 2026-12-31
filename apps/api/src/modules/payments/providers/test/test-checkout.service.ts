import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PaymentProvider,
  PaymentTxStatus,
  type Payment,
  type PaymentPurpose,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { PrismaService } from '../../../prisma/prisma.service';
import { PaymentLedgerService } from '../../payment-ledger.service';
import { withPaymentId } from '../../return-url';
import type { ProviderStatus } from '../payment-provider';
import { TestProvider } from './test.provider';
import { verifyTestCheckout } from './test-checkout.signature';

export interface TestCheckoutView {
  orderNumber: string;
  amount: string;
  currency: string;
  purpose: PaymentPurpose;
  status: PaymentTxStatus;
}

export type TestCheckoutOutcome = 'pay' | 'decline';

/** Backs the fake hosted checkout page of the TEST provider (dev/staging only). */
@Injectable()
export class TestCheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: PaymentLedgerService,
    private readonly provider: TestProvider,
    private readonly config: ConfigService,
  ) {}

  isEnabled(): boolean {
    return (
      this.config.get<string>('PAYMENTS_TEST_PROVIDER_ENABLED') === 'true' &&
      this.provider.isConfigured()
    );
  }

  async view(paymentId: string, signature: string | undefined): Promise<TestCheckoutView> {
    const payment = await this.load(paymentId, signature);
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id: payment.orderId } });
    return {
      orderNumber: order.orderNumber,
      amount: new Decimal(payment.amount).toFixed(2),
      currency: payment.currency,
      purpose: payment.purpose,
      status: payment.status,
    };
  }

  /** Settles the attempt as the tester chose; returns where to send the buyer. */
  async complete(
    paymentId: string,
    signature: string | undefined,
    outcome: TestCheckoutOutcome,
  ): Promise<string | null> {
    const payment = await this.load(paymentId, signature);
    await this.ledger.applyProviderStatus(payment.id, this.report(payment, outcome));
    return payment.returnUrl ? withPaymentId(payment.returnUrl, payment.id) : null;
  }

  /** What the fake provider "decides": an expired link can no longer be paid. */
  private report(payment: Payment, outcome: TestCheckoutOutcome): ProviderStatus {
    const amount = new Decimal(payment.amount).toFixed(2);
    if (payment.expiresAt && payment.expiresAt.getTime() < Date.now()) {
      return {
        status: PaymentTxStatus.CANCELED,
        providerStatus: 'expired',
        amount,
        currency: payment.currency,
        failureReason: 'expired',
      };
    }
    const paid = outcome === 'pay';
    return {
      status: paid ? PaymentTxStatus.SUCCEEDED : PaymentTxStatus.FAILED,
      providerStatus: paid ? 'succeeded' : 'declined',
      amount,
      currency: payment.currency,
      failureReason: paid ? null : 'declined_by_tester',
    };
  }

  /** Disabled, unsigned, unknown and non-test payments all look the same: 404. */
  private async load(paymentId: string, signature: string | undefined): Promise<Payment> {
    if (!this.isEnabled() || !verifyTestCheckout(paymentId, signature, this.provider.secret())) {
      throw new NotFoundException();
    }
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.provider !== PaymentProvider.TEST) throw new NotFoundException();
    return payment;
  }
}
