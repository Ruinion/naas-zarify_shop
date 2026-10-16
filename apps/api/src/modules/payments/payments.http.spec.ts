import {
  CanActivate,
  ExecutionContext,
  Global,
  INestApplication,
  Injectable,
  Module,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PaymentsModule } from './payments.module';
import { FakePrisma } from './testing/fake-prisma';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RolesGuard } from '../auth/guards/roles.guard';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';

/**
 * The payments HTTP surface over the real Nest wiring — routing, the global
 * ValidationPipe (configured as in main.ts), @Public and the real RolesGuard —
 * with the database swapped for the in-memory fake. The caller identity comes
 * from an `x-test-user` header instead of a JWT.
 */

const db = new FakePrisma();

const redis = { checkRateLimit: jest.fn().mockResolvedValue({ allowed: true, remaining: 9, retryAfter: 0 }) };

@Global()
@Module({
  providers: [
    { provide: PrismaService, useValue: db },
    { provide: RedisService, useValue: redis },
  ],
  exports: [PrismaService, RedisService],
})
class FakeDatabaseModule {}

@Injectable()
class HeaderAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;
    const req = ctx.switchToHttp().getRequest();
    const raw = req.headers['x-test-user'];
    if (!raw) throw new UnauthorizedException();
    req.user = JSON.parse(raw);
    return true;
  }
}

const SECRET = 'http-spec-signing-secret-that-is-long-enough';
const RETURN_URL = 'zarify://orders/x/pay';

