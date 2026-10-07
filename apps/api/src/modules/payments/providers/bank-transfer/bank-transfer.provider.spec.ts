import { Currency, PaymentPurpose } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { BankTransferProvider } from './bank-transfer.provider';

const requisites = {
  recipient: 'ООО «Зарифай»',
  inn: '7701234567',
  kpp: '770101001',
  bankName: 'ПАО Сбербанк',
  bik: '044525225',
  account: '40702810938000012345',
  corrAccount: '30101810400000000225',
};

describe('BankTransferProvider', () => {
  const provider = new BankTransferProvider();

  describe('validateSettings', () => {
    test('accepts complete Russian requisites', () => {
      expect(provider.validateSettings(requisites)).toEqual([]);
    });

    test('accepts international requisites without a BIK', () => {
      const international = {
        recipient: 'Zarify LLC',
        inn: '7701234567',
        bankName: 'Ziraat Bankasi',
        account: 'TR330006100519786457841326',
        swift: 'TCZBTR2A',
        iban: 'TR330006100519786457841326',
      };

      expect(provider.validateSettings(international)).toEqual([]);
    });

    test('reports every missing required field', () => {
      expect(provider.validateSettings({})).toEqual([
        'recipient is required',
        'inn is required',
        'bankName is required',
        'account is required',
      ]);
    });

    test('rejects settings that are not an object', () => {
      expect(provider.validateSettings(null)).toEqual(['settings must be an object']);
      expect(provider.validateSettings('x')).toEqual(['settings must be an object']);
    });

    test('checks the format of Russian bank codes when they are given', () => {
      expect(provider.validateSettings({ ...requisites, bik: '12345' })).toEqual([
        'bik must be 9 digits',
      ]);
      expect(provider.validateSettings({ ...requisites, corrAccount: '301' })).toEqual([
        'corrAccount must be 20 digits',
      ]);
    });

    test('checks the SWIFT code format when it is given', () => {
      expect(provider.validateSettings({ ...requisites, swift: 'BAD' })).toEqual([
        'swift must be 8 or 11 letters/digits',
      ]);
    });
  });

  test('is always configured: it needs no credentials', () => {
    expect(provider.isConfigured()).toBe(true);
    expect(provider.kind).toBe('offline');
  });

  test('createPayment returns transfer instructions for the exact amount and purpose', async () => {
    const result = await provider.createPayment({
      paymentId: 'payment-1',
      amount: new Decimal('61.73'),
      currency: Currency.RUB,
      purpose: PaymentPurpose.DEPOSIT,
      description: 'Оплата по заказу ZS-20261006-0001 (предоплата 5%)',
      order: { id: 'order-1', orderNumber: 'ZS-20261006-0001' },
      method: { providerMethod: null, settings: requisites },
      returnUrl: null,
    });

    expect(result.action).toEqual({
      type: 'bank_transfer',
      instructions: {
        recipient: 'ООО «Зарифай»',
        inn: '7701234567',
        kpp: '770101001',
        bankName: 'ПАО Сбербанк',
        bik: '044525225',
        account: '40702810938000012345',
        corrAccount: '30101810400000000225',
        swift: null,
        iban: null,
        amount: 61.73,
        currency: 'RUB',
        paymentPurpose: 'Оплата по заказу ZS-20261006-0001 (предоплата 5%)',
      },
    });
    expect(result.providerPaymentId).toBeUndefined();
  });
});
