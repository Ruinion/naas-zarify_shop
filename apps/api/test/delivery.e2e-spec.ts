import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import * as request from 'supertest';
import type { PrismaService as PrismaServiceType } from '../src/modules/prisma/prisma.service';

/**
 * Warehouses × zones × transport against a real PostgreSQL: the admin
 * endpoints, the partial unique indexes, product assignment, the buyer quote
 * and order creation storing the same price.
 *
 * Needs the isolated test stack with migrations applied (see payments.e2e-spec.ts).
 */

const ENV_DEFAULTS: Record<string, string> = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://zarify_test:test_secret@localhost:5433/zarify_test_db?schema=public',
  REDIS_URL: 'redis://localhost:6380',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_ACCESS_KEY: 'minioadmin',
  S3_SECRET_KEY: 'minioadmin',
  S3_BUCKET: 'zarify-media',
  JWT_ACCESS_SECRET: 'e2e-access-secret-0123456789',
  JWT_REFRESH_SECRET: 'e2e-refresh-secret-0123456789',
};

const RUN = Date.now().toString(36);

describe('Delivery: warehouses × zones × transport (e2e, real database)', () => {
  let app: INestApplication;
  let prisma: PrismaServiceType;
  let buyerToken: string;
  let managerToken: string;
  let buyerId: string;
  const userIds: string[] = [];
  const ids: { warehouses: string[]; zones: string[]; products: string[]; category?: string } = {
    warehouses: [], zones: [], products: [],
  };

  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    for (const [key, value] of Object.entries(ENV_DEFAULTS)) process.env[key] ??= value;
    const { AppModule } = await import('../src/app.module');
    const { PrismaService } = await import('../src/modules/prisma/prisma.service');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    // The test owns the delivery tables: they are global config, not per-user rows.
    await prisma.deliveryRate.deleteMany();
    await prisma.deliveryZone.deleteMany();
    await prisma.warehouse.deleteMany();

    const sign = (u: { id: string; email: string; role: string }) =>
      jwt.sign({ sub: u.id, email: u.email, role: u.role }, process.env.JWT_ACCESS_SECRET!, { expiresIn: '15m' });
    const buyer = await prisma.user.create({ data: { email: `dl-buyer-${RUN}@e2e.test`, password: 'x', role: 'BUYER' } });
    const manager = await prisma.user.create({ data: { email: `dl-manager-${RUN}@e2e.test`, password: 'x', role: 'MANAGER' } });
    userIds.push(buyer.id, manager.id);
    buyerId = buyer.id;
    buyerToken = sign(buyer);
    managerToken = sign(manager);

    const category = await prisma.category.create({
      data: {
        name: `E2E ${RUN}`,
        subcategories: { create: { name: 'Sub', subSubcategories: { create: { name: 'Type' } } } },
      },
      include: { subcategories: { include: { subSubcategories: true } } },
    });
    ids.category = category.id;
    const typeId = category.subcategories[0].subSubcategories[0].id;
    for (const [sku, weightKg, volumeM3] of [[`DL-A-${RUN}`, 1, 0.001], [`DL-B-${RUN}`, 2, 0.002]] as const) {
      const p = await prisma.product.create({
        data: { subSubcategoryId: typeId, name: sku, sku, minOrderQty: 1, basePrice: 100, weightKg, volumeM3, keywords: [] },
      });
      ids.products.push(p.id);
    }
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.order.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.cartItem.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.address.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.product.deleteMany({ where: { id: { in: ids.products } } });
      if (ids.category) await prisma.category.delete({ where: { id: ids.category } });
      await prisma.deliveryRate.deleteMany();
      await prisma.deliveryZone.deleteMany();
      await prisma.warehouse.deleteMany();
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await app?.close();
  });

  test('buyers cannot manage warehouses', async () => {
    await http().post('/warehouses').set(bearer(buyerToken)).send({ name: 'X', country: 'CN', city: 'X' }).expect(403);
  });

  test('the first warehouse becomes the default; making another default moves the flag', async () => {
    const gz = await http().post('/warehouses').set(bearer(managerToken))
      .send({ name: 'Гуанчжоу', country: 'CN', city: 'Guangzhou' }).expect(201);
    const ist = await http().post('/warehouses').set(bearer(managerToken))
      .send({ name: 'Стамбул', country: 'TR', city: 'Istanbul', sortOrder: 1 }).expect(201);
    ids.warehouses.push(gz.body.id, ist.body.id);
    expect([gz.body.isDefault, ist.body.isDefault]).toEqual([true, false]);

    await http().patch(`/warehouses/${ist.body.id}`).set(bearer(managerToken)).send({ isDefault: true }).expect(200);
    await http().patch(`/warehouses/${gz.body.id}`).set(bearer(managerToken)).send({ isDefault: true }).expect(200);
    const list = await http().get('/warehouses').set(bearer(managerToken)).expect(200);
    expect(list.body.filter((w: { isDefault: boolean }) => w.isDefault).map((w: { id: string }) => w.id)).toEqual([gz.body.id]);

    // Switching the default off (or deactivating it) would leave unassigned
    // products nowhere to ship from.
    await http().patch(`/warehouses/${gz.body.id}`).set(bearer(managerToken)).send({ isDefault: false }).expect(400);
    await http().patch(`/warehouses/${gz.body.id}`).set(bearer(managerToken)).send({ isActive: false }).expect(400);
  });

  test('zones: one rest-of-country zone per country, cities de-duplicated', async () => {
    const msk = await http().post('/delivery/zones').set(bearer(managerToken))
      .send({ country: 'RU', name: 'Москва и МО', cities: ['Москва', ' москва ', 'Химки'] }).expect(201);
    const rest = await http().post('/delivery/zones').set(bearer(managerToken))
      .send({ country: 'RU', name: 'Вся Россия', isFallback: true, sortOrder: 9 }).expect(201);
    ids.zones.push(msk.body.id, rest.body.id);
    expect(msk.body.cities).toEqual(['Москва', 'Химки']);

    await http().post('/delivery/zones').set(bearer(managerToken))
      .send({ country: 'RU', name: 'Ещё одна', isFallback: true }).expect(400);
  });

  test('rates upsert per lane and reject unknown warehouses', async () => {
    const [gz, ist] = ids.warehouses;
    const [msk, rest] = ids.zones;
    await http().put('/delivery/rates/bulk').set(bearer(managerToken)).send({
      rates: [
        { warehouseId: gz, zoneId: msk, deliveryType: 'TRUCK', ratePerKg: 50, ratePerM3: 3000, fixedFee: 1000, transitDaysMin: 10, transitDaysMax: 20 },
        { warehouseId: gz, zoneId: rest, deliveryType: 'TRUCK', ratePerKg: 80, ratePerM3: 3000, fixedFee: 2000 },
        { warehouseId: ist, zoneId: msk, deliveryType: 'TRUCK', ratePerKg: 30, ratePerM3: 3000, fixedFee: 500, minCharge: 1500, transitDaysMin: 5, transitDaysMax: 9 },
        { warehouseId: gz, zoneId: msk, deliveryType: 'AIR', ratePerKg: 150, ratePerM3: 10000, fixedFee: 0 },
      ],
    }).expect(200);
    // Same lane again: replaced, not duplicated.
    await http().put('/delivery/rates').set(bearer(managerToken))
      .send({ warehouseId: gz, zoneId: msk, deliveryType: 'TRUCK', ratePerKg: 50, ratePerM3: 3000, fixedFee: 1000, transitDaysMin: 10, transitDaysMax: 20 })
      .expect(200);
    const rates = await http().get('/delivery/rates').set(bearer(managerToken)).expect(200);
    expect(rates.body).toHaveLength(4);

    await http().put('/delivery/rates').set(bearer(managerToken))
      .send({ warehouseId: 'nope', zoneId: msk, deliveryType: 'TRUCK', ratePerKg: 1, ratePerM3: 1 })
      .expect(400);
  });

  test('a product is assigned to a warehouse through the product endpoint', async () => {
    const res = await http().patch(`/products/${ids.products[1]}`).set(bearer(managerToken))
      .send({ warehouseIds: [ids.warehouses[1]] }).expect(200);
    expect(res.body.warehouseIds).toEqual([ids.warehouses[1]]);
  });

  test('the quote splits the cart per warehouse and the order stores the same price', async () => {
    const address = await prisma.address.create({ data: { userId: buyerId, country: 'RU', city: 'г. Москва' } });
    await prisma.cartItem.createMany({
      data: [
        { userId: buyerId, productId: ids.products[0], quantity: 10 }, // 10 kg from Guangzhou (default)
        { userId: buyerId, productId: ids.products[1], quantity: 10 }, // 20 kg from Istanbul
      ],
    });

    const quote = await http().post('/delivery/quote').set(bearer(buyerToken)).send({ addressId: address.id }).expect(201);
    expect(quote.body.zone.name).toBe('Москва и МО');
    const truck = quote.body.options.find((o: { deliveryType: string }) => o.deliveryType === 'TRUCK');
    // Guangzhou: 10 kg × 50 + 1000 = 1500. Istanbul: 20 kg × 30 = 600 < min 1500 → 1500 + 500 = 2000.
    expect(truck.shipments.map((s: { warehouseName: string; cost: number }) => [s.warehouseName, s.cost]))
      .toEqual([['Гуанчжоу', 1500], ['Стамбул', 2000]]);
    expect(truck.cost).toBe(3500);
    expect([truck.transitDaysMin, truck.transitDaysMax]).toEqual([10, 20]);
    // Istanbul has no AIR lane to Moscow.
    const air = quote.body.options.find((o: { deliveryType: string }) => o.deliveryType === 'AIR');
    expect(air).toEqual(expect.objectContaining({ available: false, unavailableReason: 'NO_RATE' }));

    // Placing an order converts the yuan catalog prices to roubles; a manual
    // rate keeps that from depending on the Central Bank answering the test.
    await prisma.currencyRateOverride.upsert({
      where: { code: 'CNY' },
      create: { code: 'CNY', rateToRub: 12 },
      update: { rateToRub: 12 },
    });
    await http().post('/orders').set(bearer(buyerToken)).send({ addressId: address.id, deliveryType: 'AIR' }).expect(400);
    const order = await http().post('/orders').set(bearer(buyerToken)).send({ addressId: address.id, deliveryType: 'TRUCK' }).expect(201);
    await prisma.currencyRateOverride.deleteMany({ where: { code: 'CNY' } });
    expect(order.body.deliveryCost).toBe(3500);
    // 2 products × 10 pcs × 100 ¥ × 12 ₽/¥
    expect(order.body.subtotal).toBe(24000);
    expect(order.body.catalogRate).toBe(12);
    expect(order.body.deliveryBreakdown).toEqual(expect.objectContaining({ zoneName: 'Москва и МО', deliveryType: 'TRUCK' }));
    expect(order.body.deliveryBreakdown.shipments).toHaveLength(2);
  });

  test('an unlisted city falls back to the rest-of-country zone', async () => {
    const address = await prisma.address.create({ data: { userId: buyerId, country: 'RU', city: 'Тюмень' } });
    await prisma.cartItem.create({ data: { userId: buyerId, productId: ids.products[0], quantity: 10 } });

    const quote = await http().post('/delivery/quote').set(bearer(buyerToken)).send({ addressId: address.id }).expect(201);
    expect(quote.body.zone.name).toBe('Вся Россия');
    const truck = quote.body.options.find((o: { deliveryType: string }) => o.deliveryType === 'TRUCK');
    expect(truck.cost).toBe(2800); // 10 kg × 80 + 2000
  });

  test("another buyer's address cannot be quoted", async () => {
    const other = await prisma.address.create({ data: { userId: userIds[1], country: 'RU', city: 'Москва' } });
    await http().post('/delivery/quote').set(bearer(buyerToken)).send({ addressId: other.id }).expect(404);
  });

  test('the legacy tariff list serves the default warehouse to rest-of-country zones', async () => {
    const res = await http().get('/delivery/tariffs').set(bearer(buyerToken)).expect(200);
    expect(res.body).toEqual([expect.objectContaining({ country: 'RU', deliveryType: 'TRUCK', ratePerKg: 80, fixedFee: 2000 })]);
    const calc = await http().post('/delivery/calculate').set(bearer(buyerToken))
      .send({ country: 'RU', deliveryType: 'TRUCK', totalWeightKg: 10, totalVolumeM3: 0.01, city: 'Москва' })
      .expect(201);
    expect(calc.body.cost).toBe(1500);
  });

  test('deleting the default warehouse hands the flag to the next one', async () => {
    const [gz, ist] = ids.warehouses;
    await http().delete(`/warehouses/${gz}`).set(bearer(managerToken)).expect(200);
    const list = await http().get('/warehouses').set(bearer(managerToken)).expect(200);
    expect(list.body).toEqual([expect.objectContaining({ id: ist, isDefault: true })]);
  });
});
