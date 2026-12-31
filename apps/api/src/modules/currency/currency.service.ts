import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Currency } from '@prisma/client';
import { NO_EXCHANGE_RATE } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

// ─── CBR (Central Bank of Russia) integration ───
// Official, free, no-key daily FX feed. All rates are quoted against RUB.
// Cross-rates between non-RUB currencies (CNY ↔ USD ↔ TRY) are derived via RUB.
const CBR_URL = 'https://www.cbr.ru/scripts/XML_daily.asp';
const CBR_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const CBR_TIMEOUT_MS = 15_000; // a hung bank must not hang a checkout waiting on its rate
// Currencies a buyer can actually pay with. RUB belongs here: it is the
// currency every order is charged in, and both the admin and the web
// storefront already list it first in their hard-coded primary group. Leaving it
// out only misled the mobile sheet, which groups by this flag alone and filed
// the rouble under "for information only".
const PAYABLE_CODES = ['RUB', 'USD', 'CNY', 'TRY'];
// Rates keep the column's precision (Decimal(12,6)) on the way out, so a
// client converting with GET /currency/cbr gets the figure orders use.
const RATE_DECIMALS = 6;
const EXCLUDED_CODES = ['XDR']; // hide non-country units (IMF SDR / СДР) from the UI
const REFRESH_LOCK_KEY = 'lock:cbr-daily-refresh'; // distributed lock for the daily cron
const REFRESH_LOCK_TTL_S = 600; // 10 min — covers clock skew across instances
const CBR_SNAPSHOT_KEY = 'cbr:snapshot'; // shared snapshot cache (replaces per-pod memory)
const CBR_SNAPSHOT_TTL_S = 7 * 24 * 60 * 60; // 7 days — long enough to survive as a stale fallback

// The 4 enum pairs we keep persisted for the conversion endpoints.
const ENUM_CODES: Currency[] = [Currency.CNY, Currency.RUB, Currency.USD, Currency.TRY];

/** Largest manual rate the column holds (Decimal(12,6)). */
export const MAX_MANUAL_RATE = 999_999;
const CURRENCY_CODE = /^[A-Z]{3}$/;

/** Manual rates by currency code: roubles per one unit. */
type Overrides = Map<string, number>;

export interface RefreshOptions {
  /**
   * Keep the owner's manual rates (the daily sync and the boot-time sync).
   * false = the owner's "update all rates": delete them, and require a live
   * answer from the Central Bank instead of a cached one.
   */
  keepManual?: boolean;
}

interface CbrRow {
  code: string; // ISO char code (USD, CNY, TRY, EUR, …)
  name: string; // Russian name as published by CBR
  nominal: number; // units the quote refers to (e.g. 10 TRY)
  rateToRub: number; // RUB per ONE unit (VunitRate — already nominal-adjusted)
}

interface CbrSnapshot {
  date: string | null; // quote date as reported by CBR (dd.mm.yyyy)
  fetchedAt: number; // epoch ms when we pulled it
  rows: CbrRow[];
}

