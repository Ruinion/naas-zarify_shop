import { BadRequestException } from '@nestjs/common';
import type { CompanyInfo } from '@zarify/shared-types';
import { CompanyLookupService } from './company-lookup.service';
import { RegistryUnavailableError } from './registry.errors';
import type { DadataClient } from './providers/dadata.client';
import type { ByMnsClient } from './providers/by-mns.client';
import type { RedisService } from '../redis/redis.service';

const ruCompany: CompanyInfo = {
  country: 'RU',
  taxId: '7707083893',
  kind: 'LEGAL',
  fullName: 'ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО "СБЕРБАНК РОССИИ"',
  shortName: 'ПАО СБЕРБАНК',
  kpp: '773601001',
  ogrn: '1027700132195',
  address: 'г Москва, ул Вавилова, д 19',
  directorName: 'Греф Герман Оскарович',
  status: 'ACTIVE',
  registeredAt: '1991-06-20',
  source: 'DADATA',
};

const byCompany: CompanyInfo = {
  ...ruCompany,
  country: 'BY',
  taxId: '190657494',
  fullName: 'Общество с ограниченной ответственностью "ОНЛАЙНЕР"',
  shortName: 'ООО "ОНЛАЙНЕР"',
  kpp: null,
  ogrn: null,
  directorName: null,
  source: 'BY_MNS',
};

describe('CompanyLookupService', () => {
  let dadata: { isConfigured: boolean; findRussianParty: jest.Mock; findBelarusParty: jest.Mock };
  let byMns: { find: jest.Mock };
  let redis: { get: jest.Mock; set: jest.Mock };
  let service: CompanyLookupService;

  beforeEach(() => {
    dadata = { isConfigured: true, findRussianParty: jest.fn(), findBelarusParty: jest.fn() };
    byMns = { find: jest.fn() };
    redis = { get: jest.fn().mockResolvedValue(null), set: jest.fn().mockResolvedValue(undefined) };
    service = new CompanyLookupService(
      redis as unknown as RedisService,
      dadata as unknown as DadataClient,
      byMns as unknown as ByMnsClient,
    );
  });

  it('rejects a malformed tax number before asking any register', async () => {
    await expect(service.lookup('RU', '7707083894')).rejects.toThrow(BadRequestException);
    await expect(service.lookup('BY', '12345')).rejects.toThrow(BadRequestException);
    expect(dadata.findRussianParty).not.toHaveBeenCalled();
    expect(byMns.find).not.toHaveBeenCalled();
  });

  describe('Russia', () => {
    it('finds a company through DaData and caches it for a day', async () => {
      dadata.findRussianParty.mockResolvedValue(ruCompany);

      await expect(service.lookup('RU', '7707083893')).resolves.toEqual({ status: 'FOUND', company: ruCompany });
      expect(dadata.findRussianParty).toHaveBeenCalledWith('7707083893');
      expect(redis.set).toHaveBeenCalledWith('registry:RU:7707083893', expect.any(String), 86400);
    });

    it('caches "not found" for an hour', async () => {
      dadata.findRussianParty.mockResolvedValue(null);

      await expect(service.lookup('RU', '7707083893')).resolves.toEqual({ status: 'NOT_FOUND' });
      expect(redis.set).toHaveBeenCalledWith('registry:RU:7707083893', JSON.stringify({ status: 'NOT_FOUND' }), 3600);
    });

    it('answers from the cache without asking DaData', async () => {
      redis.get.mockResolvedValue(JSON.stringify({ status: 'FOUND', company: ruCompany }));

      await expect(service.lookup('RU', '7707083893')).resolves.toEqual({ status: 'FOUND', company: ruCompany });
      expect(dadata.findRussianParty).not.toHaveBeenCalled();
    });

    it('is UNAVAILABLE (and not cached) without a DaData key', async () => {
      dadata.isConfigured = false;

      await expect(service.lookup('RU', '7707083893')).resolves.toEqual({ status: 'UNAVAILABLE' });
      expect(dadata.findRussianParty).not.toHaveBeenCalled();
      expect(redis.set).not.toHaveBeenCalled();
    });

    it('is UNAVAILABLE when DaData fails', async () => {
      dadata.findRussianParty.mockRejectedValue(new RegistryUnavailableError('HTTP 429'));

      await expect(service.lookup('RU', '7707083893')).resolves.toEqual({ status: 'UNAVAILABLE' });
      expect(redis.set).not.toHaveBeenCalled();
    });

    it('still answers when the cache is down', async () => {
      redis.get.mockRejectedValue(new Error('redis down'));
      redis.set.mockRejectedValue(new Error('redis down'));
      dadata.findRussianParty.mockResolvedValue(ruCompany);

      await expect(service.lookup('RU', '7707083893')).resolves.toEqual({ status: 'FOUND', company: ruCompany });
    });
  });

  describe('Belarus', () => {
    it('asks the free Ministry of Taxes register first', async () => {
      byMns.find.mockResolvedValue(byCompany);

      await expect(service.lookup('BY', '190657494')).resolves.toEqual({ status: 'FOUND', company: byCompany });
      expect(dadata.findBelarusParty).not.toHaveBeenCalled();
    });

    it('trusts the ministry when it says "not found"', async () => {
      byMns.find.mockResolvedValue(null);

      await expect(service.lookup('BY', '190657494')).resolves.toEqual({ status: 'NOT_FOUND' });
      expect(dadata.findBelarusParty).not.toHaveBeenCalled();
    });

    it('falls back to DaData when the ministry is down', async () => {
      byMns.find.mockRejectedValue(new RegistryUnavailableError('timeout'));
      dadata.findBelarusParty.mockResolvedValue({ ...byCompany, source: 'DADATA' });

      await expect(service.lookup('BY', '190657494')).resolves.toEqual({
        status: 'FOUND',
        company: { ...byCompany, source: 'DADATA' },
      });
    });

    it('is UNAVAILABLE when the ministry is down and there is no DaData key', async () => {
      byMns.find.mockRejectedValue(new RegistryUnavailableError('timeout'));
      dadata.isConfigured = false;

      await expect(service.lookup('BY', '190657494')).resolves.toEqual({ status: 'UNAVAILABLE' });
    });
  });

  it('lets unexpected errors through', async () => {
    dadata.findRussianParty.mockRejectedValue(new TypeError('bug'));

    await expect(service.lookup('RU', '7707083893')).rejects.toThrow(TypeError);
  });
});
