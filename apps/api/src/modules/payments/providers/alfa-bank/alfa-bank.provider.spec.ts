import { ConfigService } from '@nestjs/config';
import { Currency, PaymentProvider, PaymentPurpose } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { AlfaBankByProvider, AlfaBankRuProvider } from './alfa-bank.provider';

function config(values: Record<string, string> = {}): ConfigService {
  return {
    get: <T = string>(key: string, fallback?: T) =>
      (values[key] ?? fallback ?? '') as T,
  } as ConfigService;
}

describe('AlfaBankRuProvider', () => {
  test('isConfigured requires both username and password', () => {
    expect(new AlfaBankRuProvider(config()).isConfigured()).toBe(false);
    expect(
      new AlfaBankRuProvider(config({ ALFA_BANK_RU_USERNAME: 'shop' })).isConfigured(),
    ).toBe(false);
    expect(
      new AlfaBankRuProvider(
        config({ ALFA_BANK_RU_USERNAME: 'shop', ALFA_BANK_RU_PASSWORD: 'secret' }),
      ).isConfigured(),
    ).toBe(true);
  });

  test('provider identity', () => {
    const p = new AlfaBankRuProvider(config());
    expect(p.provider).toBe(PaymentProvider.ALFA_BANK_RU);
    expect(p.kind).toBe('online');
    expect(p.validateSettings({})).toEqual([]);
  });

  test('createPayment redirects via register.do', async () => {
    const provider = new AlfaBankRuProvider(
      config({ ALFA_BANK_RU_USERNAME: 'shop', ALFA_BANK_RU_PASSWORD: 'secret' }),
    );
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        errorCode: '0',
        orderId: 'alfa-order-1',
        formUrl: 'https://payment.alfabank.ru/payment/merchants/shop/payment_ru.html?mdOrder=alfa-order-1',
      }),
    } as Response);

    const result = await provider.createPayment({
      paymentId: 'pay-uuid',
      amount: new Decimal('61.73'),
      currency: Currency.RUB,
      purpose: PaymentPurpose.DEPOSIT,
      description: 'Deposit for ZS-1',
      order: { id: 'o1', orderNumber: 'ZS-1' },
      method: { providerMethod: null, settings: null },
      returnUrl: 'https://shop.example/checkout/return',
    });

    expect(result.action).toEqual({
      type: 'redirect',
      url: 'https://payment.alfabank.ru/payment/merchants/shop/payment_ru.html?mdOrder=alfa-order-1',
    });
    expect(result.providerPaymentId).toBe('alfa-order-1');
    expect(fetchMock).toHaveBeenCalled();
    const [, init] = fetchMock.mock.calls[0];
    const body = String((init as RequestInit).body);
    expect(body).toContain('orderNumber=pay-uuid');
    expect(body).toContain('amount=6173');
    expect(body).toContain('currency=643');
    fetchMock.mockRestore();
  });
});

describe('AlfaBankByProvider', () => {
  test('isConfigured and identity', () => {
    const p = new AlfaBankByProvider(
      config({ ALFA_BANK_BY_USERNAME: 'by-shop', ALFA_BANK_BY_PASSWORD: 'by-secret' }),
    );
    expect(p.provider).toBe(PaymentProvider.ALFA_BANK_BY);
    expect(p.isConfigured()).toBe(true);
  });
});
