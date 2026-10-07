import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@prisma/client';
import type {
  CreatePaymentInput,
  CreatePaymentResult,
  PaymentProviderAdapter,
} from '../payment-provider';
import { signTestCheckout } from './test-checkout.signature';

const TEST_PAYMENT_LIFETIME_MS = 30 * 60 * 1000;

/**
 * Fake hosted checkout for dev and staging: the buyer is redirected to a page
 * served by this API with "Pay" / "Decline" buttons, then back to the app.
 * Exercises the exact redirect + return flow of a real provider without a
 * merchant account. Registered only when PAYMENTS_TEST_PROVIDER_ENABLED=true.
 */
@Injectable()
export class TestProvider implements PaymentProviderAdapter {
  readonly provider = PaymentProvider.TEST;
  readonly kind = 'online' as const;

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(this.publicUrl() && this.secret());
  }

  validateSettings(): string[] {
    return [];
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const sig = signTestCheckout(input.paymentId, this.secret());
    const url = `${this.publicUrl()}/payments/test-checkout/${input.paymentId}?sig=${sig}`;
    return {
      action: { type: 'redirect', url },
      providerPaymentId: `test_${input.paymentId}`,
      providerStatus: 'pending',
      // Like a real hosted page, the link stops working after a while.
      expiresAt: new Date(Date.now() + TEST_PAYMENT_LIFETIME_MS),
    };
  }

  secret(): string {
    return this.config.get<string>('PAYMENTS_TEST_SIGNING_SECRET', '');
  }

  private publicUrl(): string {
    return this.config.get<string>('API_PUBLIC_URL', '').replace(/\/+$/, '');
  }
}
