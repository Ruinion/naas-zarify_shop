/* eslint-disable @typescript-eslint/no-explicit-any -- rows of an in-memory test double are dynamic by design */
import { Decimal } from '@prisma/client/runtime/library';

/**
 * In-memory stand-in for the slice of PrismaService the payments code uses.
 * Lets ledger tests assert on state ("paid amount is now 500") instead of on
 * call sequences, and makes idempotency testable by applying things twice.
 * Test-only: never imported by production code.
 */

type Row = Record<string, any>;
type Where = Record<string, any>;

const MONEY_FIELDS = new Set([
  'amount', 'paidAmount', 'depositAmount', 'depositPercent', 'finalTotal', 'total',
  'subtotal', 'deliveryCost', 'finalDeliveryCost', 'priceAdjustment', 'minAmount', 'maxAmount',
  'unitPrice', 'catalogRate',
]);

let sequence = 0;
const nextId = (prefix: string) => `${prefix}-${++sequence}`;

function normalize(data: Row): Row {
  return Object.fromEntries(
    Object.entries(data)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, MONEY_FIELDS.has(k) && v !== null ? new Decimal(v) : v]),
  );
}

function valueMatches(actual: any, expected: any): boolean {
  if (expected instanceof Decimal) return actual instanceof Decimal && actual.eq(expected);
  if (expected !== null && typeof expected === 'object' && !(expected instanceof Date)) {
    if ('in' in expected) return expected.in.includes(actual);
    if ('has' in expected) return Array.isArray(actual) && actual.includes(expected.has);
    if ('not' in expected) return actual !== expected.not;
    if ('gt' in expected) return actual !== null && actual > expected.gt;
    if ('lt' in expected) return actual !== null && actual < expected.lt;
  }
  return actual === expected;
}

function matches(row: Row, where: Where = {}): boolean {
  return Object.entries(where).every(([key, expected]) =>
    key === 'OR'
      ? (expected as Where[]).some((sub) => matches(row, sub))
      : valueMatches(row[key], expected),
  );
}

export class FakePrisma {
  orders: Row[] = [];
  /** Order lines as order creation wrote them (`orderId` added). */
  orderItems: Row[] = [];
  payments: Row[] = [];
  methods: Row[] = [];
  events: Row[] = [];
  users: Row[] = [];
  addresses: Row[] = [];
  settings: Row | null = null;
  clearedCarts: string[] = [];
  /** Order ids locked with SELECT … FOR UPDATE, in call order. */
  locks: string[] = [];

  $transaction = async <T>(fn: (tx: this) => Promise<T>): Promise<T> => fn(this);

  $queryRaw = async (_strings: TemplateStringsArray, ...values: unknown[]) => {
    this.locks.push(String(values[0]));
    return [];
  };

  order = {
    create: async ({ data, include }: { data: Row; include?: unknown }) => {
      const { items, ...scalars } = data;
      const order = this.addOrder(scalars);
      const lines = ((items as { create?: Row[] } | undefined)?.create ?? []).map((line) => ({
        orderId: order.id,
        ...normalize(line),
      }));
      this.orderItems = [...this.orderItems, ...lines];
      return this.withRelations(order, include);
    },
    count: async ({ where }: { where?: Where } = {}) =>
      this.orders.filter((o) => !where?.createdAt || o.createdAt >= where.createdAt.gte).length,
    findUnique: async ({ where, include }: { where: Where; include?: unknown }) =>
      this.withRelations(this.orders.find((o) => o.id === where.id), include),
    findUniqueOrThrow: async (args: { where: Where; include?: unknown }) => {
      const row = await this.order.findUnique(args);
      if (!row) throw new Error(`order ${args.where.id} not found`);
      return row;
    },
    update: async ({ where, data, include }: { where: Where; data: Row; include?: unknown }) => {
      this.orders = this.orders.map((o) =>
        o.id === where.id ? { ...o, ...normalize(data), updatedAt: new Date() } : o,
      );
      return this.withRelations(this.orders.find((o) => o.id === where.id), include);
    },
  };

  payment = {
    create: async ({ data }: { data: Row }) => {
      const row = {
        id: nextId('payment'),
        status: 'PENDING',
        methodId: null,
        providerPaymentId: null,
        providerStatus: null,
        confirmationUrl: null,
        returnUrl: null,
        failureReason: null,
        reference: null,
        recordedById: null,
        expiresAt: null,
        paidAt: null,
        createdAt: new Date(Date.now() + sequence),
        updatedAt: new Date(),
        ...normalize(data),
      };
      this.payments = [...this.payments, row];
      return row;
    },
    findUnique: async ({ where }: { where: Where }) =>
      this.payments.find((p) => p.id === where.id) ?? null,
    findFirst: async ({ where }: { where: Where }) =>
      [...this.payments]
        .filter((p) => matches(p, where))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null,
    update: async ({ where, data }: { where: Where; data: Row }) => {
      this.payments = this.payments.map((p) =>
        p.id === where.id ? { ...p, ...normalize(data), updatedAt: new Date() } : p,
      );
      return this.payments.find((p) => p.id === where.id);
    },
    updateMany: async ({ where, data }: { where: Where; data: Row }) => {
      let count = 0;
      this.payments = this.payments.map((p) => {
        if (!matches(p, where)) return p;
        count += 1;
        return { ...p, ...normalize(data), updatedAt: new Date() };
      });
      return { count };
    },
    aggregate: async ({ where }: { where: Where }) => {
      const rows = this.payments.filter((p) => matches(p, where));
      const sum = rows.reduce((acc, p) => acc.add(p.amount), new Decimal(0));
      return { _sum: { amount: rows.length ? sum : null } };
    },
  };

