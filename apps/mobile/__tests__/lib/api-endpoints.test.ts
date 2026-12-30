import '../helpers/disable-expo-lazy-fetch';
import axios, { AxiosError, AxiosHeaders } from 'axios';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import i18n from 'i18next';
import api, {
  authApi,
  cancelRegistrationFailure,
  changePasswordFailure,
  deleteAccountFailure,
  productsApi,
  categoriesApi,
  cartApi,
  addressApi,
  deliveryApi,
  ordersApi,
  paymentsApi,
  notificationsApi,
  chatApi,
  registryApi,
} from '@/lib/api';
import type { CartItem, ProductDetailWire } from '@/types';

// The 401 interceptor lazily imports './session' on forced logout. These tests
// never hit that path, but keep the mock so an accidental hit fails loudly.
jest.mock('@/lib/session', () => ({
  performLogout: jest.fn(() => Promise.resolve()),
  queryClient: { clear: jest.fn() },
}));

// ---------------------------------------------------------------------------
// Adapter harness — swaps the axios transport so every wrapper runs through
// the real request pipeline while the test scripts the HTTP responses.
// ---------------------------------------------------------------------------

interface RecordedCall {
  method: string;
  url: string;
  data?: unknown;
  params?: unknown;
  /** Read through AxiosHeaders so the lookup is case-insensitive. */
  acceptLanguage?: string;
}

type Responder = (call: RecordedCall) => unknown;

const originalAdapter = api.defaults.adapter;
let calls: RecordedCall[] = [];

function record(cfg: InternalAxiosRequestConfig): RecordedCall {
  const call: RecordedCall = {
    method: (cfg.method ?? 'get').toLowerCase(),
    url: cfg.url ?? '',
    data: typeof cfg.data === 'string' ? JSON.parse(cfg.data) : cfg.data,
    params: cfg.params as unknown,
    acceptLanguage: cfg.headers.get('Accept-Language') as string | undefined,
  };
  calls.push(call);
  return call;
}

function installAdapter(respond: Responder = () => ({})): void {
  const adapter: AxiosAdapter = (cfg: InternalAxiosRequestConfig) => {
    const call = record(cfg);
    return Promise.resolve({
      data: respond(call),
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config: cfg,
    });
  };
  api.defaults.adapter = adapter;
}

/** Answers every request with an HTTP error, rejected the way axios's own adapters do. */
function rejectWith(status: number, data: unknown): void {
  const adapter: AxiosAdapter = (cfg: InternalAxiosRequestConfig) => {
    record(cfg);
    const response = { data, status, statusText: 'Error', headers: new AxiosHeaders(), config: cfg };
    return Promise.reject(
      new AxiosError(`Request failed with status code ${status}`, AxiosError.ERR_BAD_REQUEST, cfg, null, response),
    );
  };
  api.defaults.adapter = adapter;
}

