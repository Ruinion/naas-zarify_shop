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

/**
 * Mapping contract of GET /currency/cbr. The clients group the selector by the
 * `payable` flag (mobile) or by a hard-coded primary order that must agree with
 * it (web, admin), so the flag is pinned here rather than left to the feed.
 */
describe('CurrencyService — CBR rate mapping', () => {
  let service: CurrencyService;

  const rows: CbrRow[] = [
    { code: 'USD', name: 'Доллар США', nominal: 1, rateToRub: 80 },
    { code: 'CNY', name: 'Китайский юань', nominal: 1, rateToRub: 11 },
    { code: 'TRY', name: 'Турецкая лира', nominal: 10, rateToRub: 2.2 },
    { code: 'EUR', name: 'Евро', nominal: 1, rateToRub: 90 },
    { code: 'XDR', name: 'СДР', nominal: 1, rateToRub: 105 },
  ];

  /** Stubs the private snapshot loader so no feed or cache is touched. */
  const stubSnapshot = (feedRows: CbrRow[]) => {
    (service as unknown as { getSnapshot: () => Promise<unknown> }).getSnapshot = async () => ({
      date: '18.09.2026',
      fetchedAt: Date.parse('2026-09-18T09:30:00.000Z'),
      rows: feedRows,
    });
  };

  const rates = async (feedRows = rows) => {
    stubSnapshot(feedRows);
    return (await service.getCbrRates()).rates;
  };

  const byCode = (list: Awaited<ReturnType<typeof rates>>, code: string) =>
    list.find((rate) => rate.code === code);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CurrencyService,
        { provide: PrismaService, useValue: {} },
        { provide: RedisService, useValue: {} },
      ],
    }).compile();
    service = module.get(CurrencyService);
  });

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
    stubSnapshot(rows.filter((row) => row.code !== 'CNY'));

    await expect(service.getCbrRates()).rejects.toThrow(/CNY/);
  });
});
