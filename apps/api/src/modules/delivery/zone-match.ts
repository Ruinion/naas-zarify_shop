/**
 * City → delivery zone. Pure, so the quote, the order and the admin preview
 * all agree on which zone an address falls into.
 *
 * Buyers and DaData write the same city several ways ("г. Москва", "москва",
 * "Санкт-Петербург" / "Санкт Петербург", "Королёв" / "Королев"), so both
 * sides are normalised before comparing.
 */

export interface ZoneLike {
  id: string;
  country: string;
  name: string;
  cities: string[];
  isFallback: boolean;
  sortOrder: number;
}

const CITY_PREFIX = /^(г|гор|город|city|şehir)\.?\s+/u;

export function normalizeCity(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[-–—_.,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(CITY_PREFIX, '')
    .trim();
}

/**
 * Zones to price an address from, most specific first: the zone listing the
 * city (if any), then the country's fallback zone (if any). The planner takes
 * each lane's rate from the first of these that has one.
 */
export function zoneChain<Z extends ZoneLike>(zones: readonly Z[], country: string, city: string): Z[] {
  const primary = resolveZone(zones, country, city);
  const fallback = zones.find((z) => z.country === country && z.isFallback) ?? null;
  return [primary, fallback].filter((z, i, all): z is Z => z !== null && all.indexOf(z) === i);
}

/**
 * The zone of `country` that lists `city`, else that country's fallback zone,
 * else null. Listed zones are tried in `sortOrder`, so when two zones list the
 * same city the owner's ordering decides.
 */
export function resolveZone<Z extends ZoneLike>(zones: readonly Z[], country: string, city: string): Z | null {
  const inCountry = zones
    .filter((z) => z.country === country)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const wanted = normalizeCity(city);
  if (wanted) {
    const listed = inCountry.find(
      (z) => !z.isFallback && z.cities.some((c) => normalizeCity(c) === wanted),
    );
    if (listed) return listed;
  }
  return inCountry.find((z) => z.isFallback) ?? null;
}
