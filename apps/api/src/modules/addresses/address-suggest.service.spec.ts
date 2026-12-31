import { ConfigService } from '@nestjs/config';
import { AddressSuggestService, mapDadataAddress, SUGGEST_COUNT } from './address-suggest.service';
import { DadataClient, type DadataAddress } from '../registry/providers/dadata.client';
import { RegistryUnavailableError } from '../registry/registry.errors';
import type { RedisService } from '../redis/redis.service';

// Shape of a real DaData answer for "москва тверская 12" (house level).
const tverskaya = (over: Partial<DadataAddress['data']> = {}): DadataAddress => ({
  value: 'г Москва, ул Тверская, д 12',
  unrestricted_value: '125009, г Москва, ул Тверская, д 12',
  data: {
    postal_code: '125009',
    country: 'Россия',
    country_iso_code: 'RU',
    region_with_type: 'г Москва',
    city: 'Москва',
    city_with_type: 'г Москва',
    street_with_type: 'ул Тверская',
    house: '12',
    ...over,
  },
});

function fakeRedis(store = new Map<string, string>()) {
  return {
    store,
    get: jest.fn(async (key: string) => store.get(key) ?? null),
    set: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
  };
}

function fakeDadata(answer: DadataAddress[] | Error) {
  return {
    suggestAddress: jest.fn(async () => {
      if (answer instanceof Error) throw answer;
      return answer;
    }),
  };
}

function service(redis: ReturnType<typeof fakeRedis>, dadata: ReturnType<typeof fakeDadata>) {
  return new AddressSuggestService(redis as unknown as RedisService, dadata as unknown as DadataClient);
}

afterEach(() => jest.restoreAllMocks());

describe('mapDadataAddress', () => {
  it('maps a house-level Russian address to the form fields', () => {
    expect(mapDadataAddress(tverskaya(), 'RU')).toEqual({
      value: 'г Москва, ул Тверская, д 12',
      unrestrictedValue: '125009, г Москва, ул Тверская, д 12',
      country: 'RU',
      city: 'Москва',
      street: 'ул Тверская',
      building: '12',
      zipCode: '125009',
      precision: 'house',
    });
  });

  it('joins the block to the house and keeps the flat and the coordinates', () => {
    const mapped = mapDadataAddress(
      tverskaya({ block_type: 'к', block: '2', flat: '45', geo_lat: '55.7596', geo_lon: '37.6097' }),
      'RU',
    );
    expect(mapped).toMatchObject({ building: '12 к 2', apartment: '45', latitude: 55.7596, longitude: 37.6097 });
  });

  it('uses the settlement as the city when there is no city, and lists it on the street line otherwise', () => {
    const village = mapDadataAddress(
      tverskaya({ city: null, city_with_type: null, settlement: 'Петровское', settlement_with_type: 'с Петровское' }),
      'RU',
    );
    expect(village).toMatchObject({ city: 'Петровское', street: 'ул Тверская' });

    const inCity = mapDadataAddress(
      tverskaya({ settlement: 'Коммунарка', settlement_with_type: 'п Коммунарка' }),
      'RU',
    );
    expect(inCity?.street).toBe('п Коммунарка, ул Тверская');
  });

  it('reports a street-only and a city-only suggestion by precision', () => {
    const street = mapDadataAddress(tverskaya({ house: null }), 'RU');
    expect(street).toMatchObject({ precision: 'street', street: 'ул Тверская' });
    expect(street).not.toHaveProperty('building');

    const city = mapDadataAddress(tverskaya({ house: null, street_with_type: null, postal_code: null }), 'RU');
    expect(city).toMatchObject({ precision: 'city', city: 'Москва' });
    expect(city).not.toHaveProperty('street');
    expect(city).not.toHaveProperty('zipCode');
  });

  it('drops a suggestion without any locality', () => {
    expect(
      mapDadataAddress(
        tverskaya({ city: null, settlement: null, area_with_type: null, region_with_type: null, street_with_type: null, house: null }),
        'RU',
      ),
    ).toBeNull();
  });

  it('keeps the requested country when DaData reports one we do not ship to', () => {
    expect(mapDadataAddress(tverskaya({ country_iso_code: 'KZ' }), 'BY')?.country).toBe('BY');
    expect(mapDadataAddress(tverskaya({ country_iso_code: 'by' }), 'RU')?.country).toBe('BY');
  });

  it('ignores unparsable coordinates', () => {
    const mapped = mapDadataAddress(tverskaya({ geo_lat: 'n/a', geo_lon: '37.6' }), 'RU');
    expect(mapped).not.toHaveProperty('latitude');
    expect(mapped).not.toHaveProperty('longitude');
  });
});

