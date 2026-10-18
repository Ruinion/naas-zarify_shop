import { Test, TestingModule } from '@nestjs/testing';
import { ProductsService } from './products.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { WarehousesService } from '../delivery/warehouses.service';

/**
 * Focused unit tests for the search-filter construction in findAll().
 * Prisma is mocked; each test asserts the `where` clause the service builds,
 * which is the contract the search UX depends on.
 */
describe('ProductsService — search mechanics', () => {
  let service: ProductsService;
  let findMany: jest.Mock;
  let count: jest.Mock;
  let cvFindMany: jest.Mock;

  beforeEach(async () => {
    findMany = jest.fn().mockResolvedValue([]);
    count = jest.fn().mockResolvedValue(0);
    cvFindMany = jest.fn().mockResolvedValue([]);

    const prisma = {
      product: { findMany, count },
      characteristicValue: { findMany: cvFindMany },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: {} },
        { provide: WarehousesService, useValue: { setProductWarehouses: jest.fn(), assertExist: jest.fn() } },
      ],
    }).compile();

    service = module.get(ProductsService);
  });

  /** The `where` object passed to prisma.product.findMany in the last call. */
  function capturedWhere(): Record<string, unknown> {
    expect(findMany).toHaveBeenCalled();
    return findMany.mock.calls[findMany.mock.calls.length - 1][0].where;
  }

  /**
   * Every translated column is searched whatever language was requested, so
   * this clause is the same for a Russian and a Persian session.
   */
  function wordClause(word: string) {
    const like = { contains: word, mode: 'insensitive' };
    const keyword = word.toLowerCase();
    return {
      OR: [
        { name: like },
        { nameEn: like },
        { nameTr: like },
        { nameFa: like },
        { nameEs: like },
        { sku: like },
        { keywords: { has: keyword } },
        { keywordsEn: { has: keyword } },
        { keywordsTr: { has: keyword } },
        { keywordsFa: { has: keyword } },
        { keywordsEs: { has: keyword } },
      ],
    };
  }

  test('no search param builds no search clause', async () => {
    await service.findAll({}, 'ru');
    const where = capturedWhere();
    expect(where.AND).toBeUndefined();
    expect(where.OR).toBeUndefined();
  });

  test('single word matches name, sku, or keyword case-insensitively', async () => {
    await service.findAll({ search: 'Кроссовки' }, 'ru');
    expect(capturedWhere().AND).toEqual([wordClause('Кроссовки')]);
  });

  test('leading and trailing spaces are ignored', async () => {
    await service.findAll({ search: '   Кроссовки   ' }, 'ru');
    expect(capturedWhere().AND).toEqual([wordClause('Кроссовки')]);
  });

  test('a partial word still matches via substring containment', async () => {
    // "Кроссов" must match "Кроссовки (тип B)" — contains, not full-word.
    await service.findAll({ search: 'Кроссов ' }, 'ru');
    expect(capturedWhere().AND).toEqual([wordClause('Кроссов')]);
  });

  test('whitespace-only search is treated as no search at all', async () => {
    await service.findAll({ search: '    ' }, 'ru');
    const where = capturedWhere();
    expect(where.AND).toBeUndefined();
    expect(where.OR).toBeUndefined();
  });

  test('tabs and newlines count as whitespace', async () => {
    await service.findAll({ search: '\t\n ' }, 'ru');
    expect(capturedWhere().AND).toBeUndefined();
  });

  test('multi-word query requires every word, in any order', async () => {
    await service.findAll({ search: 'кроссовки тип' }, 'ru');
    expect(capturedWhere().AND).toEqual([wordClause('кроссовки'), wordClause('тип')]);
  });

  test('runs of inner whitespace do not create empty words', async () => {
    await service.findAll({ search: 'бумага    тип' }, 'ru');
    expect(capturedWhere().AND).toEqual([wordClause('бумага'), wordClause('тип')]);
  });

  test('keyword matching lowercases the word, substring matching keeps it raw', async () => {
    await service.findAll({ search: 'SKU-123' }, 'ru');
    const [clause] = capturedWhere().AND as Array<ReturnType<typeof wordClause>>;
    expect(clause.OR).toContainEqual({ name: { contains: 'SKU-123', mode: 'insensitive' } });
    expect(clause.OR).toContainEqual({ nameFa: { contains: 'SKU-123', mode: 'insensitive' } });
    expect(clause.OR).toContainEqual({ keywords: { has: 'sku-123' } });
    expect(clause.OR).toContainEqual({ keywordsFa: { has: 'sku-123' } });
  });

  test('a Persian session searches the Russian columns too, and vice versa', async () => {
    // A Persian buyer pastes a Russian supplier name; a Russian manager
    // searches while the admin UI is in English. Both have to find the row, so
    // the clause must not be narrowed to the requested language.
    await service.findAll({ search: 'бумага' }, 'fa');
    const faClause = capturedWhere().AND;

    await service.findAll({ search: 'бумага' }, 'ru');

    expect(faClause).toEqual([wordClause('бумага')]);
    expect(faClause).toEqual(capturedWhere().AND);
  });

  test('search clauses survive alongside the characteristics filter', async () => {
    cvFindMany.mockResolvedValue([
      {
        id: 'v1',
        characteristicId: 'c1',
        characteristic: { id: 'c1', type: 'STATIC' },
      },
    ]);

    await service.findAll({ search: 'бумага', characteristicValueIds: ['v1'] }, 'ru');
    const and = capturedWhere().AND as unknown[];
    expect(and).toHaveLength(2);
    expect(and[0]).toEqual(wordClause('бумага'));
    expect(and[1]).toEqual({
      characteristics: { some: { characteristicValueId: { in: ['v1'] } } },
    });
  });

  test('count query uses the same where clause as the list query', async () => {
    await service.findAll({ search: ' бумага ' }, 'ru');
    const countWhere = count.mock.calls[count.mock.calls.length - 1][0].where;
    expect(countWhere).toEqual(capturedWhere());
  });
});