beforeEach(() => {
  calls = [];
  installAdapter();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Accept-Language — the catalog endpoints resolve their text from it
// ---------------------------------------------------------------------------

describe('Accept-Language', () => {
  // This file never imports @/lib/i18n (bundles, AsyncStorage, native
  // direction flags); the client reads the bare i18next singleton, which is
  // all these tests have to drive.
  beforeAll(async () => {
    await i18n.init({ lng: 'en', resources: {} });
  });

  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('sends the active UI language on every request', async () => {
    await i18n.changeLanguage('tr');

    await categoriesApi.list();

    expect(calls[0].acceptLanguage).toBe('tr');
  });

  it('follows a language switch instead of freezing the boot language', async () => {
    await i18n.changeLanguage('fa');
    await categoriesApi.list();

    await i18n.changeLanguage('ru');
    await categoriesApi.list();

    expect(calls.map((call) => call.acceptLanguage)).toEqual(['fa', 'ru']);
  });

  it('sends a base code the API recognises even on a regional device locale', async () => {
    await i18n.changeLanguage('en-GB');

    await categoriesApi.list();

    expect(calls[0].acceptLanguage).toBe('en');
  });

  it('labels a non-catalog request too, so one header covers the whole client', async () => {
    await i18n.changeLanguage('ru');

    await ordersApi.list();

    expect(calls[0].acceptLanguage).toBe('ru');
  });
});

// ---------------------------------------------------------------------------
// authApi
// ---------------------------------------------------------------------------

describe('authApi', () => {
  it('login posts credentials and returns the token pair', async () => {
    const tokens = { accessToken: 'a1', refreshToken: 'r1' };
    installAdapter(() => tokens);

    const result = await authApi.login({ email: 'user@example.com', password: 'secret123' });

    expect(result).toEqual(tokens);
    expect(calls[0]).toMatchObject({
      method: 'post',
      url: '/auth/login',
      data: { email: 'user@example.com', password: 'secret123' },
    });
  });

  it('register posts the registration dto and returns a pending response', async () => {
    const pending = { status: 'PENDING' as const, userId: 'user-1' };
    installAdapter(() => pending);
    const dto = {
      accountType: 'LEGAL' as const,
      country: 'RU' as const,
      email: 'new@example.com',
      password: 'secret123',
      phone: '+7 (999) 123-45-67',
      inn: '7707083893',
      shopPhotoUrls: [
        'https://cdn.example/shop-photos/pending/a.webp',
        'https://cdn.example/shop-photos/pending/b.webp',
      ],
      consentPersonalData: true,
      consentProcessing: true,
      consentOffer: true,
    };

    const result = await authApi.register(dto);

    expect(result).toEqual(pending);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/auth/register', data: dto });
  });

  it('looks a company up by country and tax number', async () => {
    const answer = { status: 'NOT_FOUND' };
    installAdapter(() => answer);

    const result = await registryApi.lookupCompany('BY', '190657494');

    expect(result).toEqual(answer);
    expect(calls[0]).toMatchObject({
      method: 'get',
      url: '/registry/company',
      params: { country: 'BY', taxId: '190657494' },
    });
  });

  it('logout posts the refresh token for revocation', async () => {
    await authApi.logout('refresh-9');

    expect(calls[0]).toMatchObject({
      method: 'post',
      url: '/auth/logout',
      data: { refreshToken: 'refresh-9' },
    });
  });

  it('changePassword posts the current password, the new one and its confirmation', async () => {
    await authApi.changePassword({
      currentPassword: 'oldpass1',
      newPassword: 'newpass123',
      confirmPassword: 'newpass123',
    });

    expect(calls[0]).toMatchObject({ method: 'post', url: '/auth/change-password' });
    // toEqual, not toMatchObject: the API's ValidationPipe answers 400 to any
    // field outside ChangePasswordDto, so the body must be exactly these three.
    expect(calls[0].data).toEqual({
      currentPassword: 'oldpass1',
      newPassword: 'newpass123',
      confirmPassword: 'newpass123',
    });
  });

  it('deleteAccount posts exactly the password to /profile/delete-account', async () => {
    await authApi.deleteAccount('Secret123');

    expect(calls[0]).toMatchObject({ method: 'post', url: '/profile/delete-account' });
    expect(calls[0].data).toEqual({ password: 'Secret123' });
  });

  it('deleteAccountFailure names the orders that block the deletion', async () => {
    rejectWith(409, { statusCode: 409, code: 'ACTIVE_ORDERS', message: 'Orders in progress', orders: ['ZS-4'] });

    const error = await authApi.deleteAccount('Secret123').catch((e: unknown) => e);

    expect(deleteAccountFailure(error)).toEqual({ problem: 'activeOrders', orders: ['ZS-4'] });
  });

  it('cancelRegistration posts the credentials to /auth/cancel-registration', async () => {
    await authApi.cancelRegistration({ email: 'shop@example.com', password: 'Secret123' });

    expect(calls[0]).toMatchObject({ method: 'post', url: '/auth/cancel-registration' });
    expect(calls[0].data).toEqual({ email: 'shop@example.com', password: 'Secret123' });
  });

  it('cancelRegistrationFailure reads why the API refused to cancel', async () => {
    rejectWith(400, { statusCode: 400, code: 'CANCEL_NOT_ALLOWED', message: 'Already approved' });

    const error = await authApi.cancelRegistration({ email: 'a@b.c', password: 'x' }).catch((e: unknown) => e);

    expect(cancelRegistrationFailure(error)).toEqual({ problem: 'alreadyApproved', orders: [] });
    expect(cancelRegistrationFailure(new Error('bug')).problem).toBe('unknown');
  });

  // The 401 says the password is wrong. Taking it for an expired session logged
  // the buyer out and reset the screen they were typing in.
  it.each([
    ['login', () => authApi.login({ email: 'a@b.c', password: 'nope' })],
    ['resubmit', () => authApi.resubmit({ email: 'a@b.c', password: 'nope', shopPhotoUrls: [] })],
    ['cancelRegistration', () => authApi.cancelRegistration({ email: 'a@b.c', password: 'nope' })],
  ])('a wrong password in %s neither refreshes the session nor ends it', async (_name, call) => {
    const refresh = jest.spyOn(axios, 'post').mockResolvedValue({ data: {} });
    rejectWith(401, { statusCode: 401, message: 'Invalid email or password' });

    await expect(call()).rejects.toMatchObject({ response: { status: 401 } });

    expect(refresh).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
    refresh.mockRestore();
  });

  it('changePassword sends only the three fields even if handed more', async () => {
    const dto = { currentPassword: 'oldpass1', newPassword: 'newpass123', confirmPassword: 'newpass123', oldPassword: 'x' };

    await authApi.changePassword(dto);

    expect(calls[0].data).not.toHaveProperty('oldPassword');
  });

  it('changePasswordFailure reads why the API refused the change', async () => {
    rejectWith(400, { statusCode: 400, message: 'Current password is incorrect', error: 'Bad Request' });

    const error = await authApi
      .changePassword({ currentPassword: 'wrong', newPassword: 'newpass123', confirmPassword: 'newpass123' })
      .catch((e: unknown) => e);

    expect(changePasswordFailure(error)).toBe('currentWrong');
  });

  it('changePasswordFailure reads a failure without an API answer as unknown', () => {
    expect(changePasswordFailure(new Error('Network Error'))).toBe('unknown');
  });

  it('me fetches the profile', async () => {
    const profile = { id: 'u1', email: 'user@example.com' };
    installAdapter(() => profile);

    const result = await authApi.me();

    expect(result).toEqual(profile);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/profile' });
  });

  it('updateProfile patches the profile with the partial dto', async () => {
    const updated = { id: 'u1', fullName: 'Renamed' };
    installAdapter(() => updated);

    const result = await authApi.updateProfile({ fullName: 'Renamed' });

    expect(result).toEqual(updated);
    expect(calls[0]).toMatchObject({
      method: 'patch',
      url: '/profile',
      data: { fullName: 'Renamed' },
    });
  });
});

// ---------------------------------------------------------------------------
// productsApi
// ---------------------------------------------------------------------------

describe('productsApi', () => {
  it('get maps the wire detail through mapDetail', async () => {
    const wire: ProductDetailWire = {
      id: 'prod-9',
      name: 'Ring',
      sku: 'SKU-9',
      basePrice: 500,
      minOrderQty: 1,
      thumbnailUrl: 'https://cdn/thumb.jpg',
      stock: 0,
      status: 'ACTIVE',
      isActive: true,
      categoryName: 'Jewelry',
      subcategoryName: null,
      subSubcategoryName: null,
      priceTiers: [],
      variantsCount: 0,
      description: 'Shiny',
      weightKg: 0.1,
      volumeM3: 0.001,
      media: [{ id: 'm1', url: 'https://cdn/1.jpg', type: 'photo', sortOrder: 0 }],
    };
    installAdapter(() => wire);

    const product = await productsApi.get('prod-9');

    expect(calls[0]).toMatchObject({ method: 'get', url: '/products/prod-9' });
    expect(product).toMatchObject({
      id: 'prod-9',
      description: 'Shiny',
      images: ['https://cdn/1.jpg'],
      weightKg: 0.1,
      inStock: true,
    });
  });

  it('list passes pageSize through and never sends a raw sort key', async () => {
    installAdapter(() => ({ data: [] }));

    await productsApi.list({ page: 1, pageSize: 12 });

    expect(calls[0].params).toEqual({ page: 1, pageSize: 12 });
    expect(calls[0].params).not.toHaveProperty('sort');
    expect(calls[0].params).not.toHaveProperty('sortBy');
  });

  it('list returns an empty result when the envelope has no data array', async () => {
    installAdapter(() => ({}));

    const result = await productsApi.list();

    expect(result).toEqual({ products: [], total: 0 });
  });
});

// ---------------------------------------------------------------------------
// categoriesApi
// ---------------------------------------------------------------------------

describe('categoriesApi', () => {
  it('list returns the category array as-is', async () => {
    const categories = [{ id: 'c1', name: 'Jewelry' }];
    installAdapter(() => categories);

    expect(await categoriesApi.list()).toEqual(categories);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/categories' });
  });

  it('list returns an empty array for a non-array payload', async () => {
    installAdapter(() => null);

    expect(await categoriesApi.list()).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// cartApi
// ---------------------------------------------------------------------------

function makeCartItem(productId: string, quantity: number): CartItem {
  return { product: { id: productId }, quantity } as CartItem;
}

describe('cartApi', () => {
  it('get fetches the server cart view', async () => {
    const view = { items: [], subtotal: 0 };
    installAdapter(() => view);

    expect(await cartApi.get()).toEqual(view);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/cart' });
  });

  it('addItem posts productId and quantity without a variantId key by default', async () => {
    await cartApi.addItem('prod-1', 3);

    expect(calls[0]).toMatchObject({ method: 'post', url: '/cart' });
    expect(calls[0].data).toEqual({ productId: 'prod-1', quantity: 3 });
  });

  it('addItem includes variantId when one is given', async () => {
    await cartApi.addItem('prod-1', 2, 'variant-7');

    expect(calls[0].data).toEqual({ productId: 'prod-1', quantity: 2, variantId: 'variant-7' });
  });

  it('clear issues DELETE /cart', async () => {
    await cartApi.clear();

    expect(calls[0]).toMatchObject({ method: 'delete', url: '/cart' });
  });

  it('syncFromLocal clears, re-adds every item in order, then fetches the cart', async () => {
    const view = { items: [{ productId: 'prod-1' }, { productId: 'prod-2' }] };
    installAdapter((call) => (call.method === 'get' ? view : {}));

    const result = await cartApi.syncFromLocal([
      makeCartItem('prod-1', 5),
      makeCartItem('prod-2', 1),
    ]);

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'delete /cart',
      'post /cart',
      'post /cart',
      'get /cart',
    ]);
    expect(calls[1].data).toEqual({ productId: 'prod-1', quantity: 5 });
    expect(calls[2].data).toEqual({ productId: 'prod-2', quantity: 1 });
    expect(result).toEqual(view);
  });
});

// ---------------------------------------------------------------------------
// addressApi
// ---------------------------------------------------------------------------

describe('addressApi', () => {
  it('list returns the address array as-is', async () => {
    const addresses = [{ id: 'a1', city: 'Moscow' }];
    installAdapter(() => addresses);

    expect(await addressApi.list()).toEqual(addresses);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/addresses' });
  });

  it('list returns an empty array for a non-array payload', async () => {
    installAdapter(() => ({ error: 'nope' }));

    expect(await addressApi.list()).toEqual([]);
  });

  it('create posts the new address and returns the created row', async () => {
    const created = { id: 'a2', city: 'Minsk' };
    installAdapter(() => created);
    const dto = { label: 'Office', country: 'BY', city: 'Minsk', street: '', zipCode: '' };

    const result = await addressApi.create(dto as never);

    expect(result).toEqual(created);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/addresses', data: dto });
  });

  it('update patches the address by id', async () => {
    installAdapter(() => ({ id: 'a1', city: 'Kazan' }));

    await addressApi.update('a1', { city: 'Kazan' } as never);

    expect(calls[0]).toMatchObject({
      method: 'patch',
      url: '/addresses/a1',
      data: { city: 'Kazan' },
    });
  });

  it('remove deletes the address by id', async () => {
    await addressApi.remove('a1');

    expect(calls[0]).toMatchObject({ method: 'delete', url: '/addresses/a1' });
  });
});

// ---------------------------------------------------------------------------
// deliveryApi
// ---------------------------------------------------------------------------

describe('deliveryApi', () => {
  it('quote posts the address id and returns the quote as-is', async () => {
    const quote = { country: 'RU', city: 'Москва', zone: null, totalWeightKg: 1, totalVolumeM3: 0.01, options: [] };
    installAdapter(() => quote);

    expect(await deliveryApi.quote('addr-1')).toEqual(quote);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/delivery/quote', data: { addressId: 'addr-1' } });
  });

  it('tariffs returns the tariff array as-is', async () => {
    const tariffs = [{ id: 't1', country: 'RU' }];
    installAdapter(() => tariffs);

    expect(await deliveryApi.tariffs()).toEqual(tariffs);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/delivery/tariffs' });
  });

  it('tariffs returns an empty array for a non-array payload', async () => {
    installAdapter(() => null);

    expect(await deliveryApi.tariffs()).toEqual([]);
  });

  it('calculate posts the shipment parameters and returns the calc result', async () => {
    const calc = { cost: 120, currency: 'RUB' };
    installAdapter(() => calc);
    const params = {
      country: 'RU',
      deliveryType: 'truck',
      totalWeightKg: 12,
      totalVolumeM3: 0.4,
    };

    const result = await deliveryApi.calculate(params as never);

    expect(result).toEqual(calc);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/delivery/calculate', data: params });
  });
});

// ---------------------------------------------------------------------------
// ordersApi
// ---------------------------------------------------------------------------

describe('ordersApi', () => {
  it('list unwraps a {data: [...]} envelope', async () => {
    const orders = [{ id: 'o1' }, { id: 'o2' }];
    installAdapter(() => ({ data: orders }));

    expect(await ordersApi.list()).toEqual(orders);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/orders' });
  });

  it('list passes a plain array response through', async () => {
    const orders = [{ id: 'o1' }];
    installAdapter(() => orders);

    expect(await ordersApi.list()).toEqual(orders);
  });

  it('list returns an empty array when the envelope has no data', async () => {
    installAdapter(() => ({}));

    expect(await ordersApi.list()).toEqual([]);
  });

  it('get fetches an order by id', async () => {
    const order = { id: 'o1', items: [] };
    installAdapter(() => order);

    expect(await ordersApi.get('o1')).toEqual(order);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/orders/o1' });
  });

  it('create posts the order dto and returns the created order', async () => {
    const order = { id: 'o9' };
    installAdapter(() => order);
    const dto = { addressId: 'a1', deliveryType: 'truck' };

    const result = await ordersApi.create(dto as never);

    expect(result).toEqual(order);
    expect(calls[0]).toMatchObject({ method: 'post', url: '/orders', data: dto });
  });
});

// ---------------------------------------------------------------------------
// paymentsApi
// ---------------------------------------------------------------------------

describe('paymentsApi', () => {
  it('methods fetches the options for the order and tolerates a non-array', async () => {
    const options = [{ code: 'test', provider: 'TEST', flow: 'redirect', name: 'Test', description: null }];
    installAdapter(() => options);

    expect(await paymentsApi.methods('o1')).toEqual(options);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/orders/o1/payment-methods' });

    installAdapter(() => ({}));
    expect(await paymentsApi.methods('o1')).toEqual([]);
  });

  it('create posts only the method and return URL — never an amount', async () => {
    const created = { payment: { id: 'p1' }, action: { type: 'redirect', url: 'https://pay' } };
    installAdapter(() => created);

    const result = await paymentsApi.create('o1', { methodCode: 'test', returnUrl: 'zarify://orders/o1/pay' });

    expect(result).toEqual(created);
    expect(calls[0]).toEqual(
      expect.objectContaining({
        method: 'post',
        url: '/orders/o1/payments',
        data: { methodCode: 'test', returnUrl: 'zarify://orders/o1/pay' },
      }),
    );
  });

  it('get polls one attempt of the order', async () => {
    installAdapter(() => ({ id: 'p1', status: 'SUCCEEDED' }));

    expect(await paymentsApi.get('o1', 'p1')).toEqual({ id: 'p1', status: 'SUCCEEDED' });
    expect(calls[0]).toMatchObject({ method: 'get', url: '/orders/o1/payments/p1' });
  });
});

// ---------------------------------------------------------------------------
// notificationsApi
// ---------------------------------------------------------------------------

describe('notificationsApi', () => {
  it('list returns the notification array as-is', async () => {
    const items = [{ id: 'n1', title: 'Order shipped' }];
    installAdapter(() => items);

    expect(await notificationsApi.list()).toEqual(items);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/notifications' });
  });

  it('list returns an empty array for a non-array payload', async () => {
    installAdapter(() => null);

    expect(await notificationsApi.list()).toEqual([]);
  });

  it('unreadCount returns the reported count', async () => {
    installAdapter(() => ({ count: 7 }));

    expect(await notificationsApi.unreadCount()).toBe(7);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/notifications/unread-count' });
  });

  it('unreadCount falls back to 0 when the payload is empty', async () => {
    installAdapter(() => null);

    expect(await notificationsApi.unreadCount()).toBe(0);
  });

  it('unreadCount falls back to 0 when count is missing', async () => {
    installAdapter(() => ({}));

    expect(await notificationsApi.unreadCount()).toBe(0);
  });

  it('markRead patches the notification read endpoint', async () => {
    await notificationsApi.markRead('n1');

    expect(calls[0]).toMatchObject({ method: 'patch', url: '/notifications/n1/read' });
  });

  it('markAllRead posts to the read-all endpoint', async () => {
    await notificationsApi.markAllRead();

    expect(calls[0]).toMatchObject({ method: 'post', url: '/notifications/read-all' });
  });
});

// ---------------------------------------------------------------------------
// chatApi
// ---------------------------------------------------------------------------

describe('chatApi', () => {
  it('threads returns the thread array as-is', async () => {
    const threads = [{ partnerId: 'admin-1' }];
    installAdapter(() => threads);

    expect(await chatApi.threads()).toEqual(threads);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/chat/threads' });
  });

  it('threads returns an empty array for a non-array payload', async () => {
    installAdapter(() => null);

    expect(await chatApi.threads()).toEqual([]);
  });

  it('messages fetches the conversation with the given partner', async () => {
    const messages = [{ id: 'm1', text: 'hi' }];
    installAdapter(() => messages);

    expect(await chatApi.messages('admin-1')).toEqual(messages);
    expect(calls[0]).toMatchObject({ method: 'get', url: '/chat/messages/admin-1' });
  });

  it('messages returns an empty array for a non-array payload', async () => {
    installAdapter(() => null);

    expect(await chatApi.messages('admin-1')).toEqual([]);
  });
});
