import { Injectable, Logger } from '@nestjs/common';
import type { Country as CountryCode } from '@prisma/client';
import type { AddressResolveResponse, AddressSuggestResponse, AddressSuggestion, Country } from '@zarify/shared-types';
import { RedisService } from '../redis/redis.service';
import { DadataClient, type DadataAddress } from '../registry/providers/dadata.client';
import { RegistryUnavailableError } from '../registry/registry.errors';

/** Enough for a dropdown; each list request costs one DaData call. */
export const SUGGEST_COUNT = 7;
const SUGGEST_TTL_SECONDS = 24 * 60 * 60;
const RESOLVE_TTL_SECONDS = 7 * 24 * 60 * 60;

const COUNTRIES: readonly CountryCode[] = ['RU', 'BY', 'TR'];

/**
 * Address standardisation for the saved-address form, on top of DaData's
 * address suggestions (free plan: 10,000 requests a day, shared with the
 * company lookup). Two steps, like DaData recommends: a short list while the
 * buyer types, then a one-address lookup of the chosen suggestion, which is
 * the only call that returns the coordinates. Answers are cached in Redis so
 * repeated queries do not spend the quota; an outage is UNAVAILABLE (never
 * cached) and the form falls back to manual entry.
 */
@Injectable()
export class AddressSuggestService {
  private readonly logger = new Logger(AddressSuggestService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly dadata: DadataClient,
  ) {}

  async suggest(country: CountryCode, query: string): Promise<AddressSuggestResponse> {
    const q = normalizeQuery(query);
    const cacheKey = `addr:suggest:${country}:${q.toLowerCase()}`;
    const cached = await this.readCache<AddressSuggestion[]>(cacheKey);
    if (cached) return { status: 'OK', suggestions: cached };

    try {
      const raw = await this.dadata.suggestAddress(q, {
        countryIsoCode: country,
        count: SUGGEST_COUNT,
        language: languageFor(country),
      });
      const suggestions = raw.map((s) => mapDadataAddress(s, country)).filter((s): s is AddressSuggestion => s !== null);
      await this.writeCache(cacheKey, suggestions, SUGGEST_TTL_SECONDS);
      return { status: 'OK', suggestions };
    } catch (err) {
      return this.unavailable(err, { status: 'UNAVAILABLE', suggestions: [] });
    }
  }

  /** The chosen suggestion again, with coordinates: `query` is its full (unrestricted) value. */
  async resolve(country: CountryCode, query: string): Promise<AddressResolveResponse> {
    const q = normalizeQuery(query);
    const cacheKey = `addr:resolve:${country}:${q.toLowerCase()}`;
    const cached = await this.readCache<AddressSuggestion | null>(cacheKey);
    if (cached !== undefined) return { status: 'OK', address: cached };

    try {
      const raw = await this.dadata.suggestAddress(q, { countryIsoCode: country, count: 1, language: languageFor(country) });
      const address = raw[0] ? mapDadataAddress(raw[0], country) : null;
      await this.writeCache(cacheKey, address, RESOLVE_TTL_SECONDS);
      return { status: 'OK', address };
    } catch (err) {
      return this.unavailable(err, { status: 'UNAVAILABLE', address: null });
    }
  }

  private unavailable<T>(err: unknown, fallback: T): T {
    if (!(err instanceof RegistryUnavailableError)) throw err;
    this.logger.warn(`Address suggestions unavailable: ${err.message}`);
    return fallback;
  }

  // The cache only saves quota: a Redis hiccup must not break the form.
  private async readCache<T>(key: string): Promise<T | undefined> {
    try {
      const raw = await this.redis.get(key);
      return raw === null ? undefined : (JSON.parse(raw) as T);
    } catch {
      return undefined;
    }
  }

  private async writeCache(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), ttlSeconds);
    } catch (err) {
      this.logger.warn(`Could not cache ${key}: ${(err as Error).message}`);
    }
  }
}

/** Collapse whitespace so "Москва  Тверская" and "Москва Тверская" share a cache entry. */
function normalizeQuery(query: string): string {
  return query.replace(/\s+/g, ' ').trim();
}

/** Russian and Belarusian addresses stay in Russian (the carriers read them); Turkey gets Latin script. */
function languageFor(country: CountryCode): 'ru' | 'en' {
  return country === 'TR' ? 'en' : 'ru';
}

/**
 * One DaData address as the form's fields. `null` when there is no locality
 * at all (a region or a country alone cannot be saved as an address).
 */
export function mapDadataAddress(s: DadataAddress, requested: CountryCode): AddressSuggestion | null {
  const d = s.data;
  const city = d.city ?? d.settlement ?? d.area_with_type ?? d.region_with_type ?? '';
  if (!city) return null;

  // A settlement inside a city (e.g. a village in New Moscow) goes on the
  // street line, otherwise it is lost when `city` wins.
  const street = [d.city && d.settlement ? d.settlement_with_type : null, d.street_with_type].filter(Boolean).join(', ');
  const block = d.block ? [d.block_type, d.block].filter(Boolean).join(' ') : '';
  const building = [d.house, block].filter(Boolean).join(' ');
  const latitude = toNumber(d.geo_lat);
  const longitude = toNumber(d.geo_lon);
  const iso = d.country_iso_code?.toUpperCase();
  // Prisma's `Country` and shared-types' share the same literals; cast like addresses.mapper does.
  const country = (COUNTRIES.includes(iso as CountryCode) ? iso : requested) as Country;

  return {
    value: s.value,
    unrestrictedValue: s.unrestricted_value,
    country,
    city,
    ...(street ? { street } : {}),
    ...(building ? { building } : {}),
    ...(d.flat ? { apartment: d.flat } : {}),
    ...(d.postal_code ? { zipCode: d.postal_code } : {}),
    ...(latitude !== null && longitude !== null ? { latitude, longitude } : {}),
    precision: d.house ? 'house' : d.street_with_type ? 'street' : 'city',
  };
}

function toNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
