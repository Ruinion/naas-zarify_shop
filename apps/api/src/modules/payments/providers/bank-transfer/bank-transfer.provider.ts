import { Injectable } from '@nestjs/common';
import { PaymentProvider } from '@prisma/client';
import type { Currency as WireCurrency } from '@zarify/shared-types';
import type {
  CreatePaymentInput,
  CreatePaymentResult,
  PaymentProviderAdapter,
} from '../payment-provider';

/** Bank requisites stored in `payment_methods.settings` for a transfer method. */
export interface BankTransferSettings {
  recipient: string;
  inn: string;
  kpp?: string;
  bankName: string;
  bik?: string;
  account: string;
  corrAccount?: string;
  swift?: string;
  iban?: string;
}

const REQUIRED = ['recipient', 'inn', 'bankName', 'account'] as const;
const OPTIONAL = ['kpp', 'bik', 'corrAccount', 'swift', 'iban'] as const;
const MAX_FIELD_LENGTH = 200;

const FORMATS: ReadonlyArray<[keyof BankTransferSettings, RegExp, string]> = [
  ['bik', /^\d{9}$/, 'bik must be 9 digits'],
  ['corrAccount', /^\d{20}$/, 'corrAccount must be 20 digits'],
  ['swift', /^[A-Z0-9]{8}([A-Z0-9]{3})?$/, 'swift must be 8 or 11 letters/digits'],
];

/**
 * Invoice paid by bank transfer — the B2B default in every region. The attempt
 * stays PENDING with the requisites shown to the buyer until a manager confirms
 * the money arrived (POST /payments/:id/mark-received).
 */
@Injectable()
export class BankTransferProvider implements PaymentProviderAdapter {
  readonly provider = PaymentProvider.BANK_TRANSFER;
  readonly kind = 'offline' as const;

  isConfigured(): boolean {
    return true;
  }

  validateSettings(settings: unknown): string[] {
    if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) {
      return ['settings must be an object'];
    }
    const s = settings as Record<string, unknown>;
    const errors: string[] = [];

    for (const field of REQUIRED) {
      if (!isFilled(s[field])) errors.push(`${field} is required`);
    }
    for (const field of [...REQUIRED, ...OPTIONAL]) {
      const value = s[field];
      if (value !== undefined && value !== null && typeof value !== 'string') {
        errors.push(`${field} must be text`);
      } else if (typeof value === 'string' && value.length > MAX_FIELD_LENGTH) {
        errors.push(`${field} must be at most ${MAX_FIELD_LENGTH} characters`);
      }
    }
    for (const [field, pattern, message] of FORMATS) {
      const value = s[field];
      if (isFilled(value) && !pattern.test(value)) errors.push(message);
    }
    return errors;
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    const s = input.method.settings as BankTransferSettings;
    return {
      action: {
        type: 'bank_transfer',
        instructions: {
          recipient: s.recipient,
          inn: s.inn,
          kpp: s.kpp || null,
          bankName: s.bankName,
          bik: s.bik || null,
          account: s.account,
          corrAccount: s.corrAccount || null,
          swift: s.swift || null,
          iban: s.iban || null,
          amount: input.amount.toNumber(),
          currency: input.currency as WireCurrency,
          paymentPurpose: input.description,
        },
      },
    };
  }
}

function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}
