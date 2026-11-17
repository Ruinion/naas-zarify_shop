import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Currency, PaymentProvider, PaymentTxStatus } from '@prisma/client';
import type {
  CreatePaymentInput,
  CreatePaymentResult,
  PaymentProviderAdapter,
  ProviderStatus,
} from '../payment-provider';
import { AlfaBankClient } from './alfa-bank.client';
import { currencyNumeric, fromMinorUnits, toMinorUnits } from './alfa-bank.amounts';
import { mapAlfaOrderStatus } from './alfa-bank.status';

const DEFAULT_RU_GATEWAY = 'https://payment.alfabank.ru/payment/rest';
const DEFAULT_BY_GATEWAY = 'https://pay.alfabank.by/payment/rest';
const PAYMENT_LIFETIME_MS = 30 * 60 * 1000;

abstract class AlfaBankProviderBase implements PaymentProviderAdapter {
  abstract readonly provider: PaymentProvider;
  readonly kind = 'online' as const;

  constructor(
    protected readonly config: ConfigService,
    private readonly userEnv: string,
    private readonly passwordEnv: string,
    private readonly gatewayEnv: string,
    private readonly defaultGateway: string,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.userName() && this.password());
  }

  validateSettings(_settings: unknown): string[] {
    return [];
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    if (!input.returnUrl) {
      throw new Error('Alfa Bank requires a returnUrl for hosted checkout');
    }
    const client = this.client();
    const registered = await client.register({
      orderNumber: input.paymentId,
      amount: toMinorUnits(input.amount),
      currency: currencyNumeric(input.currency),
      returnUrl: input.returnUrl,
      description: input.description,
    });
    return {
      action: { type: 'redirect', url: registered.formUrl },
      providerPaymentId: registered.orderId,
      providerStatus: '0',
      expiresAt: new Date(Date.now() + PAYMENT_LIFETIME_MS),
    };
  }

  async fetchStatus(providerPaymentId: string): Promise<ProviderStatus> {
    const status = await this.client().getOrderStatus(providerPaymentId);
    const mapped = mapAlfaOrderStatus(status.orderStatus);
    return {
      status: mapped.status,
      providerStatus: mapped.providerStatus,
      amount: fromMinorUnits(status.amount),
      currency: this.currencyFromNumeric(status.currency),
      failureReason: mapped.failureReason ?? null,
      paidAt:
        mapped.status === PaymentTxStatus.SUCCEEDED && status.date
          ? new Date(status.date)
          : null,
    };
  }

  private client(): AlfaBankClient {
    return new AlfaBankClient(this.gatewayUrl(), this.userName(), this.password());
  }

  private userName(): string {
    return this.config.get<string>(this.userEnv, '').trim();
  }

  private password(): string {
    return this.config.get<string>(this.passwordEnv, '').trim();
  }

  private gatewayUrl(): string {
    const override = this.config.get<string>(this.gatewayEnv, '').trim();
    return override || this.defaultGateway;
  }

  /** RBS returns the numeric code; map back to our enum (payments settle in RUB). */
  private currencyFromNumeric(code: string): Currency {
    switch (code) {
      case '840':
        return Currency.USD;
      case '156':
        return Currency.CNY;
      case '949':
        return Currency.TRY;
      case '643':
      default:
        return Currency.RUB;
    }
  }
}

/** Alfa-Bank Russia acquiring. Hidden until ALFA_BANK_RU_USERNAME + PASSWORD are set. */
@Injectable()
export class AlfaBankRuProvider extends AlfaBankProviderBase {
  readonly provider = PaymentProvider.ALFA_BANK_RU;

  constructor(config: ConfigService) {
    super(
      config,
      'ALFA_BANK_RU_USERNAME',
      'ALFA_BANK_RU_PASSWORD',
      'ALFA_BANK_RU_GATEWAY_URL',
      DEFAULT_RU_GATEWAY,
    );
  }
}

/** Alfa-Bank Belarus acquiring. Hidden until ALFA_BANK_BY_USERNAME + PASSWORD are set. */
@Injectable()
export class AlfaBankByProvider extends AlfaBankProviderBase {
  readonly provider = PaymentProvider.ALFA_BANK_BY;

  constructor(config: ConfigService) {
    super(
      config,
      'ALFA_BANK_BY_USERNAME',
      'ALFA_BANK_BY_PASSWORD',
      'ALFA_BANK_BY_GATEWAY_URL',
      DEFAULT_BY_GATEWAY,
    );
  }
}
