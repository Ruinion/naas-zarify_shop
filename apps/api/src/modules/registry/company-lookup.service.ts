import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  isValidTaxId,
  type CompanyInfo,
  type CompanyLookupResponse,
  type SignupCountry,
} from '@zarify/shared-types';
import { RedisService } from '../redis/redis.service';
import { DadataClient } from './providers/dadata.client';
import { ByMnsClient } from './providers/by-mns.client';
import { RegistryUnavailableError } from './registry.errors';

const FOUND_TTL_SECONDS = 24 * 60 * 60;
const NOT_FOUND_TTL_SECONDS = 60 * 60;

/**
 * Looks a company (or ИП) up in the state register of its country:
 * - Russia: DaData (needs DADATA_API_KEY);
 * - Belarus: the free Ministry of Taxes register, DaData as the fallback.
 * Answers are cached in Redis so repeated lookups do not spend the daily quota.
 * An outage is UNAVAILABLE (never cached): sign-up then falls back to manual
 * entry, and the account stays unverified.
 */
@Injectable()
export class CompanyLookupService {
  private readonly logger = new Logger(CompanyLookupService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly dadata: DadataClient,
    private readonly byMns: ByMnsClient,
  ) {}

  async lookup(country: SignupCountry, taxId: string): Promise<CompanyLookupResponse> {
    if (!isValidTaxId(country, taxId)) {
      throw new BadRequestException(`Invalid tax id for ${country}`);
    }

    // TR / AF / CN: no live register wired yet — manual company name on sign-up.
    if (country !== 'RU' && country !== 'BY') {
      return { status: 'UNAVAILABLE' };
    }

    const cacheKey = `registry:${country}:${taxId}`;
    const cached = await this.readCache(cacheKey);
    if (cached) return cached;

    let result: CompanyLookupResponse;
    try {
      const company = country === 'RU' ? await this.findRussian(taxId) : await this.findBelarusian(taxId);
      result = company ? { status: 'FOUND', company } : { status: 'NOT_FOUND' };
    } catch (err) {
      if (!(err instanceof RegistryUnavailableError)) throw err;
      this.logger.warn(`Company register unavailable for ${country}: ${err.message}`);
      return { status: 'UNAVAILABLE' };
    }

    await this.writeCache(cacheKey, result, result.status === 'FOUND' ? FOUND_TTL_SECONDS : NOT_FOUND_TTL_SECONDS);
    return result;
  }

  private async findRussian(inn: string): Promise<CompanyInfo | null> {
    if (!this.dadata.isConfigured) throw new RegistryUnavailableError('DADATA_API_KEY is not set');
    return this.dadata.findRussianParty(inn);
  }

  private async findBelarusian(unp: string): Promise<CompanyInfo | null> {
    try {
      return await this.byMns.find(unp);
    } catch (err) {
      if (!(err instanceof RegistryUnavailableError) || !this.dadata.isConfigured) throw err;
      this.logger.warn(`Belarus MNS register unavailable, asking DaData: ${err.message}`);
      return this.dadata.findBelarusParty(unp);
    }
  }

  // The cache only saves quota: a Redis hiccup must not break the lookup.
  private async readCache(key: string): Promise<CompanyLookupResponse | null> {
    try {
      const raw = await this.redis.get(key);
      return raw ? (JSON.parse(raw) as CompanyLookupResponse) : null;
    } catch {
      return null;
    }
  }

  private async writeCache(key: string, value: CompanyLookupResponse, ttlSeconds: number): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), ttlSeconds);
    } catch (err) {
      this.logger.warn(`Could not cache ${key}: ${(err as Error).message}`);
    }
  }
}
