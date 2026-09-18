import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Currency } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

// ─── CBR (Central Bank of Russia) integration ───
// Official, free, no-key daily FX feed. All rates are quoted against RUB.
// Cross-rates between non-RUB currencies (CNY ↔ USD ↔ TRY) are derived via RUB.
const CBR_URL = 'https://www.cbr.ru/scripts/XML_daily.asp';
const CBR_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
// Currencies a buyer can actually pay with. RUB belongs here: it is the base
// currency every price is stored and charged in, and both the admin and the web
// storefront already list it first in their hard-coded primary group. Leaving it
// out only misled the mobile sheet, which groups by this flag alone and filed
// the rouble under "for information only".
const PAYABLE_CODES = ['RUB', 'USD', 'CNY', 'TRY'];
const EXCLUDED_CODES = ['XDR']; // hide non-country units (IMF SDR / СДР) from the UI
const REFRESH_LOCK_KEY = 'lock:cbr-daily-refresh'; // distributed lock for the daily cron
const REFRESH_LOCK_TTL_S = 600; // 10 min — covers clock skew across instances
const CBR_SNAPSHOT_KEY = 'cbr:snapshot'; // shared snapshot cache (replaces per-pod memory)
const CBR_SNAPSHOT_TTL_S = 7 * 24 * 60 * 60; // 7 days — long enough to survive as a stale fallback

// The 4 enum pairs we keep persisted for the conversion endpoints.
const ENUM_CODES: Currency[] = [Currency.CNY, Currency.RUB, Currency.USD, Currency.TRY];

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

  // ─── CBR snapshot (full decorative list for the admin table) ───

  /**
   * Returns every currency CBR publishes, with its rate to RUB and a derived
   * rate to CNY. A synthetic RUB row is injected (rate to RUB = 1). The `payable`
   * flag marks the currencies a buyer can actually transact in.
   */
  async getCbrRates() {
    const snapshot = await this.getSnapshot();
    const cnyToRub = this.findRateToRub(snapshot.rows, 'CNY');

    if (!cnyToRub) {
      throw new Error('CBR feed is missing the CNY rate; cannot derive CNY values');
    }

    const rows = [
      // Inject RUB itself — CBR does not list its own base currency.
      { code: 'RUB', name: 'Российский рубль', nominal: 1, rateToRub: 1 },
      ...snapshot.rows.filter((r) => !EXCLUDED_CODES.includes(r.code)),
    ].map((row) => ({
      code: row.code,
      name: row.name,
      rateToRub: +row.rateToRub.toFixed(4),
      rateToCny: +(row.rateToRub / cnyToRub).toFixed(4),
      payable: PAYABLE_CODES.includes(row.code),
    }));

    return {
      date: snapshot.date,
      updatedAt: new Date(snapshot.fetchedAt).toISOString(),
      source: 'Центральный банк РФ (cbr.ru)',
      rates: rows,
    };
  }

  /**
   * Force-refreshes the CBR feed and rewrites the persisted enum pairs
   * (CNY/RUB/USD/TRY) from the live cross-rates.
   */
  async refreshRates() {
    const snapshot = await this.getSnapshot(true);

    // Build a per-unit RUB rate lookup for the enum currencies (RUB = 1).
    const rubPerUnit: Record<string, number> = { RUB: 1 };
    for (const code of ENUM_CODES) {
      if (code === Currency.RUB) continue;
      const rate = this.findRateToRub(snapshot.rows, code);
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

    this.logger.log(`💱 CBR refresh complete (${snapshot.date}) — ${updated} pairs updated`);
    return {
      refreshed: true,
      date: snapshot.date,
      pairsUpdated: updated,
      source: CBR_URL,
      message: `Курсы обновлены из ЦБ РФ (${snapshot.date ?? 'дата не указана'})`,
    };
  }

  // ─── Internals ───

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
