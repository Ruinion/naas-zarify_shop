import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Decimal } from '@prisma/client/runtime/library';
import { CartService } from './cart.service';
import { PrismaService } from '../prisma/prisma.service';
import { CurrencyService } from '../currency/currency.service';

/**
 * Volume-discount contract: the deepest tier whose minQty <= quantity wins,
 * otherwise the base price. The mobile client mirrors this rule in
 * apps/mobile/src/lib/pricing.ts — keep both test suites in step.
 */
describe('CartService — volume-discount unit price', () => {
  let service: CartService;

  const tiers = [
    { minQty: 40, price: new Decimal('50.40') },
    { minQty: 100, price: new Decimal('44.80') },
    { minQty: 200, price: new Decimal('39.20') },
  ];
  const base = new Decimal('56.00');

  const unitPrice = (quantity: number, tierList = tiers): string =>
    // Private by design; reached through the index signature so the contract
    // is pinned without widening the public surface.
    (service as unknown as {
      calculateUnitPrice: (b: Decimal, t: typeof tiers, q: number) => Decimal;
    })
      .calculateUnitPrice(base, tierList, quantity)
      .toFixed(2);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CartService,
        { provide: PrismaService, useValue: {} },
        { provide: CurrencyService, useValue: {} },
      ],
    }).compile();
    service = module.get(CartService);
  });

  test('base price below the first tier', () => {
    expect(unitPrice(1)).toBe('56.00');
    expect(unitPrice(39)).toBe('56.00');
  });

  test('tier applies exactly at its minQty', () => {
    expect(unitPrice(40)).toBe('50.40');
    expect(unitPrice(100)).toBe('44.80');
    expect(unitPrice(200)).toBe('39.20');
  });

  test('between tiers the lower tier still applies', () => {
    expect(unitPrice(99)).toBe('50.40');
    expect(unitPrice(199)).toBe('44.80');
  });

  test('above the last tier the deepest tier applies', () => {
    expect(unitPrice(9999)).toBe('39.20');
  });

  test('no tiers means base price for any quantity', () => {
    expect(unitPrice(500, [])).toBe('56.00');
  });
});

// ─── Lots and roubles ───

interface Row {
  [key: string]: unknown;
}

/** A product row as getCart's include returns it (no tiers, no media). */
const productRow = (overrides: Row = {}): Row => ({
  id: 'p1',
  name: 'Футболка',
  nameEn: null,
  nameTr: null,
  nameFa: null,
  sku: 'NZ-1',
  basePrice: new Decimal('100.00'),
  minOrderQty: 12,
  stock: 0,
  status: 'ACTIVE',
  isActive: true,
  weightKg: new Decimal('0.300'),
  volumeM3: null,
  media: [],
  priceTiers: [],
  subSubcategory: null,
  _count: { variants: 0, variantAxes: 0 },
  ratingBase: new Decimal('4.80'),
  ratingSum: 0,
  ratingCount: 0,
  ...overrides,
});

/** A variant row of p1; `minOrderQtyOverride` null = the product's lot. */
const variantRow = (minOrderQtyOverride: number | null): Row => ({
  id: 'v1',
  productId: 'p1',
  sku: 'NZ-1-RED',
  status: 'ACTIVE',
  priceOverride: null,
  weightKgOverride: null,
  volumeM3Override: null,
  minOrderQtyOverride,
  thumbnailUrl: null,
  sortOrder: 0,
  values: [],
});

/** The slice of Prisma the cart uses, in memory. */
function fakePrisma() {
  const products = new Map<string, Row>();
  const variants = new Map<string, Row>();
  let lines: Row[] = [];
  let sequence = 0;
  // getCart's include nests the parent product under the variant.
  const variantWithProduct = (id: unknown) => {
    const variant = id ? variants.get(id as string) : undefined;
    return variant ? { ...variant, product: products.get(variant.productId as string) } : null;
  };
  return {
    products,
    variants,
    lines: () => lines,
    seedLine: (line: Row) => {
      lines = [...lines, { id: `line-${++sequence}`, createdAt: new Date(), ...line }];
    },
    product: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => products.get(where.id) ?? null),
    },
    productVariant: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => variants.get(where.id) ?? null),
    },
    cartItem: {
      findMany: jest.fn(async ({ where }: { where: { userId: string } }) =>
        lines
          .filter((l) => l.userId === where.userId)
          .map((l) => ({
            ...l,
            product: products.get(l.productId as string),
            variant: variantWithProduct(l.variantId),
          })),
      ),
      findFirst: jest.fn(async ({ where }: { where: Row }) =>
        lines.find(
          (l) => l.userId === where.userId && l.productId === where.productId && l.variantId === where.variantId,
        ) ?? null,
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const line = lines.find((l) => l.id === where.id);
        if (!line) return null;
        return {
          ...line,
          product: products.get(line.productId as string),
          variant: variantWithProduct(line.variantId),
        };
      }),
      create: jest.fn(async ({ data }: { data: Row }) => {
        const row = { id: `line-${++sequence}`, createdAt: new Date(), ...data };
        lines = [...lines, row];
        return row;
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Row }) => {
        lines = lines.map((l) => (l.id === where.id ? { ...l, ...data } : l));
        return lines.find((l) => l.id === where.id);
      }),
    },
  };
}

