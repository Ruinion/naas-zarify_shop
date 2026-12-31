import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import * as request from 'supertest';
import type { PrismaService as PrismaServiceType } from '../src/modules/prisma/prisma.service';

/**
 * Payments against a real PostgreSQL — the parts the in-memory unit tests
 * cannot prove: the migration's reference rows, Prisma's Decimal filters, and
 * the row lock serialising concurrent settlements.
 *
 * Needs the isolated test stack with migrations applied (README → e2e):
 *   docker compose -p zarify-test -f docker-compose.test.yml up -d --wait
 *   DATABASE_URL=postgresql://zarify_test:test_secret@localhost:5433/zarify_test_db \
 *     npx prisma migrate deploy
 *   npm run test:e2e -w apps/api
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
  PAYMENTS_TEST_PROVIDER_ENABLED: 'true',
  PAYMENTS_TEST_SIGNING_SECRET: 'e2e-test-checkout-signing-secret-0123456789',
  API_PUBLIC_URL: 'http://localhost:3000',
  PAYMENT_RETURN_URL_PREFIXES: 'zarify://',
};

const RETURN_URL = 'zarify://orders/e2e/pay';
const RUN = Date.now().toString(36);

describe('Payments (e2e, real database)', () => {
  let app: INestApplication;
  let prisma: PrismaServiceType;
  let buyerToken: string;
  let managerToken: string;
  const createdUserIds: string[] = [];

  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    for (const [key, value] of Object.entries(ENV_DEFAULTS)) {
      process.env[key] ??= value;
    }
    // Imported only now so ConfigModule.forRoot sees the variables above.
    const { AppModule } = await import('../src/app.module');
    const { PrismaService } = await import('../src/modules/prisma/prisma.service');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    const sign = (user: { id: string; email: string; role: string }) =>
      jwt.sign({ sub: user.id, email: user.email, role: user.role }, process.env.JWT_ACCESS_SECRET!, {
        expiresIn: '15m',
      });
    const buyer = await prisma.user.create({
      data: { email: `buyer-${RUN}@e2e.test`, password: 'x', role: 'BUYER' },
    });
    // A manager only sees orders delivered to its countries; newOrder() delivers to RU.
    const manager = await prisma.user.create({
      data: {
        email: `manager-${RUN}@e2e.test`,
        password: 'x',
        role: 'MANAGER',
        managedCountries: ['RU'],
      },
    });
    createdUserIds.push(buyer.id, manager.id);
    buyerToken = sign(buyer);
    managerToken = sign(manager);
  });

  afterAll(async () => {
    if (prisma) {
      const orders = await prisma.order.findMany({
        where: { userId: { in: createdUserIds } },
        select: { id: true },
      });
      const orderIds = orders.map((o) => o.id);
      await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await app?.close();
  });

  let orderSeq = 0;
  const newOrder = async () =>
    prisma.order.create({
      data: {
        orderNumber: `E2E-${RUN}-${++orderSeq}`,
        userId: createdUserIds[0],
        country: 'RU',
        deliveryType: 'TRUCK',
        subtotal: '9500.00',
        deliveryCost: '500.00',
        total: '10000.00',
        depositPercent: '5',
        depositAmount: '500.00',
      },
    });

  /** Starts a TEST payment and returns its id plus the signed checkout link. */
  const startTestPayment = async (orderId: string) => {
    const res = await http()
      .post(`/orders/${orderId}/payments`)
      .set(bearer(buyerToken))
      .send({ methodCode: 'test', returnUrl: RETURN_URL })
      .expect(201);
    return {
      id: res.body.payment.id as string,
      sig: new URL(res.body.action.url).searchParams.get('sig') as string,
    };
  };

  const completeTestPayment = (paymentId: string, sig: string) =>
    http()
      .post(`/payments/test-checkout/${paymentId}/complete`)
      .type('form')
      .send({ sig, outcome: 'pay' });

  test('the migration installed the reference rows', async () => {
    const methods = await prisma.paymentMethod.findMany({ select: { code: true } });
    const settings = await prisma.paymentSettings.findUnique({ where: { id: 1 } });

    expect(methods.map((m) => m.code)).toEqual(
      expect.arrayContaining(['yookassa', 'bank_transfer', 'test']),
    );
    expect(Number(settings?.depositPercent)).toBe(5);
  });

  test('deposit → manager confirmation → balance ends with a paid order', async () => {
    const order = await newOrder();

    const methods = await http()
      .get(`/orders/${order.id}/payment-methods`)
      .set(bearer(buyerToken))
      .expect(200);
    expect(methods.body.map((m: { code: string }) => m.code)).toContain('test');

    const deposit = await startTestPayment(order.id);
    await completeTestPayment(deposit.id, deposit.sig).expect(303);

    const confirmed = await http()
      .post(`/orders/${order.id}/confirm`)
      .set(bearer(managerToken))
      .send({ priceAdjustment: -1000, adjustmentNote: 'Скидка за объём' })
      .expect(200);
    expect(confirmed.body.status).toBe('CONFIRMED');
    expect(confirmed.body.payment).toEqual(
      expect.objectContaining({ stage: 'AWAITING_BALANCE', finalTotal: 9000, amountDue: 8500 }),
    );

    const balance = await startTestPayment(order.id);
    await completeTestPayment(balance.id, balance.sig).expect(303);

    const final = await http().get(`/orders/${order.id}`).set(bearer(buyerToken)).expect(200);
    expect(final.body).toEqual(
      expect.objectContaining({ status: 'PAID', paymentStatus: 'PAID', paymentStage: 'PAID' }),
    );
    expect(final.body.payment.paidAmount).toBe(9000);
    expect(final.body.payment.payments).toHaveLength(2);
  });

  test('pressing pay twice reuses the pending attempt (Decimal amount filter)', async () => {
    const order = await newOrder();

    const first = await startTestPayment(order.id);
    const second = await startTestPayment(order.id);

    expect(second.id).toBe(first.id);
  });

  test('concurrent completions of one payment count the money once (row lock)', async () => {
    const order = await newOrder();
    const payment = await startTestPayment(order.id);

    await Promise.all(
      Array.from({ length: 5 }, () => completeTestPayment(payment.id, payment.sig)),
    );

    const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(row.paidAmount.toFixed(2)).toBe('500.00');
    expect(row.paymentStatus).toBe('PARTIAL');
  });

  test('the manual payment-status toggle is gone from the status endpoint', async () => {
    const order = await newOrder();

    await http()
      .patch(`/orders/${order.id}/status`)
      .set(bearer(managerToken))
      .send({ status: 'PAID' })
      .expect(400);
  });
});
