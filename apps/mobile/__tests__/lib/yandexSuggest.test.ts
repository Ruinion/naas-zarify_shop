import '../helpers/disable-expo-lazy-fetch';
import type { SuggestComponent, SuggestResult } from '@/lib/yandexSuggest';

// SUGGEST_KEY is read from process.env at module load, so each scenario loads
// a fresh copy of the module inside an isolated registry with the env set up.

const ENV_KEY = 'EXPO_PUBLIC_YANDEX_SUGGEST_KEY';
const originalEnvValue = process.env[ENV_KEY];

type YandexSuggestModule = typeof import('@/lib/yandexSuggest');

function loadModule(apiKey: string | undefined): YandexSuggestModule {
  let mod!: YandexSuggestModule;
  jest.isolateModules(() => {
    if (apiKey === undefined) {
      delete process.env[ENV_KEY];
    } else {
      process.env[ENV_KEY] = apiKey;
    }
    mod = require('@/lib/yandexSuggest');
  });
  return mod;
}

function makeResult(text: string): SuggestResult {
  return { title: { text } };
}

describe('fetchYandexSuggestions', () => {
  let fetchMock: jest.MockedFunction<typeof fetch>;

  beforeEach(() => {
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock;
  });

  afterAll(() => {
    if (originalEnvValue === undefined) {
      delete process.env[ENV_KEY];
    } else {
      process.env[ENV_KEY] = originalEnvValue;
    }
  });

  it('returns empty array when API key is missing without calling fetch', async () => {
    const { fetchYandexSuggestions } = loadModule(undefined);

    const results = await fetchYandexSuggestions('Москва, Тверская');

    expect(results).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns empty array for empty text without calling fetch', async () => {
    const { fetchYandexSuggestions } = loadModule('test-key');

    expect(await fetchYandexSuggestions('')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns empty array for text shorter than 3 characters', async () => {
    const { fetchYandexSuggestions } = loadModule('test-key');

    expect(await fetchYandexSuggestions('ab')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('parses results from a successful response', async () => {
    const { fetchYandexSuggestions } = loadModule('test-key');
    const expected = [makeResult('Москва, Тверская 1')];
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ results: expected }),
    } as unknown as Response);

    const results = await fetchYandexSuggestions('Тверская');

    expect(results).toEqual(expected);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends the API key, text, and default lang as query parameters', async () => {
    const { fetchYandexSuggestions } = loadModule('secret-key');
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ results: [] }),
    } as unknown as Response);

    await fetchYandexSuggestions('Ленина 10');

    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://suggest-maps.yandex.ru/v1/suggest');
    expect(url.searchParams.get('apikey')).toBe('secret-key');
    expect(url.searchParams.get('text')).toBe('Ленина 10');
    expect(url.searchParams.get('lang')).toBe('ru_RU');
    expect(url.searchParams.get('countries')).toBe('ru,by,tr');
    expect(url.searchParams.get('print_address')).toBe('1');
    expect(url.searchParams.get('results')).toBe('7');
  });

  it('passes a custom lang through to the request', async () => {
    const { fetchYandexSuggestions } = loadModule('test-key');
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ results: [] }),
    } as unknown as Response);

    await fetchYandexSuggestions('Istiklal', 'tr_TR');

    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.searchParams.get('lang')).toBe('tr_TR');
  });

  it('returns empty array on a non-ok response', async () => {
    const { fetchYandexSuggestions } = loadModule('test-key');
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: () => Promise.resolve({}),
    } as unknown as Response);

    expect(await fetchYandexSuggestions('Тверская')).toEqual([]);
  });

  it('returns empty array when the response body has no results field', async () => {
    const { fetchYandexSuggestions } = loadModule('test-key');
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({}),
    } as unknown as Response);

    expect(await fetchYandexSuggestions('Тверская')).toEqual([]);
  });

  it('returns empty array when the network request throws', async () => {
    const { fetchYandexSuggestions } = loadModule('test-key');
    fetchMock.mockRejectedValueOnce(new Error('Network down'));

    expect(await fetchYandexSuggestions('Тверская')).toEqual([]);
  });
});

describe('parseYandexAddress', () => {
  // parseYandexAddress does not touch the env; any loaded copy behaves the same.
  const { parseYandexAddress } = loadModule('test-key');

  function component(kind: string, name: string): SuggestComponent {
    return { name, kind: [kind] };
  }

  it('maps LOCALITY, STREET, HOUSE, and POSTAL_CODE into a parsed address', () => {
    const parsed = parseYandexAddress([
      component('COUNTRY', 'Россия'),
      component('LOCALITY', 'Москва'),
      component('STREET', 'Тверская улица'),
      component('HOUSE', '7'),
      component('POSTAL_CODE', '125009'),
    ]);

    expect(parsed).toEqual({
      city: 'Москва',
      street: 'Тверская улица, 7',
      zipCode: '125009',
    });
  });

  it('returns the street name alone when there is no house number', () => {
    const parsed = parseYandexAddress([
      component('LOCALITY', 'Минск'),
      component('STREET', 'проспект Независимости'),
    ]);

    expect(parsed.street).toBe('проспект Независимости');
  });

  it('returns empty fields for an empty component list', () => {
    expect(parseYandexAddress([])).toEqual({ city: '', street: '', zipCode: '' });
  });

  it('matches component kinds case-insensitively', () => {
    const parsed = parseYandexAddress([
      component('locality', 'Стамбул'),
      component('street', 'Istiklal'),
      component('house', '12'),
      component('postal_code', '34000'),
    ]);

    expect(parsed).toEqual({ city: 'Стамбул', street: 'Istiklal, 12', zipCode: '34000' });
  });

  it('ignores components with an empty kind array', () => {
    const parsed = parseYandexAddress([
      { name: 'Orphan', kind: [] },
      component('LOCALITY', 'Казань'),
    ]);

    expect(parsed.city).toBe('Казань');
    expect(parsed.street).toBe('');
  });

  it('keeps the last value when a kind appears twice', () => {
    const parsed = parseYandexAddress([
      component('LOCALITY', 'Москва'),
      component('LOCALITY', 'Зеленоград'),
    ]);

    expect(parsed.city).toBe('Зеленоград');
  });
});
