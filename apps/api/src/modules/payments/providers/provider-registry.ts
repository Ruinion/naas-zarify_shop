import { Inject, Injectable } from '@nestjs/common';
import type { PaymentProvider } from '@prisma/client';
import { PAYMENT_PROVIDERS, type PaymentProviderAdapter } from './payment-provider';

export interface MethodReadiness {
  /** Adapter registered in this environment and its credentials present. */
  providerReady: boolean;
  settingsErrors: string[];
  /** Both of the above: the method can be offered. */
  ready: boolean;
}

@Injectable()
export class PaymentProviderRegistry {
  private readonly adapters = new Map<PaymentProvider, PaymentProviderAdapter>();

  constructor(@Inject(PAYMENT_PROVIDERS) adapters: PaymentProviderAdapter[]) {
    for (const adapter of adapters) {
      if (this.adapters.has(adapter.provider)) {
        throw new Error(`Duplicate payment adapter for ${adapter.provider}`);
      }
      this.adapters.set(adapter.provider, adapter);
    }
  }

  find(provider: PaymentProvider): PaymentProviderAdapter | undefined {
    return this.adapters.get(provider);
  }

  readiness(method: { provider: PaymentProvider; settings: unknown }): MethodReadiness {
    const adapter = this.adapters.get(method.provider);
    const providerReady = adapter !== undefined && adapter.isConfigured();
    const settingsErrors = adapter ? adapter.validateSettings(method.settings) : [];
    return { providerReady, settingsErrors, ready: providerReady && settingsErrors.length === 0 };
  }
}
