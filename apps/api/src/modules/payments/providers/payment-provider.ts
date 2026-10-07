import type { Currency, PaymentProvider, PaymentPurpose, PaymentTxStatus } from '@prisma/client';
import type { Decimal } from '@prisma/client/runtime/library';
import type { PaymentAction } from '@zarify/shared-types';

/** DI token: every registered adapter, collected by PaymentsModule. */
export const PAYMENT_PROVIDERS = Symbol('PAYMENT_PROVIDERS');

/** A provider's view of one payment, normalized to our statuses. */
export interface ProviderStatus {
  status: PaymentTxStatus;
  /** Raw provider status, stored for support. */
  providerStatus: string;
  /** "61.73" — compared against the attempt before SUCCEEDED is applied. */
  amount: string;
  currency: Currency;
  failureReason?: string | null;
  paidAt?: Date | null;
}

export interface CreatePaymentInput {
  /** Our payment id; adapters use it as the provider idempotency key. */
  paymentId: string;
  amount: Decimal;
  currency: Currency;
  purpose: PaymentPurpose;
  /** Human-readable purpose, e.g. "Оплата по заказу ZS-… (предоплата 5%)". */
  description: string;
  order: { id: string; orderNumber: string };
  method: { providerMethod: string | null; settings: unknown };
  /** Where a hosted page sends the buyer back; null for offline methods. */
  returnUrl: string | null;
}

export interface CreatePaymentResult {
  action: PaymentAction;
  providerPaymentId?: string;
  providerStatus?: string;
  expiresAt?: Date;
}

/**
 * One payment provider. Adding a provider = one class implementing this, one
 * `PaymentProvider` enum value and one `payment_methods` row — nothing in the
 * checkout flow changes.
 */
export interface PaymentProviderAdapter {
  readonly provider: PaymentProvider;
  /** `online`: hosted page + provider-reported status. `offline`: a manager confirms. */
  readonly kind: 'online' | 'offline';
  /** Credentials present. Unconfigured methods are hidden, never errored at runtime. */
  isConfigured(): boolean;
  /** Problems with a `payment_methods.settings` value; empty when usable. */
  validateSettings(settings: unknown): string[];
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  /** Online adapters: authoritative status read from the provider. */
  fetchStatus?(providerPaymentId: string): Promise<ProviderStatus>;
}