describe('CartService — whole lots of the minimum order quantity', () => {
  let db: ReturnType<typeof fakePrisma>;
  let currency: { rateToRub: jest.Mock };
  let service: CartService;
  const buyer = 'buyer-1';

  beforeEach(() => {
    db = fakePrisma();
    currency = { rateToRub: jest.fn().mockResolvedValue(11.0763) };
    service = new CartService(db as unknown as PrismaService, currency as unknown as CurrencyService);
    db.products.set('p1', productRow());
  });

  const quantities = () => db.lines().map((l) => l.quantity);

  describe('adding', () => {
    test.each([12, 24, 36])('accepts %p with a lot of 12', async (quantity) => {
      await service.addItem(buyer, { productId: 'p1', quantity }, 'ru');

      expect(quantities()).toEqual([quantity]);
    });

    test.each([13, 30, 6])('refuses %p with a lot of 12, saying which quantities are possible', async (quantity) => {
      const attempt = service.addItem(buyer, { productId: 'p1', quantity }, 'ru');

      await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.addItem(buyer, { productId: 'p1', quantity }, 'ru')).rejects.toThrow(
        /multiple of 12.*12, 24, 36/,
      );
      expect(db.lines()).toEqual([]);
    });

    test('the refusal carries a code and the lot, for the clients to word it', async () => {
      const error = await service.addItem(buyer, { productId: 'p1', quantity: 13 }, 'ru').catch((e) => e);

      expect((error as BadRequestException).getResponse()).toMatchObject({ code: 'NOT_WHOLE_LOTS', lot: 12 });
    });

    test('adding to an existing line keeps it in whole lots', async () => {
      db.seedLine({ userId: buyer, productId: 'p1', variantId: null, quantity: 24 });

      await service.addItem(buyer, { productId: 'p1', quantity: 12 }, 'ru');

      expect(quantities()).toEqual([36]);
    });

    test('an older line that is not whole lots is first rounded to the nearest lot', async () => {
      db.seedLine({ userId: buyer, productId: 'p1', variantId: null, quantity: 13 });

      await service.addItem(buyer, { productId: 'p1', quantity: 12 }, 'ru');

      expect(quantities()).toEqual([24]);
    });

    test("a variant sells in its own lot when it has one", async () => {
      db.products.set('p1', productRow({ _count: { variants: 1, variantAxes: 1 } }));
      db.variants.set('v1', variantRow(5));

      await service.addItem(buyer, { productId: 'p1', variantId: 'v1', quantity: 10 }, 'ru');
      await expect(
        service.addItem(buyer, { productId: 'p1', variantId: 'v1', quantity: 12 }, 'ru'),
      ).rejects.toThrow(/multiple of 5/);

      expect(quantities()).toEqual([10]);
    });

    test("a variant without its own minimum sells in the product's lot", async () => {
      db.products.set('p1', productRow({ _count: { variants: 1, variantAxes: 1 } }));
      db.variants.set('v1', variantRow(null));

      await expect(
        service.addItem(buyer, { productId: 'p1', variantId: 'v1', quantity: 18 }, 'ru'),
      ).rejects.toThrow(/multiple of 12/);
    });
  });

  describe('changing a quantity', () => {
    beforeEach(() => db.seedLine({ userId: buyer, productId: 'p1', variantId: null, quantity: 12 }));

    test('accepts another whole number of lots', async () => {
      await service.updateItem(buyer, 'line-1', { quantity: 48 }, 'ru');

      expect(quantities()).toEqual([48]);
    });

    test('refuses a quantity between lots and keeps the line as it was', async () => {
      await expect(service.updateItem(buyer, 'line-1', { quantity: 30 }, 'ru')).rejects.toThrow(
        /multiple of 12/,
      );

      expect(quantities()).toEqual([12]);
    });

    test("checks a variant line against the variant's own lot", async () => {
      db.variants.set('v1', variantRow(5));
      db.seedLine({ userId: buyer, productId: 'p1', variantId: 'v1', quantity: 5 });

      await service.updateItem(buyer, 'line-2', { quantity: 15 }, 'ru');

      expect(quantities()).toEqual([12, 15]);
    });
  });

  describe('the cart in roubles', () => {
    test('lines stay in yuan; the settlement converts them as the order will', async () => {
      db.seedLine({ userId: buyer, productId: 'p1', variantId: null, quantity: 12 });

      const cart = await service.getCart(buyer, 'ru');

      expect(cart.items[0]).toMatchObject({ unitPrice: 100, total: 1200 });
      expect(cart.subtotal).toBe(1200);
      expect(cart.settlement).toEqual({ currency: 'RUB', rate: 11.0763, subtotal: 13291.56 });
    });

    test('without a yuan rate the cart still loads, with no settlement', async () => {
      db.seedLine({ userId: buyer, productId: 'p1', variantId: null, quantity: 12 });
      currency.rateToRub.mockRejectedValue(new ServiceUnavailableException('no rate'));

      const cart = await service.getCart(buyer, 'ru');

      expect(cart.subtotal).toBe(1200);
      expect(cart.settlement).toBeNull();
    });

    test('an empty cart settles to zero', async () => {
      const cart = await service.getCart(buyer, 'ru');

      expect(cart.settlement).toEqual({ currency: 'RUB', rate: 11.0763, subtotal: 0 });
    });
  });
});
