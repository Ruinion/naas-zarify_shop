import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PaymentMethodsService } from './payment-methods.service';
import { PaymentProviderRegistry } from './providers/provider-registry';
import { BankTransferProvider } from './providers/bank-transfer/bank-transfer.provider';
import { FakePrisma } from './testing/fake-prisma';
import type { PrismaService } from '../prisma/prisma.service';

const requisites = {
  recipient: 'ООО «Зарифай»',
  inn: '7701234567',
  bankName: 'ПАО Сбербанк',
  account: '40702810938000012345',
};

describe('PaymentMethodsService', () => {
  let db: FakePrisma;
  let service: PaymentMethodsService;

  beforeEach(() => {
    db = new FakePrisma();
    service = new PaymentMethodsService(
      db as unknown as PrismaService,
      new PaymentProviderRegistry([new BankTransferProvider()]),
    );
  });

  test('lists every method with whether it can actually be offered', async () => {
    db.addMethod({ code: 'yookassa', provider: 'YOOKASSA', sortOrder: 10 });
    db.addMethod({ code: 'bank_transfer', provider: 'BANK_TRANSFER', sortOrder: 20, settings: {} });

    const methods = await service.list();

    expect(methods.map((m) => [m.code, m.providerReady, m.settingsErrors.length])).toEqual([
      ['yookassa', false, 0],
      ['bank_transfer', true, 4],
    ]);
  });

  test('refuses to enable a bank transfer without valid requisites', async () => {
    const method = db.addMethod({ code: 'bank_transfer', provider: 'BANK_TRANSFER', isEnabled: false });

    await expect(service.update(method.id, { isEnabled: true })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(db.methods[0].isEnabled).toBe(false);
  });

  test('enables a bank transfer once the requisites are complete', async () => {
    const method = db.addMethod({ code: 'bank_transfer', provider: 'BANK_TRANSFER', isEnabled: false });

    const updated = await service.update(method.id, { isEnabled: true, settings: requisites });

    expect(updated.isEnabled).toBe(true);
    expect(updated.settingsErrors).toEqual([]);
  });

  test('saves incomplete requisites while the method stays disabled', async () => {
    const method = db.addMethod({ code: 'bank_transfer', provider: 'BANK_TRANSFER', isEnabled: false });

    const updated = await service.update(method.id, { settings: { recipient: 'ООО' } });

    expect(updated.settings).toEqual({ recipient: 'ООО' });
    expect(updated.settingsErrors).toHaveLength(3);
  });

  test('stores blank translations as missing', async () => {
    const method = db.addMethod({ code: 'test', nameEn: 'Test payment' });

    const updated = await service.update(method.id, { nameEn: '   ', nameTr: 'Test ödemesi' });

    expect(updated.nameEn).toBeNull();
    expect(updated.nameTr).toBe('Test ödemesi');
  });

  test('refuses a minimum above the maximum', async () => {
    const method = db.addMethod({ code: 'test' });

    await expect(
      service.update(method.id, { minAmount: 1000, maxAmount: 100 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  test('refuses to offer a method in no country while enabled', async () => {
    const method = db.addMethod({ code: 'test' });

    await expect(service.update(method.id, { countries: [] })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  test('reports an unknown method', async () => {
    await expect(service.update('nope', { isEnabled: false })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  test('creates a second bank account for another region', async () => {
    const created = await service.create({
      code: 'bank_transfer_tr',
      provider: 'BANK_TRANSFER',
      name: 'Банковский перевод (Турция)',
      countries: ['TR'],
      settings: requisites,
      isEnabled: true,
    });

    expect(created).toEqual(
      expect.objectContaining({ code: 'bank_transfer_tr', countries: ['TR'], isEnabled: true }),
    );
  });

  test('refuses a duplicate code', async () => {
    db.addMethod({ code: 'test' });

    await expect(
      service.create({ code: 'test', provider: 'TEST', name: 'Дубль', countries: ['RU'] }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
