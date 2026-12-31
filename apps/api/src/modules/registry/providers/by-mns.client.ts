import { Injectable } from '@nestjs/common';
import type { CompanyInfo, CompanyStatus } from '@zarify/shared-types';
import { REGISTRY_TIMEOUT_MS, RegistryUnavailableError } from '../registry.errors';

const MNS_URL = 'https://www.portal.nalog.gov.by/grp/getData';

/** One row of the Belarus Ministry of Taxes payer register (grp/getData). */
export interface MnsRow {
  vunp: string;
  /** Full name. */
  vnaimp: string | null;
  /** Short name. */
  vnaimk: string | null;
  /** Address. */
  vpadres: string | null;
  /** Registration date, YYYY-MM-DD. */
  dreg: string | null;
  /** Status code ("1" = active) and its text. */
  ckodsost: string | null;
  vkods: string | null;
  /** Liquidation date and its text. */
  dlikv: string | null;
  vlikv: string | null;
}

/**
 * Belarus Ministry of Taxes public register: free, no key. Covers companies and
 * ИП by УНП. Answers HTTP 400 "Нет данных по запросу" for an unknown УНП.
 */
@Injectable()
export class ByMnsClient {
  async find(unp: string): Promise<CompanyInfo | null> {
    let res: Response;
    try {
      res = await fetch(`${MNS_URL}?unp=${encodeURIComponent(unp)}&charset=UTF-8&type=json`, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(REGISTRY_TIMEOUT_MS),
      });
    } catch (err) {
      throw new RegistryUnavailableError(`Belarus MNS register unreachable: ${(err as Error).message}`);
    }

    // "No such УНП" is HTTP 400 with "Нет данных по запросу". Any other non-200 —
    // a different 400 (WAF, format change) included — is an outage: it must not
    // be cached as "not found" and block a real company.
    if (res.status === 400) {
      const body = (await res.json().catch(() => null)) as { message?: unknown } | null;
      if (typeof body?.message === 'string' && body.message.includes('Нет данных')) return null;
      throw new RegistryUnavailableError(`Belarus MNS register answered HTTP 400: ${String(body?.message ?? '')}`);
    }
    if (!res.ok) throw new RegistryUnavailableError(`Belarus MNS register answered HTTP ${res.status}`);

    const body = (await res.json().catch(() => null)) as { row?: MnsRow | null } | null;
    if (!body || !('row' in body)) throw new RegistryUnavailableError('Belarus MNS register sent an unexpected body');
    return body.row ? mapMnsRow(body.row) : null;
  }
}

export function mapMnsRow(row: MnsRow): CompanyInfo {
  const fullName = (row.vnaimp || row.vnaimk || '').trim();
  return {
    country: 'BY',
    taxId: row.vunp,
    kind: /^индивидуальный предприниматель|^ип\s/i.test(fullName) ? 'INDIVIDUAL' : 'LEGAL',
    fullName,
    shortName: row.vnaimk?.trim() || null,
    kpp: null,
    ogrn: null,
    address: row.vpadres?.trim() || null,
    directorName: null,
    status: mnsStatus(row),
    registeredAt: row.dreg || null,
    source: 'BY_MNS',
  };
}

function mnsStatus(row: MnsRow): CompanyStatus {
  const text = `${row.vkods ?? ''} ${row.vlikv ?? ''}`.toLowerCase();
  if (row.dlikv) return 'LIQUIDATED';
  if (text.includes('процессе ликвидации') || text.includes('стадии ликвидации')) return 'LIQUIDATING';
  if (/ликвидир|исключ|прекращ/.test(text)) return 'LIQUIDATED';
  if (text.includes('банкрот')) return 'BANKRUPT';
  if (text.includes('приостанов')) return 'SUSPENDED';
  if (row.ckodsost === '1' || text.includes('действующ')) return 'ACTIVE';
  return 'UNKNOWN';
}
