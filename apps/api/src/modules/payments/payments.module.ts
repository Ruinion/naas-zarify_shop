import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationsModule } from '../notifications/notifications.module';
import { AccessModule } from '../access/access.module';
import { PaymentsService } from './payments.service';
import { PaymentLedgerService } from './payment-ledger.service';
import { PaymentSettingsService } from './payment-settings.service';
import { PaymentMethodsService } from './payment-methods.service';
import { PaymentProviderRegistry } from './providers/provider-registry';
import { PAYMENT_PROVIDERS, type PaymentProviderAdapter } from './providers/payment-provider';
import { BankTransferProvider } from './providers/bank-transfer/bank-transfer.provider';
import { TestProvider } from './providers/test/test.provider';
import { TestCheckoutService } from './providers/test/test-checkout.service';
import {
  AlfaBankByProvider,
  AlfaBankRuProvider,
} from './providers/alfa-bank/alfa-bank.provider';
import { OrderPaymentsController } from './controllers/order-payments.controller';
import { PaymentsAdminController } from './controllers/payments-admin.controller';
import {
  PaymentMethodsController,
  PaymentSettingsController,
} from './controllers/payment-methods.controller';
import { TestCheckoutController } from './controllers/test-checkout.controller';

/**
 * Multi-provider payments: a ledger of payment attempts per order (deposit,
 * then balance after manager confirmation), pluggable provider adapters, and
 * an owner-managed catalog of which methods are offered in which country.
 * docs/plans/2026-10-06-multi-provider-payments.md
 */
@Module({
  imports: [NotificationsModule, AccessModule],
  controllers: [
    OrderPaymentsController,
    PaymentsAdminController,
    PaymentMethodsController,
    PaymentSettingsController,
    TestCheckoutController,
  ],
  providers: [
    PaymentsService,
    PaymentLedgerService,
    PaymentSettingsService,
    PaymentMethodsService,
    PaymentProviderRegistry,
    TestCheckoutService,
    BankTransferProvider,
    TestProvider,
    AlfaBankRuProvider,
    AlfaBankByProvider,
    {
      // The adapters this environment offers. The fake TEST checkout must never
      // be reachable in production, so it is registered only on request.
      // Alfa adapters are always registered; isConfigured() hides them without keys.
      provide: PAYMENT_PROVIDERS,
      inject: [
        ConfigService,
        BankTransferProvider,
        TestProvider,
        AlfaBankRuProvider,
        AlfaBankByProvider,
      ],
      useFactory: (
        config: ConfigService,
        bankTransfer: BankTransferProvider,
        test: TestProvider,
        alfaRu: AlfaBankRuProvider,
        alfaBy: AlfaBankByProvider,
      ): PaymentProviderAdapter[] => [
        bankTransfer,
        alfaRu,
        alfaBy,
        ...(config.get<string>('PAYMENTS_TEST_PROVIDER_ENABLED') === 'true' ? [test] : []),
      ],
    },
  ],
  exports: [PaymentSettingsService, PaymentLedgerService],
})
export class PaymentsModule {}
