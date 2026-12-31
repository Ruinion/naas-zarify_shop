import { normalizeCity, resolveZone, zoneChain, type ZoneLike } from './zone-match';

const zone = (over: Partial<ZoneLike>): ZoneLike => ({
  id: 'z',
  country: 'RU',
  name: 'Zone',
  cities: [],
  isFallback: false,
  sortOrder: 0,
  ...over,
});

describe('normalizeCity', () => {
  test.each([
    ['г. Москва', 'москва'],
    ['  МОСКВА ', 'москва'],
    ['Санкт-Петербург', 'санкт петербург'],
    ['Королёв', 'королев'],
    ['город Казань', 'казань'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeCity(raw)).toBe(expected);
  });
});

describe('resolveZone', () => {
  const moscow = zone({ id: 'msk', name: 'Москва и МО', cities: ['Москва', 'Химки', 'Королёв'] });
  const spb = zone({ id: 'spb', name: 'Петербург', cities: ['Санкт-Петербург'], sortOrder: 1 });
  const restRu = zone({ id: 'ru', name: 'Вся Россия', isFallback: true, sortOrder: 9 });
  const minsk = zone({ id: 'minsk', country: 'BY', cities: ['Минск'] });
  const zones = [restRu, spb, moscow, minsk];

  test('matches a listed city regardless of spelling', () => {
    expect(resolveZone(zones, 'RU', 'г. Королев')?.id).toBe('msk');
    expect(resolveZone(zones, 'RU', 'Санкт Петербург')?.id).toBe('spb');
  });

  test('falls back to the country fallback zone for an unlisted city', () => {
    expect(resolveZone(zones, 'RU', 'Тюмень')?.id).toBe('ru');
  });

  test('never crosses countries', () => {
    expect(resolveZone(zones, 'RU', 'Минск')?.id).toBe('ru');
    expect(resolveZone(zones, 'BY', 'Минск')?.id).toBe('minsk');
  });

  test('returns null when the city is unlisted and the country has no fallback', () => {
    expect(resolveZone(zones, 'BY', 'Гомель')).toBeNull();
    expect(resolveZone(zones, 'TR', 'Istanbul')).toBeNull();
  });

  test('the lower sortOrder wins when two zones list the same city', () => {
    const late = zone({ id: 'late', cities: ['Москва'], sortOrder: 5 });
    expect(resolveZone([late, moscow], 'RU', 'Москва')?.id).toBe('msk');
  });

  test('zoneChain lists the city zone, then the country fallback, without repeats', () => {
    expect(zoneChain(zones, 'RU', 'Химки').map((z) => z.id)).toEqual(['msk', 'ru']);
    expect(zoneChain(zones, 'RU', 'Тюмень').map((z) => z.id)).toEqual(['ru']);
    expect(zoneChain(zones, 'BY', 'Минск').map((z) => z.id)).toEqual(['minsk']);
    expect(zoneChain(zones, 'TR', 'Istanbul')).toEqual([]);
  });
});