  paymentMethod = {
    findUnique: async ({ where }: { where: Where }) =>
      this.methods.find((m) => (where.code ? m.code === where.code : m.id === where.id)) ?? null,
    findMany: async () => [...this.methods],
    // Database defaults, unlike addMethod's seeding convenience: new methods start disabled.
    create: async ({ data }: { data: Row }) =>
      this.addMethod({ isEnabled: false, sortOrder: 0, settings: null, ...normalize(data) }),
    update: async ({ where, data }: { where: Where; data: Row }) => {
      this.methods = this.methods.map((m) => (m.id === where.id ? { ...m, ...normalize(data) } : m));
      return this.methods.find((m) => m.id === where.id);
    },
  };

  paymentEvent = {
    create: async ({ data }: { data: Row }) => {
      const row = { id: nextId('event'), receivedAt: new Date(), ...data };
      this.events = [...this.events, row];
      return row;
    },
  };

  user = {
    findUnique: async ({ where }: { where: Where }) => this.users.find((u) => u.id === where.id) ?? null,
    findMany: async ({ where }: { where: Where }) => this.users.filter((u) => matches(u, where)),
  };

  address = {
    findFirst: async ({ where }: { where: Where }) =>
      this.addresses.find((a) => matches(a, where)) ?? null,
  };

  cartItem = {
    deleteMany: async ({ where }: { where: Where }) => {
      this.clearedCarts = [...this.clearedCarts, where.userId];
      return { count: 0 };
    },
  };

  paymentSettings = {
    findUnique: async () => this.settings,
    upsert: async ({ create, update }: { where: Where; create: Row; update: Row }) => {
      this.settings = this.settings
        ? { ...this.settings, ...normalize(update) }
        : { id: 1, ...normalize(create), updatedAt: new Date() };
      return this.settings;
    },
  };

  addAddress(overrides: Row = {}): Row {
    const row = { id: nextId('address'), userId: 'missing-user', country: 'RU', city: 'Москва', ...overrides };
    this.addresses = [...this.addresses, row];
    return row;
  }

  // ─── Seeding helpers ───

  addUser(overrides: Row = {}): Row {
    const row = {
      id: nextId('user'),
      email: `${sequence}@example.com`,
      role: 'BUYER',
      accountType: 'INDIVIDUAL',
      fullName: 'Test Buyer',
      companyName: null,
      legalName: null,
      phone: null,
      inn: null,
      kpp: null,
      country: null,
      // Database defaults: not blocked, no countries (a manager sees nothing until given some).
      isBlocked: false,
      managedCountries: [],
      ...overrides,
    };
    this.users = [...this.users, row];
    return row;
  }

  addOrder(overrides: Row = {}): Row {
    const row = {
      id: nextId('order'),
      orderNumber: `ZS-20261006-${String(sequence).padStart(4, '0')}`,
      userId: 'missing-user',
      addressId: null,
      status: 'NEW',
      country: 'RU',
      deliveryType: 'TRUCK',
      trackingNumber: null,
      paymentStatus: 'UNPAID',
      paidAt: null,
      currency: 'RUB',
      finalDeliveryCost: null,
      priceAdjustment: null,
      adjustmentNote: null,
      finalTotal: null,
      confirmedAt: null,
      confirmedById: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...normalize({
        subtotal: '9500.00',
        deliveryCost: '500.00',
        total: '10000.00',
        depositPercent: '5',
        depositAmount: '500.00',
        paidAmount: '0',
        ...overrides,
      }),
    };
    this.orders = [...this.orders, row];
    return row;
  }

  addMethod(overrides: Row = {}): Row {
    const row = {
      id: nextId('method'),
      code: 'test',
      provider: 'TEST',
      providerMethod: null,
      countries: ['RU', 'BY', 'TR'],
      accountTypes: [],
      purposes: [],
      minAmount: null,
      maxAmount: null,
      isEnabled: true,
      sortOrder: 0,
      name: 'Тестовая оплата',
      nameEn: 'Test payment',
      nameTr: null,
      nameFa: null,
      nameEs: null,
      description: null,
      descriptionEn: null,
      descriptionTr: null,
      descriptionFa: null,
      descriptionEs: null,
      settings: null,
      ...overrides,
    };
    this.methods = [...this.methods, row];
    return row;
  }

  findOrder(id: string): Row {
    const row = this.orders.find((o) => o.id === id);
    if (!row) throw new Error(`order ${id} not found`);
    return row;
  }

  findPayment(id: string): Row {
    const row = this.payments.find((p) => p.id === id);
    if (!row) throw new Error(`payment ${id} not found`);
    return row;
  }

  private withRelations(order: Row | undefined, include: unknown): Row | null {
    if (!order) return null;
    if (!include) return { ...order };
    const user = this.users.find((u) => u.id === order.userId) ?? null;
    const payments = this.payments
      .filter((p) => p.orderId === order.id)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((p) => ({
        ...p,
        method: p.methodId ? { code: this.methods.find((m) => m.id === p.methodId)?.code } : null,
      }));
    return { ...order, items: [], user, address: null, payments };
  }
}
