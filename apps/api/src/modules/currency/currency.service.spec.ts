import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CurrencyService } from './currency.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

interface CbrRow {
  code: string;
  name: string;
  nominal: number;
  rateToRub: number;
}

const rows: CbrRow[] = [
  { code: 'USD', name: 'Доллар США', nominal: 1, rateToRub: 80 },
  { code: 'CNY', name: 'Китайский юань', nominal: 1, rateToRub: 11 },
  { code: 'TRY', name: 'Турецкая лира', nominal: 10, rateToRub: 2.2 },
  { code: 'EUR', name: 'Евро', nominal: 1, rateToRub: 90 },
  { code: 'XDR', name: 'СДР', nominal: 1, rateToRub: 105 },
];

const snapshotOf = (feedRows: CbrRow[]) => ({
  date: '18.09.2026',
  fetchedAt: Date.parse('2026-09-18T09:30:00.000Z'),
  rows: feedRows,
});

/** The bits of Prisma the currency code uses, in memory. */
function fakePrisma() {
  let overrides: Array<{ code: string; rateToRub: number; updatedById: string | null }> = [];
  const pairs = new Map<string, number>();
  return {
    pairs,
    overrides: () => overrides,
    currencyRate: {
      upsert: jest.fn(async ({ where, update }) => {
        pairs.set(`${where.from_to.from}>${where.from_to.to}`, update.rate);
        return {};
      }),
      findUnique: jest.fn(async ({ where }) => {
        const rate = pairs.get(`${where.from_to.from}>${where.from_to.to}`);
        return rate === undefined ? null : { ...where.from_to, rate };
      }),
    },
    currencyRateOverride: {
      findMany: jest.fn(async () => overrides.map(({ code, rateToRub }) => ({ code, rateToRub }))),
      upsert: jest.fn(async ({ where, create, update }) => {
        const existing = overrides.find((o) => o.code === where.code);
        overrides = existing
          ? overrides.map((o) => (o.code === where.code ? { ...o, ...update } : o))
          : [...overrides, create];
        return {};
      }),
      deleteMany: jest.fn(async ({ where } = {}) => {
        const before = overrides.length;
        overrides = where?.code ? overrides.filter((o) => o.code !== where.code) : [];
        return { count: before - overrides.length };
      }),
    },
  };
}