describe('Payments HTTP API', () => {
  let app: INestApplication;
  let buyer: string;
  let otherBuyer: string;
  let manager: string;
  let owner: string;
  let buyerId: string;

  const as = (user: string) => ({ 'x-test-user': user });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              PAYMENTS_TEST_PROVIDER_ENABLED: 'true',
              PAYMENTS_TEST_SIGNING_SECRET: SECRET,
              API_PUBLIC_URL: 'https://api.example.com',
              PAYMENT_RETURN_URL_PREFIXES: 'zarify://,https://shop.example.com/',
            }),
          ],
        }),
        FakeDatabaseModule,
        PaymentsModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: HeaderAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    })
      .overrideProvider(NotificationsService)
      .useValue({ create: jest.fn().mockResolvedValue(undefined) })
      .compile();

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

    buyerId = db.addUser().id;
    buyer = JSON.stringify({ sub: buyerId, email: 'b@x', role: 'BUYER' });
    otherBuyer = JSON.stringify({ sub: db.addUser().id, email: 'o@x', role: 'BUYER' });
    const managerRow = db.addUser({ role: 'MANAGER', managedCountries: ['RU', 'BY', 'TR'], isBlocked: false });
    manager = JSON.stringify({ sub: managerRow.id, email: 'm@x', role: 'MANAGER' });
    owner = JSON.stringify({ sub: db.addUser({ role: 'OWNER' }).id, email: 'w@x', role: 'OWNER' });
    db.addMethod({ code: 'test', provider: 'TEST', sortOrder: 90 });
    db.addMethod({
      code: 'bank_transfer',
      provider: 'BANK_TRANSFER',
      sortOrder: 20,
      settings: {
        recipient: 'ООО «Зарифай»',
        inn: '7701234567',
        bankName: 'ПАО Сбербанк',
        account: '40702810938000012345',
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('GET /orders/:id/payment-methods', () => {
    test('lists the methods for the buyer in the requested language', async () => {
      const order = db.addOrder({ userId: buyerId });

      const res = await http()
        .get(`/orders/${order.id}/payment-methods`)
        .set(as(buyer))
        .set('Accept-Language', 'en')
        .expect(200);

      expect(res.body.map((m: { code: string }) => m.code)).toEqual(['bank_transfer', 'test']);
      expect(res.body[1]).toEqual(expect.objectContaining({ name: 'Test payment', flow: 'redirect' }));
      expect(res.headers.vary).toContain('Accept-Language');
    });

    test("is 404 for another buyer's order", async () => {
      const order = db.addOrder({ userId: buyerId });

      await http().get(`/orders/${order.id}/payment-methods`).set(as(otherBuyer)).expect(404);
    });

    test('needs a signed-in caller', async () => {
      const order = db.addOrder({ userId: buyerId });

      await http().get(`/orders/${order.id}/payment-methods`).expect(401);
    });
  });

  describe('POST /orders/:id/payments', () => {
    test('rejects fields the API does not know, such as a client-chosen amount', async () => {
      const order = db.addOrder({ userId: buyerId });

      await http()
        .post(`/orders/${order.id}/payments`)
        .set(as(buyer))
        .send({ methodCode: 'test', returnUrl: RETURN_URL, amount: 1 })
        .expect(400);
    });

    test('is for buyers only', async () => {
      const order = db.addOrder({ userId: buyerId });

      await http()
        .post(`/orders/${order.id}/payments`)
        .set(as(manager))
        .send({ methodCode: 'test', returnUrl: RETURN_URL })
        .expect(403);
    });
  });

  test('a buyer pays the deposit through the test hosted checkout end to end', async () => {
    const order = db.addOrder({ userId: buyerId });

    const created = await http()
      .post(`/orders/${order.id}/payments`)
      .set(as(buyer))
      .send({ methodCode: 'test', returnUrl: RETURN_URL })
      .expect(201);
    const { payment, action } = created.body;
    expect(action.type).toBe('redirect');
    expect(action.url).toMatch(/^https:\/\/api\.example\.com\/payments\/test-checkout\//);

    const checkoutPath = action.url.replace('https://api.example.com', '');
    const sig = new URL(action.url).searchParams.get('sig');
    const page = await http().get(checkoutPath).expect(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.text).toContain(order.orderNumber);

    const done = await http()
      .post(`/payments/test-checkout/${payment.id}/complete`)
      .type('form')
      .send({ sig, outcome: 'pay' })
      .expect(303);
    expect(done.headers.location).toBe(`${RETURN_URL}?paymentId=${payment.id}`);

    const polled = await http()
      .get(`/orders/${order.id}/payments/${payment.id}`)
      .set(as(buyer))
      .expect(200);
    expect(polled.body).toEqual(expect.objectContaining({ status: 'SUCCEEDED', amount: 500 }));
    expect(db.findOrder(order.id).paidAmount.toFixed(2)).toBe('500.00');
  });

  test('the test checkout is 404 without a valid signature', async () => {
    const order = db.addOrder({ userId: buyerId });
    const created = await http()
      .post(`/orders/${order.id}/payments`)
      .set(as(buyer))
      .send({ methodCode: 'test', returnUrl: RETURN_URL })
      .expect(201);

    await http().get(`/payments/test-checkout/${created.body.payment.id}?sig=${'0'.repeat(64)}`).expect(404);
    await http()
      .post(`/payments/test-checkout/${created.body.payment.id}/complete`)
      .type('form')
      .send({ sig: '0'.repeat(64), outcome: 'pay' })
      .expect(404);
  });

  test('the old public mock payment callback is gone', async () => {
    await http().post('/payments/mock-callback').send({ orderNumber: 'ZS-1', success: true }).expect(404);
  });

  describe('manager money actions', () => {
    test('a manager records a bank transfer and gets the updated order back', async () => {
      const order = db.addOrder({ userId: buyerId });

      const res = await http()
        .post(`/orders/${order.id}/payments/manual`)
        .set(as(manager))
        .send({ amount: 500, reference: 'п/п № 5' })
        .expect(201);

      expect(res.body.payment).toEqual(
        expect.objectContaining({ stage: 'AWAITING_CONFIRMATION', paidAmount: 500 }),
      );
    });

    test('a buyer cannot record money', async () => {
      const order = db.addOrder({ userId: buyerId });

      await http()
        .post(`/orders/${order.id}/payments/manual`)
        .set(as(buyer))
        .send({ amount: 500, reference: 'x' })
        .expect(403);
    });

    test('a manual record needs a positive amount and a reference', async () => {
      const order = db.addOrder({ userId: buyerId });

      await http()
        .post(`/orders/${order.id}/payments/manual`)
        .set(as(manager))
        .send({ amount: -5 })
        .expect(400);
    });

    test('a manager marks a pending bank transfer as received', async () => {
      const order = db.addOrder({ userId: buyerId });
      const created = await http()
        .post(`/orders/${order.id}/payments`)
        .set(as(buyer))
        .send({ methodCode: 'bank_transfer' })
        .expect(201);
      expect(created.body.action.type).toBe('bank_transfer');

      const res = await http()
        .post(`/payments/${created.body.payment.id}/mark-received`)
        .set(as(manager))
        .send({ reference: 'п/п № 9' })
        .expect(200);

      expect(res.body.payment.paidAmount).toBe(500);
    });

    test('a manager cancels a pending bank transfer', async () => {
      const order = db.addOrder({ userId: buyerId });
      const created = await http()
        .post(`/orders/${order.id}/payments`)
        .set(as(buyer))
        .send({ methodCode: 'bank_transfer' })
        .expect(201);

      await http().post(`/payments/${created.body.payment.id}/cancel`).set(as(manager)).expect(200);

      expect(db.findPayment(created.body.payment.id).status).toBe('CANCELED');
    });
  });

  describe('owner settings', () => {
    test('managers can read the method catalog but only the owner can change it', async () => {
      const list = await http().get('/payment-methods').set(as(manager)).expect(200);
      const testMethod = list.body.find((m: { code: string }) => m.code === 'test');

      await http()
        .patch(`/payment-methods/${testMethod.id}`)
        .set(as(manager))
        .send({ sortOrder: 5 })
        .expect(403);
      const res = await http()
        .patch(`/payment-methods/${testMethod.id}`)
        .set(as(owner))
        .send({ sortOrder: 5 })
        .expect(200);

      expect(res.body.sortOrder).toBe(5);
    });

    test('the owner adds a bank account for another region', async () => {
      const res = await http()
        .post('/payment-methods')
        .set(as(owner))
        .send({ code: 'bank_transfer_tr', provider: 'BANK_TRANSFER', name: 'Перевод (Турция)', countries: ['TR'] })
        .expect(201);

      expect(res.body).toEqual(expect.objectContaining({ code: 'bank_transfer_tr', isEnabled: false }));
    });

    test('a method code must be a slug', async () => {
      await http()
        .post('/payment-methods')
        .set(as(owner))
        .send({ code: 'Bad Code!', provider: 'BANK_TRANSFER', name: 'x', countries: ['RU'] })
        .expect(400);
    });

    test('the owner changes the deposit percent within 0–100', async () => {
      await http().patch('/payment-settings').set(as(owner)).send({ depositPercent: 7.5 }).expect(200);
      const res = await http().get('/payment-settings').set(as(manager)).expect(200);

      expect(res.body).toEqual({ depositPercent: 7.5 });
      await http().patch('/payment-settings').set(as(owner)).send({ depositPercent: 150 }).expect(400);
      await http().patch('/payment-settings').set(as(manager)).send({ depositPercent: 1 }).expect(403);
    });
  });
});