@Injectable()
export class CurrencyService implements OnModuleInit {
  private readonly logger = new Logger(CurrencyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // Warm the cache and persist live rates at boot (best-effort — never blocks startup).
  async onModuleInit() {
    try {
      await this.refreshRates();
    } catch (err) {
      this.logger.warn(`Initial CBR rate sync skipped: ${this.errMsg(err)}`);
    }
  }

  // Daily auto-refresh. CBR publishes the next business day's rates overnight;
  // 12:30 Moscow time guarantees the fresh quote is available.
  @Cron('0 30 12 * * *', { name: 'cbr-daily-refresh', timeZone: 'Europe/Moscow' })
  async scheduledRefresh() {
    // Distributed lock: when several API instances run, only one performs the
    // daily pull. The lock auto-expires (no release) so the firing window is
    // deduped even across small clock differences between instances.
    let locked = true;
    try {
      locked = await this.redis.acquireLock(REFRESH_LOCK_KEY, REFRESH_LOCK_TTL_S);
    } catch (err) {
      // If Redis is unavailable, fall back to running (single-instance safety).
      this.logger.warn(`CBR refresh lock unavailable, proceeding: ${this.errMsg(err)}`);
    }

    if (!locked) {
      this.logger.log('⏭️  CBR refresh already handled by another instance — skipping');
      return;
    }

    try {
      const result = await this.refreshRates();
      this.logger.log(
        `⏰ Scheduled CBR refresh: ${result.pairsUpdated} pairs updated (${result.date})`,
      );
    } catch (err) {
      this.logger.error(`Scheduled CBR refresh failed: ${this.errMsg(err)}`);
    }
  }

  // ─── Stored conversion rates (enum pairs only) ───

  async getAllRates() {
    return this.prisma.currencyRate.findMany({
      orderBy: [{ from: 'asc' }, { to: 'asc' }],
    });
  }

  async getRate(from: Currency, to: Currency) {
    if (from === to) return { from, to, rate: 1 };

    const rate = await this.prisma.currencyRate.findUnique({
      where: { from_to: { from, to } },
    });

    return rate ?? { from, to, rate: null, message: 'Rate not found' };
  }

  async convertPrice(amount: number, from: Currency, to: Currency) {
    if (from === to) return { amount, from, to, converted: amount };

    const rate = await this.prisma.currencyRate.findUnique({
      where: { from_to: { from, to } },
    });

    if (!rate) return { amount, from, to, converted: null, message: 'Rate not found' };

    return {
      amount,
      from,
      to,
      rate: Number(rate.rate),
      converted: +(amount * Number(rate.rate)).toFixed(2),
    };
  }

  // Manual rate override (manager)
  async updateRate(from: Currency, to: Currency, newRate: number) {
    const rate = await this.prisma.currencyRate.upsert({
      where: { from_to: { from, to } },
      update: { rate: newRate },
      create: { from, to, rate: newRate },
    });

    this.logger.log(`Currency rate updated: ${from}→${to} = ${newRate}`);
    return rate;
  }

  // ─── The rate money is converted at ───

  /**
   * Roubles per one unit of `code` as the shop converts today: the owner's
   * manual rate, else the Central Bank's — the very figure GET /currency/cbr
   * gives the clients. Orders convert their yuan catalog prices with it.
   *
   * Reads the cached feed whatever its age (the daily sync and the clients'
   * own GET /currency/cbr keep it fresh) so a checkout never waits on the
   * bank; only an empty cache asks it. Without the feed it falls back to the
   * stored pair, and without that answers 503 — never a guessed rate.
   */
  async rateToRub(code: string): Promise<number> {
    if (code === Currency.RUB) return 1;

    const manual = (await this.readOverrides()).get(code);
    if (manual) return +manual.toFixed(RATE_DECIMALS);

    const snapshot = (await this.readSnapshot()) ?? (await this.getSnapshot().catch(() => null));
    const fromBank = snapshot ? this.findRateToRub(snapshot.rows, code) : null;
    if (fromBank) return +fromBank.toFixed(RATE_DECIMALS);

    const pair = (ENUM_CODES as string[]).includes(code)
      ? await this.prisma.currencyRate.findUnique({
          where: { from_to: { from: code as Currency, to: Currency.RUB } },
        })
      : null;
    if (pair) return Number(pair.rate);

    this.logger.error(`No ${code} rate: the Central Bank feed is unavailable and nothing is stored`);
    throw new ServiceUnavailableException({
      statusCode: 503,
      error: 'Service Unavailable',
      message: `There is no ${code} exchange rate yet. Try again later.`,
      code: NO_EXCHANGE_RATE,
    });
  }

  // ─── CBR snapshot (full decorative list for the admin table) ───

  /**
   * Returns every currency CBR publishes, with its rate to RUB and a derived
   * rate to CNY. A synthetic RUB row is injected (rate to RUB = 1). The `payable`
   * flag marks the currencies a buyer can actually transact in. The owner's
   * manual rates replace the Central Bank's (`manual: true`; `cbrRateToRub`
   * keeps the bank's own figure), so every client converts with them.
   */
  async getCbrRates() {
    return this.toCbrView(await this.getSnapshot(), await this.readOverrides());
  }

  /**
   * Force-refreshes the CBR feed and rewrites the persisted enum pairs
   * (CNY/RUB/USD/TRY) from the cross-rates. The daily and boot-time syncs keep
   * the owner's manual rates; the owner's own "update all rates" replaces them
   * and fails (changing nothing) when the Central Bank does not answer.
   */
  async refreshRates(options: RefreshOptions = {}) {
    const keepManual = options.keepManual ?? true;
    const snapshot = keepManual ? await this.getSnapshot(true) : await this.fetchLiveSnapshot();

    const manualCleared = keepManual
      ? 0
      : (await this.prisma.currencyRateOverride.deleteMany({})).count;
    const overrides = keepManual ? await this.readOverrides() : new Map<string, number>();
    const updated = await this.syncPairs(snapshot, overrides);

    this.logger.log(
      `💱 CBR refresh complete (${snapshot.date}) — ${updated} pairs updated, ` +
        (keepManual ? `${overrides.size} manual rates kept` : `${manualCleared} manual rates cleared`),
    );
    return {
      refreshed: true,
      date: snapshot.date,
      pairsUpdated: updated,
      manualCleared,
      manualKept: overrides.size,
      source: CBR_URL,
      message: `Курсы обновлены из ЦБ РФ (${snapshot.date ?? 'дата не указана'})`,
    };
  }

  // ─── Manual rates (owner) ───

  /** Sets the owner's own rate for a currency: roubles per one unit. */
  async setManualRate(rawCode: string, rateToRub: number, actorId: string) {
    const code = this.currencyCode(rawCode);
    if (!Number.isFinite(rateToRub) || rateToRub <= 0 || rateToRub > MAX_MANUAL_RATE) {
      throw new BadRequestException(`The rate must be above 0 and at most ${MAX_MANUAL_RATE}`);
    }
    const snapshot = await this.getSnapshot();
    this.assertListed(snapshot, code);

    const rate = +rateToRub.toFixed(6);
    await this.prisma.currencyRateOverride.upsert({
      where: { code },
      update: { rateToRub: rate, updatedById: actorId },
      create: { code, rateToRub: rate, updatedById: actorId },
    });
    this.logger.log(`Manual rate set by ${actorId}: 1 ${code} = ${rate} RUB`);
    return this.afterManualChange(snapshot, code);
  }

  /** Goes back to the Central Bank's rate for one currency. */
  async clearManualRate(rawCode: string) {
    const code = this.currencyCode(rawCode);
    const snapshot = await this.getSnapshot();
    await this.prisma.currencyRateOverride.deleteMany({ where: { code } });
    this.logger.log(`Manual rate cleared: ${code}`);
    return this.afterManualChange(snapshot, code);
  }

  /** The stored pairs follow a payable currency's new rate; answers the updated list. */
  private async afterManualChange(snapshot: CbrSnapshot, code: string) {
    const overrides = await this.readOverrides();
    if ((ENUM_CODES as string[]).includes(code)) await this.syncPairs(snapshot, overrides);
    return this.toCbrView(snapshot, overrides);
  }

  private currencyCode(raw: string): string {
    const code = (raw ?? '').trim().toUpperCase();
    if (!CURRENCY_CODE.test(code)) throw new BadRequestException('A currency code is three letters, e.g. USD');
    if (code === 'RUB') {
      throw new BadRequestException('Orders are charged in roubles: the rouble rate is always 1');
    }
    return code;
  }

  private assertListed(snapshot: CbrSnapshot, code: string): void {
    if (EXCLUDED_CODES.includes(code) || !snapshot.rows.some((r) => r.code === code)) {
      throw new NotFoundException(`The Central Bank does not list ${code}`);
    }
  }

  // ─── Internals ───

  private toCbrView(snapshot: CbrSnapshot, overrides: Overrides) {
    const rateOf = (code: string): number | null =>
      overrides.get(code) ?? this.findRateToRub(snapshot.rows, code);
    const cnyToRub = rateOf('CNY');

    if (!cnyToRub) {
      throw new Error('CBR feed is missing the CNY rate; cannot derive CNY values');
    }

    const rows = [
      // Inject RUB itself — CBR does not list its own base currency.
      { code: 'RUB', name: 'Российский рубль', nominal: 1, rateToRub: 1 },
      ...snapshot.rows.filter((r) => !EXCLUDED_CODES.includes(r.code)),
    ].map((row) => {
      const manual = row.code !== 'RUB' && overrides.has(row.code);
      const rateToRub = manual ? (overrides.get(row.code) as number) : row.rateToRub;
      return {
        code: row.code,
        name: row.name,
        rateToRub: +rateToRub.toFixed(RATE_DECIMALS),
        rateToCny: +(rateToRub / cnyToRub).toFixed(4),
        payable: PAYABLE_CODES.includes(row.code),
        manual,
        cbrRateToRub: +row.rateToRub.toFixed(4),
      };
    });

    return {
      date: snapshot.date,
      updatedAt: new Date(snapshot.fetchedAt).toISOString(),
      source: 'Центральный банк РФ (cbr.ru)',
      manualCount: rows.filter((r) => r.manual).length,
      rates: rows,
    };
  }

  /** Rewrites the stored enum pairs (CNY/RUB/USD/TRY) from the effective rates. */
  private async syncPairs(snapshot: CbrSnapshot, overrides: Overrides): Promise<number> {
    // Build a per-unit RUB rate lookup for the enum currencies (RUB = 1).
    const rubPerUnit: Record<string, number> = { RUB: 1 };
    for (const code of ENUM_CODES) {
      if (code === Currency.RUB) continue;
      const rate = overrides.get(code) ?? this.findRateToRub(snapshot.rows, code);
      if (rate) rubPerUnit[code] = rate;
    }

    const missing = ENUM_CODES.filter((c) => rubPerUnit[c] === undefined);
    if (missing.length) {
      throw new Error(`CBR feed missing rates for: ${missing.join(', ')}`);
    }

    // Derive and upsert every ordered pair (from → to) via RUB.
    let updated = 0;
    for (const from of ENUM_CODES) {
      for (const to of ENUM_CODES) {
        if (from === to) continue;
        const rate = +(rubPerUnit[from] / rubPerUnit[to]).toFixed(6);
        await this.prisma.currencyRate.upsert({
          where: { from_to: { from, to } },
          update: { rate },
          create: { from, to, rate },
        });
        updated += 1;
      }
    }
    return updated;
  }

  private async readOverrides(): Promise<Overrides> {
    const rows = await this.prisma.currencyRateOverride.findMany({ select: { code: true, rateToRub: true } });
    return new Map(rows.map((r) => [r.code, Number(r.rateToRub)]));
  }

  /** A fresh answer from the Central Bank, never the cache: the owner asked for today's rates. */
  private async fetchLiveSnapshot(): Promise<CbrSnapshot> {
    try {
      const snapshot = await this.fetchCbr();
      await this.writeSnapshot(snapshot);
      return snapshot;
    } catch (err) {
      this.logger.error(`CBR fetch failed: ${this.errMsg(err)}`);
      throw new ServiceUnavailableException(
        'The Central Bank is not answering; no rate was changed. Try again later.',
      );
    }
  }

  private findRateToRub(rows: CbrRow[], code: string): number | null {
    if (code === 'RUB') return 1;
    const row = rows.find((r) => r.code === code);
    return row ? row.rateToRub : null;
  }

  private async getSnapshot(force = false): Promise<CbrSnapshot> {
    // Snapshot now lives in Redis (shared across all API instances) instead of
    // per-process memory. Freshness is still governed by `fetchedAt`, and the
    // record is kept well past the freshness window so it can serve as a stale
    // fallback when CBR is unreachable.
    const cached = await this.readSnapshot();
    const fresh = cached && Date.now() - cached.fetchedAt < CBR_CACHE_TTL_MS;

    if (cached && fresh && !force) return cached;

    try {
      const snapshot = await this.fetchCbr();
      await this.writeSnapshot(snapshot);
      return snapshot;
    } catch (err) {
      // On failure, fall back to a stale cache rather than breaking the page.
      if (cached) {
        this.logger.warn(
          `CBR fetch failed, serving stale cache: ${this.errMsg(err)}`,
        );
        return cached;
      }
      this.logger.error(`CBR fetch failed: ${this.errMsg(err)}`);
      throw new Error('Не удалось получить курсы из ЦБ РФ. Попробуйте позже.');
    }
  }

  private async readSnapshot(): Promise<CbrSnapshot | null> {
    try {
      const raw = await this.redis.get(CBR_SNAPSHOT_KEY);
      return raw ? (JSON.parse(raw) as CbrSnapshot) : null;
    } catch (err) {
      // Redis unavailable / malformed payload — behave as a cold cache.
      this.logger.warn(`CBR snapshot read failed: ${this.errMsg(err)}`);
      return null;
    }
  }

  private async writeSnapshot(snapshot: CbrSnapshot): Promise<void> {
    try {
      await this.redis.set(CBR_SNAPSHOT_KEY, JSON.stringify(snapshot), CBR_SNAPSHOT_TTL_S);
    } catch (err) {
      // A cache write failure must never break the live response.
      this.logger.warn(`CBR snapshot write failed: ${this.errMsg(err)}`);
    }
  }

  private async fetchCbr(): Promise<CbrSnapshot> {
    const res = await fetch(CBR_URL, {
      headers: { 'User-Agent': 'ZarifyShop/1.0 (+currency-sync)' },
      signal: AbortSignal.timeout(CBR_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`CBR responded with HTTP ${res.status}`);
    }

    // CBR serves windows-1251 (Cyrillic). Decode the raw bytes explicitly,
    // otherwise the Russian currency names get mangled.
    const buffer = Buffer.from(await res.arrayBuffer());
    const xml = new TextDecoder('windows-1251').decode(buffer);

    return this.parseCbrXml(xml);
  }

  private parseCbrXml(xml: string): CbrSnapshot {
    const dateMatch = xml.match(/<ValCurs[^>]*\bDate="([^"]+)"/);
    const date = dateMatch ? dateMatch[1] : null;

    const rows: CbrRow[] = [];
    const valuteRe = /<Valute\b[^>]*>([\s\S]*?)<\/Valute>/g;
    let match: RegExpExecArray | null;

    while ((match = valuteRe.exec(xml)) !== null) {
      const block = match[1];
      const code = this.pickTag(block, 'CharCode');
      const name = this.pickTag(block, 'Name');
      const nominal = this.parseNumber(this.pickTag(block, 'Nominal')) || 1;
      // VunitRate is already the per-single-unit RUB rate. Fall back to
      // Value/Nominal if an older feed omits it.
      const vunit = this.parseNumber(this.pickTag(block, 'VunitRate'));
      const value = this.parseNumber(this.pickTag(block, 'Value'));
      const rateToRub = vunit || (value ? value / nominal : 0);

      if (!code || !rateToRub) continue;
      rows.push({ code, name, nominal, rateToRub });
    }

    if (rows.length === 0) {
      throw new Error('CBR feed parsed to zero currencies (format changed?)');
    }

    return { date, fetchedAt: Date.now(), rows };
  }

  private pickTag(block: string, tag: string): string {
    const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
    return m ? m[1].trim() : '';
  }

  private parseNumber(raw: string): number {
    if (!raw) return 0;
    // CBR uses comma decimal separators and may include thin spaces.
    const normalized = raw.replace(/\s/g, '').replace(',', '.');
    const n = parseFloat(normalized);
    return Number.isFinite(n) ? n : 0;
  }

  private errMsg(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
  }
}
