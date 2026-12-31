import { ConfigService } from '@nestjs/config';
import { ByMnsClient, mapMnsRow, type MnsRow } from './by-mns.client';
import { DadataClient, mapByParty, mapRuParty, type DadataRuParty } from './dadata.client';
import { RegistryUnavailableError } from '../registry.errors';

// Real answer of portal.nalog.gov.by for УНП 190657494 (2026-10-10).
const onliner: MnsRow = {
  vunp: '190657494',
  vnaimp: 'Общество с ограниченной ответственностью "ОНЛАЙНЕР"',
  vnaimk: 'ООО "ОНЛАЙНЕР"',
  vpadres: 'Беларусь, Советский район, г. Минск, ул. Старовиленская, дом 100, корп. 7, 2 этаж',
  dreg: '2005-10-17',
  ckodsost: '1',
  vkods: 'Действующий',
  dlikv: null,
  vlikv: null,
};

const sber = (over: Partial<DadataRuParty['data']> = {}): DadataRuParty => ({
  value: 'ПАО СБЕРБАНК',
  data: {
    inn: '7707083893',
    kpp: '773601001',
    ogrn: '1027700132195',
    ogrn_date: 677376000000,
    type: 'LEGAL',
    branch_type: 'MAIN',
    name: { full_with_opf: 'ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО "СБЕРБАНК РОССИИ"', short_with_opf: 'ПАО СБЕРБАНК' },
    management: { name: 'Греф Герман Оскарович', post: 'ПРЕЗИДЕНТ' },
    state: { status: 'ACTIVE', registration_date: 677376000000 },
    address: { value: 'г Москва, ул Вавилова, д 19', unrestricted_value: '117312, г Москва, ул Вавилова, д 19' },
    ...over,
  },
});

function mockFetch(status: number, body: unknown) {
  return jest.spyOn(global, 'fetch').mockResolvedValue(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

afterEach(() => jest.restoreAllMocks());

describe('Belarus MNS register', () => {
  it('maps an active company', () => {
    expect(mapMnsRow(onliner)).toEqual({
      country: 'BY',
      taxId: '190657494',
      kind: 'LEGAL',
      fullName: 'Общество с ограниченной ответственностью "ОНЛАЙНЕР"',
      shortName: 'ООО "ОНЛАЙНЕР"',
      kpp: null,
      ogrn: null,
      address: 'Беларусь, Советский район, г. Минск, ул. Старовиленская, дом 100, корп. 7, 2 этаж',
      directorName: null,
      status: 'ACTIVE',
      registeredAt: '2005-10-17',
      source: 'BY_MNS',
    });
  });

  it('recognises an ИП and a liquidated payer', () => {
    const ip = mapMnsRow({ ...onliner, vnaimp: 'Индивидуальный предприниматель Иванов Иван Иванович', vnaimk: null });
    expect(ip.kind).toBe('INDIVIDUAL');
    expect(mapMnsRow({ ...onliner, dlikv: '2020-01-01', vkods: 'Ликвидирован' }).status).toBe('LIQUIDATED');
    expect(mapMnsRow({ ...onliner, ckodsost: '2', vkods: 'В процессе ликвидации' }).status).toBe('LIQUIDATING');
  });

  it('returns the company on HTTP 200', async () => {
    mockFetch(200, { row: onliner });
    await expect(new ByMnsClient().find('190657494')).resolves.toMatchObject({ taxId: '190657494', status: 'ACTIVE' });
  });

  it('returns null on HTTP 400 "Нет данных по запросу"', async () => {
    mockFetch(400, { status: 400, error: 'Bad Request', message: 'Нет данных по запросу' });
    await expect(new ByMnsClient().find('999999999')).resolves.toBeNull();
  });

  it('treats any other HTTP 400 as an outage, not as "not found"', async () => {
    mockFetch(400, '<html>Request blocked</html>');
    await expect(new ByMnsClient().find('190657494')).rejects.toThrow(RegistryUnavailableError);
  });

  it('is unavailable on 5xx and on network errors', async () => {
    mockFetch(503, 'down');
    await expect(new ByMnsClient().find('190657494')).rejects.toThrow(RegistryUnavailableError);
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('ECONNRESET'));
    await expect(new ByMnsClient().find('190657494')).rejects.toThrow(RegistryUnavailableError);
  });
});

describe('DaData', () => {
  const withKey = new DadataClient({ get: () => 'test-key' } as unknown as ConfigService);
  const noKey = new DadataClient({ get: () => undefined } as unknown as ConfigService);

  it('maps a Russian company', () => {
    expect(mapRuParty(sber())).toEqual({
      country: 'RU',
      taxId: '7707083893',
      kind: 'LEGAL',
      fullName: 'ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО "СБЕРБАНК РОССИИ"',
      shortName: 'ПАО СБЕРБАНК',
      kpp: '773601001',
      ogrn: '1027700132195',
      address: '117312, г Москва, ул Вавилова, д 19',
      directorName: 'Греф Герман Оскарович',
      status: 'ACTIVE',
      registeredAt: '1991-06-20',
      source: 'DADATA',
    });
  });

  it('maps an ИП with its full name as the director', () => {
    const ip = mapRuParty(sber({
      inn: '500100732259',
      type: 'INDIVIDUAL',
      kpp: null,
      management: null,
      fio: { surname: 'Иванов', name: 'Иван', patronymic: 'Иванович' },
    }));
    expect(ip.kind).toBe('INDIVIDUAL');
    expect(ip.directorName).toBe('Иванов Иван Иванович');
  });

  it('maps a Belarusian company with an ISO registration date', () => {
    const company = mapByParty({
      value: 'ООО "ОНЛАЙНЕР"',
      data: { unp: '190657494', type: 'LEGAL', status: 'ACTIVE', registration_date: '2005-10-17', full_name_ru: 'ООО "ОНЛАЙНЕР"' },
    });
    expect(company).toMatchObject({ taxId: '190657494', status: 'ACTIVE', registeredAt: '2005-10-17', source: 'DADATA' });
  });

  it('picks the head office, preferring the active record', async () => {
    mockFetch(200, {
      suggestions: [
        sber({ branch_type: 'BRANCH', kpp: '502702001' }),
        sber({ state: { status: 'LIQUIDATED', registration_date: null } }),
        sber(),
      ],
    });
    const found = await withKey.findRussianParty('7707083893');
    expect(found).toMatchObject({ kpp: '773601001', status: 'ACTIVE' });
  });

  it('returns null when DaData has nothing for the ИНН', async () => {
    mockFetch(200, { suggestions: [] });
    await expect(withKey.findRussianParty('7707083893')).resolves.toBeNull();
  });

  it('sends the key and is unavailable on 403/429 or without a key', async () => {
    const spy = mockFetch(429, 'quota');
    await expect(withKey.findRussianParty('7707083893')).rejects.toThrow(RegistryUnavailableError);
    expect((spy.mock.calls[0][1] as RequestInit).headers).toMatchObject({ Authorization: 'Token test-key' });
    await expect(noKey.findRussianParty('7707083893')).rejects.toThrow(RegistryUnavailableError);
  });
});