describe('AddressSuggestService', () => {
  it('asks DaData for a short list limited to the country and caches it', async () => {
    const redis = fakeRedis();
    const dadata = fakeDadata([tverskaya()]);
    const result = await service(redis, dadata).suggest('RU', '  москва   тверская 12 ');

    expect(result.status).toBe('OK');
    expect(result.suggestions).toHaveLength(1);
    expect(dadata.suggestAddress).toHaveBeenCalledWith('москва тверская 12', {
      countryIsoCode: 'RU',
      count: SUGGEST_COUNT,
      language: 'ru',
    });
    expect(redis.set).toHaveBeenCalledWith('addr:suggest:RU:москва тверская 12', expect.any(String), 24 * 60 * 60);
  });

  it('answers a repeated query from the cache without spending the quota', async () => {
    const redis = fakeRedis();
    const dadata = fakeDadata([tverskaya()]);
    const svc = service(redis, dadata);
    await svc.suggest('RU', 'москва тверская 12');
    const again = await svc.suggest('RU', 'Москва Тверская 12');

    expect(again.suggestions[0]?.value).toBe('г Москва, ул Тверская, д 12');
    expect(dadata.suggestAddress).toHaveBeenCalledTimes(1);
  });

  it('asks for Latin-script suggestions in Turkey', async () => {
    const dadata = fakeDadata([]);
    await service(fakeRedis(), dadata).suggest('TR', 'istanbul');
    expect(dadata.suggestAddress).toHaveBeenCalledWith('istanbul', expect.objectContaining({ countryIsoCode: 'TR', language: 'en' }));
  });

  it('is UNAVAILABLE, and not cached, when DaData cannot be asked', async () => {
    const redis = fakeRedis();
    const dadata = fakeDadata(new RegistryUnavailableError('DaData address answered HTTP 429'));
    const result = await service(redis, dadata).suggest('RU', 'москва');

    expect(result).toEqual({ status: 'UNAVAILABLE', suggestions: [] });
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('rethrows programming errors instead of hiding them as an outage', async () => {
    const dadata = fakeDadata(new TypeError('boom'));
    await expect(service(fakeRedis(), dadata).suggest('RU', 'москва')).rejects.toThrow(TypeError);
  });

  it('resolves one address with its coordinates and caches a miss too', async () => {
    const redis = fakeRedis();
    const dadata = fakeDadata([tverskaya({ geo_lat: '55.7596', geo_lon: '37.6097' })]);
    const svc = service(redis, dadata);
    const hit = await svc.resolve('RU', '125009, г Москва, ул Тверская, д 12');

    expect(hit.status).toBe('OK');
    expect(hit.address).toMatchObject({ latitude: 55.7596, longitude: 37.6097, precision: 'house' });
    expect(dadata.suggestAddress).toHaveBeenCalledWith(
      '125009, г Москва, ул Тверская, д 12',
      expect.objectContaining({ count: 1 }),
    );

    const missing = fakeDadata([]);
    const missSvc = service(redis, missing);
    expect(await missSvc.resolve('RU', 'nowhere')).toEqual({ status: 'OK', address: null });
    expect(await missSvc.resolve('RU', 'nowhere')).toEqual({ status: 'OK', address: null });
    expect(missing.suggestAddress).toHaveBeenCalledTimes(1);
  });

  it('survives a Redis outage by asking DaData directly', async () => {
    const redis = fakeRedis();
    redis.get.mockRejectedValue(new Error('ECONNREFUSED'));
    redis.set.mockRejectedValue(new Error('ECONNREFUSED'));
    const result = await service(redis, fakeDadata([tverskaya()])).suggest('RU', 'москва тверская');
    expect(result.suggestions).toHaveLength(1);
  });
});

describe('DadataClient.suggestAddress', () => {
  const withKey = new DadataClient({ get: () => 'test-key' } as unknown as ConfigService);

  it('posts the query with the country filter to the address method', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ suggestions: [tverskaya()] }), { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    const list = await withKey.suggestAddress('москва тверская', { countryIsoCode: 'RU', count: 7, language: 'ru' });

    expect(list).toHaveLength(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://suggestions.dadata.ru/suggestions/api/4_1/rs/suggest/address');
    expect((init.headers as Record<string, string>).Authorization).toBe('Token test-key');
    expect(JSON.parse(init.body as string)).toEqual({
      query: 'москва тверская',
      count: 7,
      language: 'ru',
      locations: [{ country_iso_code: 'RU' }],
    });
  });

  it('treats a quota or key problem as an outage', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('limit', { status: 429 }));
    await expect(withKey.suggestAddress('москва', { countryIsoCode: 'RU', count: 7, language: 'ru' })).rejects.toThrow(
      RegistryUnavailableError,
    );
  });
});
