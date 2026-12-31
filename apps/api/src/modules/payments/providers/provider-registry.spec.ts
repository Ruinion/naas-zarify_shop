import { PaymentProvider } from '@prisma/client';
import { PaymentProviderRegistry } from './provider-registry';
import type { PaymentProviderAdapter } from './payment-provider';

const adapter = (overrides: Partial<PaymentProviderAdapter> = {}): PaymentProviderAdapter => ({
  provider: PaymentProvider.BANK_TRANSFER,
  kind: 'offline',
  isConfigured: () => true,
  validateSettings: () => [],
  createPayment: jest.fn(),
  ...overrides,
});

describe('PaymentProviderRegistry', () => {
  test('finds a registered adapter by provider', () => {
    const bank = adapter();
    const registry = new PaymentProviderRegistry([bank]);

    expect(registry.find(PaymentProvider.BANK_TRANSFER)).toBe(bank);
    expect(registry.find(PaymentProvider.YOOKASSA)).toBeUndefined();
  });

  test('a method is ready when its adapter is registered, configured and its settings are valid', () => {
    const registry = new PaymentProviderRegistry([adapter()]);

    expect(registry.readiness({ provider: PaymentProvider.BANK_TRANSFER, settings: {} })).toEqual({
      providerReady: true,
      settingsErrors: [],
      ready: true,
    });
  });

  test('a method whose adapter is not registered here is not ready', () => {
    const registry = new PaymentProviderRegistry([]);

    expect(registry.readiness({ provider: PaymentProvider.TEST, settings: null }).ready).toBe(false);
  });

  test('a method whose adapter lacks credentials is not ready', () => {
    const registry = new PaymentProviderRegistry([adapter({ isConfigured: () => false })]);

    const readiness = registry.readiness({ provider: PaymentProvider.BANK_TRANSFER, settings: {} });

    expect(readiness.providerReady).toBe(false);
    expect(readiness.ready).toBe(false);
  });

  test('a method with invalid settings is not ready and reports why', () => {
    const registry = new PaymentProviderRegistry([
      adapter({ validateSettings: () => ['account is required'] }),
    ]);

    const readiness = registry.readiness({ provider: PaymentProvider.BANK_TRANSFER, settings: {} });

    expect(readiness).toEqual({
      providerReady: true,
      settingsErrors: ['account is required'],
      ready: false,
    });
  });

  test('rejects two adapters for the same provider', () => {
    expect(() => new PaymentProviderRegistry([adapter(), adapter()])).toThrow(
      'Duplicate payment adapter for BANK_TRANSFER',
    );
  });
});