describe('CurrencyService', () => {
  let service: CurrencyService;
  let prisma: ReturnType<typeof fakePrisma>;

  /** Stubs the private feed loaders so no network or cache is touched. */
  const stubFeed = (feedRows: CbrRow[], live: CbrRow[] | Error = feedRows) => {
    const internals = service as unknown as {
      getSnapshot: () => Promise<unknown>;
      fetchCbr: () => Promise<unknown>;
    };
    internals.getSnapshot = async () => snapshotOf(feedRows);
    internals.fetchCbr = async () => {
      if (live instanceof Error) throw live;
      return snapshotOf(live);
    };
  };

  const rates = async (feedRows = rows) => {
    stubFeed(feedRows);
    return (await service.getCbrRates()).rates;
  };

  const byCode = (list: Awaited<ReturnType<typeof rates>>, code: string) =>
    list.find((rate) => rate.code === code);

  beforeEach(async () => {
    prisma = fakePrisma();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CurrencyService,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisService, useValue: { get: jest.fn(), set: jest.fn() } },
      ],
    }).compile();
    service = module.get(CurrencyService);
  });

  /**
   * Mapping contract of GET /currency/cbr. The clients group the selector by the
   * `payable` flag (mobile) or by a hard-coded primary order that must agree with
   * it (web, admin), so the flag is pinned here rather than left to the feed.
   */
  describe('CBR rate mapping', () => {
    test('marks the rouble payable', async () => {
      // The base currency every price is stored and charged in. It used to come
      // back payable: false, which filed it under "for information only" in the
      // mobile currency sheet.
      expect(byCode(await rates(), 'RUB')?.payable).toBe(true);
    });

    test('marks exactly the four transactable currencies payable', async () => {
      const payable = (await rates()).filter((rate) => rate.payable).map((rate) => rate.code);

      expect(payable.sort()).toEqual(['CNY', 'RUB', 'TRY', 'USD']);
    });

    test('leaves the rest of the feed for information only', async () => {
      expect(byCode(await rates(), 'EUR')?.payable).toBe(false);
    });

    test('injects the rouble itself, which the feed never lists', async () => {
      expect(byCode(await rates(), 'RUB')).toMatchObject({
        rateToRub: 1,
        rateToCny: +(1 / 11).toFixed(4),
      });
    });

    test('derives every rate to CNY through the rouble', async () => {
      expect(byCode(await rates(), 'USD')?.rateToCny).toBe(+(80 / 11).toFixed(4));
    });

    test('hides non-country units', async () => {
      expect(byCode(await rates(), 'XDR')).toBeUndefined();
    });

    test('fails loudly when the feed has no CNY quote', async () => {
      stubFeed(rows.filter((row) => row.code !== 'CNY'));

      await expect(service.getCbrRates()).rejects.toThrow(/CNY/);
    });

    test("without manual rates every rate is the bank's", async () => {
      stubFeed(rows);
      const view = await service.getCbrRates();

      expect(view.manualCount).toBe(0);
      expect(byCode(view.rates, 'USD')).toMatchObject({ manual: false, rateToRub: 80, cbrRateToRub: 80 });
    });
  });

  describe('manual rates', () => {
    test("replace the bank's rate everywhere clients read it, keeping the bank's for reference", async () => {
      stubFeed(rows);
      const view = await service.setManualRate('usd', 85.5, 'owner-1');

      expect(view.manualCount).toBe(1);
      expect(byCode(view.rates, 'USD')).toMatchObject({
        manual: true,
        rateToRub: 85.5,
        cbrRateToRub: 80,
        rateToCny: +(85.5 / 11).toFixed(4),
      });
      expect(prisma.overrides()).toEqual([{ code: 'USD', rateToRub: 85.5, updatedById: 'owner-1' }]);
    });

    test('a payable currency also rewrites the stored conversion pairs', async () => {
      stubFeed(rows);
      await service.setManualRate('USD', 85, 'owner-1');

      expect(prisma.pairs.get('USD>RUB')).toBe(85);
      expect(prisma.pairs.get('RUB>USD')).toBe(+(1 / 85).toFixed(6));
    });

    test('a reference currency leaves the stored pairs alone', async () => {
      stubFeed(rows);
      await service.setManualRate('EUR', 95, 'owner-1');

      expect(prisma.currencyRate.upsert).not.toHaveBeenCalled();
      expect(byCode((await service.getCbrRates()).rates, 'EUR')).toMatchObject({ manual: true, rateToRub: 95 });
    });

    test('a manual yuan re-derives every rate to CNY', async () => {
      stubFeed(rows);
      const view = await service.setManualRate('CNY', 12.5, 'owner-1');

      expect(byCode(view.rates, 'USD')?.rateToCny).toBe(+(80 / 12.5).toFixed(4));
    });

    test('setting it again replaces the earlier manual rate', async () => {
      stubFeed(rows);
      await service.setManualRate('TRY', 2.5, 'owner-1');
      await service.setManualRate('TRY', 2.4, 'owner-2');

      expect(prisma.overrides()).toEqual([{ code: 'TRY', rateToRub: 2.4, updatedById: 'owner-2' }]);
    });

    test('going back to the bank drops one manual rate', async () => {
      stubFeed(rows);
      await service.setManualRate('USD', 85, 'owner-1');
      await service.setManualRate('EUR', 95, 'owner-1');

      const view = await service.clearManualRate('usd');

      expect(byCode(view.rates, 'USD')).toMatchObject({ manual: false, rateToRub: 80 });
      expect(byCode(view.rates, 'EUR')?.manual).toBe(true);
      expect(prisma.pairs.get('USD>RUB')).toBe(80);
    });

    test.each([
      ['the rouble', 'RUB', 1, BadRequestException],
      ['a malformed code', 'US', 1, BadRequestException],
      ['a currency the bank does not list', 'ABC', 1, NotFoundException],
      ['a non-country unit', 'XDR', 1, NotFoundException],
      ['a zero rate', 'USD', 0, BadRequestException],
      ['a negative rate', 'USD', -5, BadRequestException],
      ['a rate too large to store', 'USD', 10_000_000, BadRequestException],
    ])('%s is refused', async (_label, code, rate, error) => {
      stubFeed(rows);

      await expect(service.setManualRate(code, rate, 'owner-1')).rejects.toBeInstanceOf(error);
      expect(prisma.overrides()).toEqual([]);
    });
  });

  /**
   * The rate orders convert yuan catalog prices at. It must be the very figure
   * GET /currency/cbr hands the clients, or the price a buyer saw and the
   * order they placed would disagree.
   */
  describe('the rate orders are charged at', () => {
    test("is the bank's rate without a manual one", async () => {
      stubFeed(rows);

      await expect(service.rateToRub('CNY')).resolves.toBe(11);
    });

    test("is the owner's manual rate when set, to all six decimals, as the clients get it", async () => {
      stubFeed(rows);
      const view = await service.setManualRate('CNY', 12.345678, 'owner-1');

      await expect(service.rateToRub('CNY')).resolves.toBe(12.345678);
      expect(byCode(view.rates, 'CNY')?.rateToRub).toBe(12.345678);
    });

    test('is 1 for the rouble', async () => {
      await expect(service.rateToRub('RUB')).resolves.toBe(1);
    });

    test('falls back to the stored pair when the feed is unavailable', async () => {
      stubFeed(rows);
      await service.refreshRates();
      (service as unknown as { getSnapshot: () => Promise<unknown> }).getSnapshot = async () => {
        throw new Error('CBR down, nothing cached');
      };

      await expect(service.rateToRub('CNY')).resolves.toBe(11);
    });

    test('refuses with 503 when there is no rate anywhere', async () => {
      (service as unknown as { getSnapshot: () => Promise<unknown> }).getSnapshot = async () => {
        throw new Error('CBR down, nothing cached');
      };

      const error = await service.rateToRub('CNY').catch((e) => e);
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect((error as ServiceUnavailableException).getResponse()).toMatchObject({ code: 'NO_EXCHANGE_RATE' });
    });

    test('uses the cached feed without asking the bank again', async () => {
      const redis = { get: jest.fn().mockResolvedValue(JSON.stringify(snapshotOf(rows))), set: jest.fn() };
      const module = await Test.createTestingModule({
        providers: [
          CurrencyService,
          { provide: PrismaService, useValue: prisma },
          { provide: RedisService, useValue: redis },
        ],
      }).compile();
      const cached = module.get(CurrencyService);
      const fetchCbr = jest.fn();
      (cached as unknown as { fetchCbr: () => Promise<unknown> }).fetchCbr = fetchCbr;

      await expect(cached.rateToRub('CNY')).resolves.toBe(11);
      expect(fetchCbr).not.toHaveBeenCalled();
    });
  });

  describe('updating from the Central Bank', () => {
    const tomorrow = rows.map((row) => (row.code === 'USD' ? { ...row, rateToRub: 81 } : row));

    test('the daily sync keeps the manual rates and derives the pairs from them', async () => {
      stubFeed(rows);
      await service.setManualRate('USD', 85, 'owner-1');

      const result = await service.refreshRates();

      expect(result).toMatchObject({ manualCleared: 0, manualKept: 1 });
      expect(prisma.overrides()).toHaveLength(1);
      expect(prisma.pairs.get('USD>RUB')).toBe(85);
    });

    test("the owner's update replaces every manual rate with today's bank rates", async () => {
      stubFeed(rows, tomorrow);
      await service.setManualRate('USD', 85, 'owner-1');
      await service.setManualRate('EUR', 95, 'owner-1');

      const result = await service.refreshRates({ keepManual: false });

      expect(result).toMatchObject({ manualCleared: 2, manualKept: 0 });
      expect(prisma.overrides()).toEqual([]);
      expect(prisma.pairs.get('USD>RUB')).toBe(81);
    });

    test('when the bank does not answer, nothing changes', async () => {
      stubFeed(rows, new Error('ETIMEDOUT'));
      await service.setManualRate('USD', 85, 'owner-1');

      await expect(service.refreshRates({ keepManual: false })).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(prisma.overrides()).toHaveLength(1);
      expect(prisma.pairs.get('USD>RUB')).toBe(85);
    });
  });
});
