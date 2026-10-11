import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CompanyInfo, CompanyKind, CompanyStatus } from '@zarify/shared-types';
import { REGISTRY_TIMEOUT_MS, RegistryUnavailableError } from '../registry.errors';

const DADATA_URL = 'https://suggestions.dadata.ru/suggestions/api/4_1/rs/findById';

/** The parts of a DaData `party` suggestion we use (Russia). */
export interface DadataRuParty {
  value: string;
  data: {
    inn: string;
    kpp?: string | null;
    ogrn?: string | null;
    ogrn_date?: number | null;
    type: CompanyKind;
    branch_type?: 'MAIN' | 'BRANCH' | null;
    name?: { full_with_opf?: string | null; short_with_opf?: string | null } | null;
    fio?: { surname?: string | null; name?: string | null; patronymic?: string | null } | null;
    management?: { name?: string | null; post?: string | null } | null;
    state?: { status?: string | null; registration_date?: number | null } | null;
    address?: { value?: string | null; unrestricted_value?: string | null } | null;
  };
}

/** The parts of a DaData `party_by` suggestion we use (Belarus). */
export interface DadataByParty {
  value: string;
  data: {
    unp: string;
    type?: CompanyKind | null;
    status?: string | null;
    registration_date?: string | number | null;
    full_name_ru?: string | null;
    short_name_ru?: string | null;
    fio_ru?: string | null;
    address?: string | null;
  };
}

const STATUSES: readonly CompanyStatus[] = ['ACTIVE', 'LIQUIDATING', 'LIQUIDATED', 'BANKRUPT', 'REORGANIZING', 'SUSPENDED'];

/**
 * DaData "find by id" API — Russian companies and ИП by ИНН/ОГРН, Belarusian by
 * УНП. Free plan: 10,000 requests a day. Key: DADATA_API_KEY (GitHub `production` secret).
 */
@Injectable()
export class DadataClient {
  constructor(private readonly config: ConfigService) {}

  get isConfigured(): boolean {
    return !!this.config.get<string>('DADATA_API_KEY');
  }

  async findRussianParty(inn: string): Promise<CompanyInfo | null> {
    const suggestions = await this.find<DadataRuParty>('party', { query: inn, count: 20 });
    const own = suggestions.filter((s) => s.data.inn === inn);
    // Several records share one ИНН: branches (same ИНН, other КПП) and an ИП
    // that closed and opened again. Take the head office, the active one first.
    const heads = own.filter((s) => s.data.type === 'INDIVIDUAL' || s.data.branch_type !== 'BRANCH');
    const pick = heads.find((s) => s.data.state?.status === 'ACTIVE') ?? heads[0] ?? own[0];
    return pick ? mapRuParty(pick) : null;
  }

  async findBelarusParty(unp: string): Promise<CompanyInfo | null> {
    const suggestions = await this.find<DadataByParty>('party_by', { query: unp });
    const pick = suggestions.find((s) => s.data.unp === unp);
    return pick ? mapByParty(pick) : null;
  }

  private async find<T>(method: 'party' | 'party_by', body: Record<string, unknown>): Promise<T[]> {
    const key = this.config.get<string>('DADATA_API_KEY');
    if (!key) throw new RegistryUnavailableError('DADATA_API_KEY is not set');

    let res: Response;
    try {
      res = await fetch(`${DADATA_URL}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Token ${key}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REGISTRY_TIMEOUT_MS),
      });
    } catch (err) {
      throw new RegistryUnavailableError(`DaData unreachable: ${(err as Error).message}`);
    }
    // 401/403: bad key; 429: daily quota or rate limit — all "try manual entry".
    if (!res.ok) throw new RegistryUnavailableError(`DaData ${method} answered HTTP ${res.status}`);

    const json = (await res.json().catch(() => null)) as { suggestions?: T[] } | null;
    if (!json || !Array.isArray(json.suggestions)) throw new RegistryUnavailableError(`DaData ${method} sent an unexpected body`);
    return json.suggestions;
  }
}

export function mapRuParty(s: DadataRuParty): CompanyInfo {
  const d = s.data;
  const fio = [d.fio?.surname, d.fio?.name, d.fio?.patronymic].filter(Boolean).join(' ');
  return {
    country: 'RU',
    taxId: d.inn,
    kind: d.type === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'LEGAL',
    fullName: d.name?.full_with_opf || s.value,
    shortName: d.name?.short_with_opf || null,
    kpp: d.kpp || null,
    ogrn: d.ogrn || null,
    address: d.address?.unrestricted_value || d.address?.value || null,
    directorName: d.management?.name || fio || null,
    status: toStatus(d.state?.status),
    registeredAt: toIsoDate(d.state?.registration_date ?? d.ogrn_date ?? null),
    source: 'DADATA',
  };
}

export function mapByParty(s: DadataByParty): CompanyInfo {
  const d = s.data;
  const individual = d.type === 'INDIVIDUAL';
  const fullName = (individual ? d.fio_ru : d.full_name_ru) || d.full_name_ru || s.value;
  return {
    country: 'BY',
    taxId: d.unp,
    kind: individual ? 'INDIVIDUAL' : 'LEGAL',
    fullName,
    shortName: d.short_name_ru || null,
    kpp: null,
    ogrn: null,
    address: d.address || null,
    directorName: individual ? d.fio_ru || null : null,
    status: toStatus(d.status),
    registeredAt: toIsoDate(d.registration_date ?? null),
    source: 'DADATA',
  };
}

function toStatus(value: string | null | undefined): CompanyStatus {
  return STATUSES.includes(value as CompanyStatus) ? (value as CompanyStatus) : 'UNKNOWN';
}

/** DaData sends dates as epoch milliseconds (Russia) or ISO strings (Belarus). */
function toIsoDate(value: string | number | null): string | null {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}
