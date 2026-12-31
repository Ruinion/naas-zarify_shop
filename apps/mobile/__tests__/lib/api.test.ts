import '../helpers/disable-expo-lazy-fetch';
import axios, { AxiosError, AxiosHeaders } from 'axios';
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import api, { mapListItem, mapDetail, SORT_PARAMS, productsApi } from '@/lib/api';
import { CONFIG } from '@/lib/config';
import type { PriceTier, ProductDetailWire, ProductListItemWire } from '@/types';

// The 401 interceptor lazily imports './session' when it force-logs-out.
// None of these tests exercise that path (dynamic import() does not resolve
// under the jest-expo babel config), but keep the mock so an accidental hit
// fails loudly inside jest instead of crashing module resolution.
jest.mock('@/lib/session', () => ({
  performLogout: jest.fn(() => Promise.resolve()),
  queryClient: { clear: jest.fn() },
}));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeWire(overrides: Partial<ProductListItemWire> = {}): ProductListItemWire {
  return {
    id: 'prod-1',
    name: 'Gold Chain',
    sku: 'SKU-1',
    basePrice: 1250.5,
    minOrderQty: 5,
    thumbnailUrl: 'https://cdn.example.com/thumb.jpg',
    stock: 0,
    status: 'ACTIVE',
    isActive: true,
    categoryName: 'Jewelry',
    subcategoryName: 'Chains',
    subSubcategoryName: null,
    priceTiers: [{ minQty: 10, price: 1100 }],
    variantsCount: 0,
    ...overrides,
  };
}

function makeDetailWire(overrides: Partial<ProductDetailWire> = {}): ProductDetailWire {
  return {
    ...makeWire(),
    description: 'A fine chain',
    weightKg: 0.25,
    volumeM3: 0.001,
    media: [],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Wire → view-model mappers
// ---------------------------------------------------------------------------

describe('mapListItem', () => {
  it('maps thumbnailUrl into a single-element images array', () => {
    const product = mapListItem(makeWire());

    expect(product.images).toEqual(['https://cdn.example.com/thumb.jpg']);
  });

  it('maps a null thumbnailUrl to an empty images array', () => {
    const product = mapListItem(makeWire({ thumbnailUrl: null }));

    expect(product.images).toEqual([]);
  });

  // The card and the product page need it to isolate a Russian fallback in a
  // Persian session and to lend the Persian face the other way round.
  it('carries the name language marker through to the view model', () => {
    expect(mapListItem(makeWire({ nameLang: 'ru' })).nameLang).toBe('ru');
  });

  it('leaves nameLang undefined when the API does not report one', () => {
    expect(mapListItem(makeWire()).nameLang).toBeUndefined();
  });

  it('prefers subcategoryName for category', () => {
    expect(mapListItem(makeWire()).category).toBe('Chains');
  });

  it('falls back to categoryName when subcategoryName is null', () => {
    const product = mapListItem(makeWire({ subcategoryName: null }));

    expect(product.category).toBe('Jewelry');
  });

  it('falls back to an empty category when both names are null', () => {
    const product = mapListItem(makeWire({ subcategoryName: null, categoryName: null }));

    expect(product.category).toBe('');
  });

  it('derives inStock true from ACTIVE status', () => {
    const product = mapListItem(makeWire({ status: 'ACTIVE' }));

    expect(product.inStock).toBe(true);
    expect(product.status).toBe('ACTIVE');
  });

  it.each(['HIDDEN', 'OUT_OF_STOCK', 'ARCHIVED'] as const)(
    'derives inStock false from %s status',
    (status) => {
      expect(mapListItem(makeWire({ status })).inStock).toBe(false);
    }
  );

  it('defaults missing priceTiers to an empty array', () => {
    const wire = makeWire({ priceTiers: undefined as unknown as PriceTier[] });

    expect(mapListItem(wire).priceTiers).toEqual([]);
  });

  it('coerces a decimal-string basePrice to a number', () => {
    const wire = makeWire({ basePrice: '99.90' as unknown as number });

    expect(mapListItem(wire).price).toBe(99.9);
  });

  it('defaults a missing basePrice to 0', () => {
    const wire = makeWire({ basePrice: null as unknown as number });

    expect(mapListItem(wire).price).toBe(0);
  });

  it('defaults a missing minOrderQty to 1', () => {
    const wire = makeWire({ minOrderQty: null as unknown as number });

    expect(mapListItem(wire).minOrderQty).toBe(1);
  });

  it('leaves description empty and dimensions null on list rows', () => {
    const product = mapListItem(makeWire());

    expect(product.description).toBe('');
    expect(product.weightKg).toBeNull();
    expect(product.volumeM3).toBeNull();
  });
});

describe('mapDetail', () => {
  // A product can be translated while its description is not, so the two
  // markers travel separately.
  it('carries both language markers, independently of each other', () => {
    const product = mapDetail(makeDetailWire({ nameLang: 'fa', descriptionLang: 'ru' }));

    expect(product.nameLang).toBe('fa');
    expect(product.descriptionLang).toBe('ru');
  });

  it('uses photo media sorted by sortOrder as images', () => {
    const detail = makeDetailWire({
      media: [
        { id: 'm2', url: 'https://cdn/2.jpg', type: 'photo', sortOrder: 2 },
        { id: 'm0', url: 'https://cdn/0.jpg', type: 'photo', sortOrder: 0 },
        { id: 'm1', url: 'https://cdn/1.jpg', type: 'photo', sortOrder: 1 },
      ],
    });

    expect(mapDetail(detail).images).toEqual([
      'https://cdn/0.jpg',
      'https://cdn/1.jpg',
      'https://cdn/2.jpg',
    ]);
  });

  it('keeps videos out of images (cards need a photo) but in the gallery media, in order', () => {
    const detail = makeDetailWire({
      media: [
        { id: 'm1', url: 'https://cdn/1.jpg', type: 'photo', sortOrder: 1 },
        { id: 'v1', url: 'https://cdn/clip.mp4', type: 'video', sortOrder: 0 },
      ],
    });

    const product = mapDetail(detail);
    expect(product.images).toEqual(['https://cdn/1.jpg']);
    expect(product.media).toEqual([
      { url: 'https://cdn/clip.mp4', type: 'video' },
      { url: 'https://cdn/1.jpg', type: 'photo' },
    ]);
  });

  it('falls back to thumbnailUrl when there are no photos', () => {
    const detail = makeDetailWire({ media: [] });

    expect(mapDetail(detail).images).toEqual(['https://cdn.example.com/thumb.jpg']);
  });

  it('falls back to an empty images array when there are no photos and no thumbnail', () => {
    const detail = makeDetailWire({ media: [], thumbnailUrl: null });

    expect(mapDetail(detail).images).toEqual([]);
  });

  it('maps a null description to an empty string', () => {
    expect(mapDetail(makeDetailWire({ description: null })).description).toBe('');
  });

  it('passes weightKg and volumeM3 through', () => {
    const product = mapDetail(makeDetailWire({ weightKg: 1.5, volumeM3: 0.02 }));

    expect(product.weightKg).toBe(1.5);
    expect(product.volumeM3).toBe(0.02);
  });
});

describe('SORT_PARAMS', () => {
  it('maps every UI sort option to backend sortBy/sortOrder', () => {
    expect(SORT_PARAMS.newest).toEqual({ sortBy: 'createdAt', sortOrder: 'desc' });
    expect(SORT_PARAMS.price_asc).toEqual({ sortBy: 'basePrice', sortOrder: 'asc' });
    expect(SORT_PARAMS.price_desc).toEqual({ sortBy: 'basePrice', sortOrder: 'desc' });
  });
});

// ---------------------------------------------------------------------------
// Interceptors — tested by swapping the axios instance adapter (the transport
// layer) so the full request/response interceptor chain runs for real.
// ---------------------------------------------------------------------------

type Adapter = (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>;

function okResponse(config: InternalAxiosRequestConfig, data: unknown): AxiosResponse {
  return { data, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
}

function httpError(config: InternalAxiosRequestConfig, status: number): AxiosError {
  const response: AxiosResponse = {
    data: {},
    status,
    statusText: `HTTP ${status}`,
    headers: new AxiosHeaders(),
    config,
  };
  return new AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_RESPONSE',
    config,
    undefined,
    response
  );
}

function networkError(config: InternalAxiosRequestConfig): AxiosError {
  return new AxiosError('Network Error', 'ERR_NETWORK', config);
}

describe('api interceptors', () => {
  const originalAdapter = api.defaults.adapter;
  const secureStore = jest.mocked(SecureStore);
  let vault: Map<string, string>;

  beforeEach(() => {
    // In-memory token vault so refreshed tokens are visible to later reads.
    vault = new Map();
    secureStore.getItemAsync.mockImplementation((key: string) =>
      Promise.resolve(vault.get(key) ?? null)
    );
    secureStore.setItemAsync.mockImplementation((key: string, value: string) => {
      vault.set(key, value);
      return Promise.resolve();
    });
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    jest.useRealTimers();
    jest.restoreAllMocks();
    secureStore.getItemAsync.mockReset();
    secureStore.setItemAsync.mockReset();
    secureStore.setItemAsync.mockImplementation(() => Promise.resolve());
  });

  it('retries a GET after a network error and resolves on success', async () => {
    jest.useFakeTimers();
    const adapter: jest.MockedFunction<Adapter> = jest.fn();
    adapter
      .mockImplementationOnce((cfg) => Promise.reject(networkError(cfg)))
      .mockImplementationOnce((cfg) => Promise.resolve(okResponse(cfg, { hello: 'world' })));
    api.defaults.adapter = adapter as AxiosAdapter;

    const pending = api.get<{ hello: string }>('/things').then((r) => r.data);
    await jest.runAllTimersAsync();

    await expect(pending).resolves.toEqual({ hello: 'world' });
    expect(adapter).toHaveBeenCalledTimes(2);
  });

  it('retries a GET on 5xx and gives up after 3 retries (4 attempts total)', async () => {
    jest.useFakeTimers();
    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) =>
      Promise.reject(httpError(cfg, 500))
    );
    api.defaults.adapter = adapter as AxiosAdapter;

    const settled = api.get('/failing').then(
      () => 'resolved',
      (e: AxiosError) => e
    );
    await jest.runAllTimersAsync();
    const err = await settled;

    expect(err).toBeInstanceOf(AxiosError);
    expect((err as AxiosError).response?.status).toBe(500);
    expect(adapter).toHaveBeenCalledTimes(4);
  });

  it('does not retry a POST after a network error', async () => {
    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) =>
      Promise.reject(networkError(cfg))
    );
    api.defaults.adapter = adapter as AxiosAdapter;

    await expect(api.post('/orders', {})).rejects.toBeInstanceOf(AxiosError);
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it('does not retry a GET on a 4xx response', async () => {
    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) =>
      Promise.reject(httpError(cfg, 404))
    );
    api.defaults.adapter = adapter as AxiosAdapter;

    await expect(api.get('/missing')).rejects.toMatchObject({
      response: { status: 404 },
    });
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it('attaches the stored access token as a Bearer header', async () => {
    vault.set(CONFIG.TOKEN_KEY, 'tok-123');
    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) =>
      Promise.resolve(okResponse(cfg, {}))
    );
    api.defaults.adapter = adapter as AxiosAdapter;

    await api.get('/anything');

    const cfg = adapter.mock.calls[0][0];
    expect(AxiosHeaders.from(cfg.headers).get('Authorization')).toBe('Bearer tok-123');
  });

  it('on 401 refreshes the token, persists it, and replays the request with the new Bearer', async () => {
    vault.set(CONFIG.TOKEN_KEY, 'stale-access');
    vault.set(CONFIG.REFRESH_TOKEN_KEY, 'refresh-1');

    const postSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { accessToken: 'fresh-access', refreshToken: 'refresh-2' },
    });

    const adapter: jest.MockedFunction<Adapter> = jest.fn();
    adapter
      .mockImplementationOnce((cfg) => Promise.reject(httpError(cfg, 401)))
      .mockImplementationOnce((cfg) => Promise.resolve(okResponse(cfg, { me: true })));
    api.defaults.adapter = adapter as AxiosAdapter;

    const res = await api.get<{ me: boolean }>('/profile');

    expect(res.data).toEqual({ me: true });
    expect(postSpy).toHaveBeenCalledWith(
      `${CONFIG.API_URL}/auth/refresh`,
      { refreshToken: 'refresh-1' },
      expect.objectContaining({ timeout: 15000 })
    );
    expect(vault.get(CONFIG.TOKEN_KEY)).toBe('fresh-access');
    expect(vault.get(CONFIG.REFRESH_TOKEN_KEY)).toBe('refresh-2');
    expect(adapter).toHaveBeenCalledTimes(2);
    const retryCfg = adapter.mock.calls[1][0];
    expect(AxiosHeaders.from(retryCfg.headers).get('Authorization')).toBe('Bearer fresh-access');
  });

  it('queues concurrent 401s behind a single refresh and replays both with the new token', async () => {
    vault.set(CONFIG.TOKEN_KEY, 'stale-access');
    vault.set(CONFIG.REFRESH_TOKEN_KEY, 'refresh-1');

    const postSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { accessToken: 'fresh-access', refreshToken: 'refresh-2' },
    });

    // Every URL 401s on its first attempt and succeeds on the replay.
    const attempts = new Map<string, number>();
    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) => {
      const url = cfg.url ?? '';
      const n = (attempts.get(url) ?? 0) + 1;
      attempts.set(url, n);
      if (n === 1) return Promise.reject(httpError(cfg, 401));
      return Promise.resolve(
        okResponse(cfg, { auth: AxiosHeaders.from(cfg.headers).get('Authorization') })
      );
    });
    api.defaults.adapter = adapter as AxiosAdapter;

    const [a, b] = await Promise.all([
      api.get<{ auth: string }>('/first'),
      api.get<{ auth: string }>('/second'),
    ]);

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(a.data.auth).toBe('Bearer fresh-access');
    expect(b.data.auth).toBe('Bearer fresh-access');
    expect(adapter).toHaveBeenCalledTimes(4); // 2 originals + 2 replays
  });

  it('rejects queued requests with their original errors when the refresh fails', async () => {
    vault.set(CONFIG.TOKEN_KEY, 'stale-access');
    vault.set(CONFIG.REFRESH_TOKEN_KEY, 'refresh-1');

    const refreshFailure = new AxiosError('refresh failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
      data: {},
      status: 500,
      statusText: 'HTTP 500',
      headers: new AxiosHeaders(),
      config: {} as InternalAxiosRequestConfig,
    });
    const postSpy = jest.spyOn(axios, 'post').mockRejectedValueOnce(refreshFailure);

    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) =>
      Promise.reject(httpError(cfg, 401))
    );
    api.defaults.adapter = adapter as AxiosAdapter;

    const outcomes = await Promise.all([
      api.get('/first').then(
        () => 'resolved',
        (e: AxiosError) => e.response?.status
      ),
      api.get('/second').then(
        () => 'resolved',
        (e: AxiosError) => e.response?.status
      ),
    ]);

    expect(outcomes).toEqual([401, 401]);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(2); // no replays after a failed refresh
    // A transient refresh failure must NOT drop the stored refresh token.
    expect(vault.get(CONFIG.REFRESH_TOKEN_KEY)).toBe('refresh-1');
  });

  it('propagates the original 401 without attempting a refresh when no refresh token is stored', async () => {
    vault.set(CONFIG.TOKEN_KEY, 'stale-access');
    // no refresh token in the vault

    const postSpy = jest.spyOn(axios, 'post');
    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) =>
      Promise.reject(httpError(cfg, 401))
    );
    api.defaults.adapter = adapter as AxiosAdapter;

    await expect(api.get('/profile')).rejects.toMatchObject({ response: { status: 401 } });
    expect(postSpy).not.toHaveBeenCalled();
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it('does not refresh twice when the replayed request 401s again', async () => {
    vault.set(CONFIG.TOKEN_KEY, 'stale-access');
    vault.set(CONFIG.REFRESH_TOKEN_KEY, 'refresh-1');

    const postSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
      data: { accessToken: 'fresh-access', refreshToken: 'refresh-2' },
    });

    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) =>
      Promise.reject(httpError(cfg, 401))
    );
    api.defaults.adapter = adapter as AxiosAdapter;

    await expect(api.get('/profile')).rejects.toMatchObject({ response: { status: 401 } });
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(2); // original + one replay, then give up
  });
});

// ---------------------------------------------------------------------------
// productsApi.list — query construction through the real request pipeline
// ---------------------------------------------------------------------------

describe('productsApi.list', () => {
  const originalAdapter = api.defaults.adapter;

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
  });

  it('maps sort/limit into backend params and unwraps data + meta.total', async () => {
    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) =>
      Promise.resolve(okResponse(cfg, { data: [makeWire()], meta: { total: 42 } }))
    );
    api.defaults.adapter = adapter as AxiosAdapter;

    const result = await productsApi.list({
      page: 2,
      limit: 24,
      search: 'gold',
      sort: 'price_asc',
    });

    const cfg = adapter.mock.calls[0][0];
    expect(cfg.params).toEqual({
      page: 2,
      pageSize: 24,
      search: 'gold',
      sortBy: 'basePrice',
      sortOrder: 'asc',
    });
    expect(result.total).toBe(42);
    expect(result.products).toHaveLength(1);
    expect(result.products[0]).toMatchObject({ id: 'prod-1', inStock: true, category: 'Chains' });
  });

  it('falls back to products.length when meta is absent', async () => {
    const adapter: jest.MockedFunction<Adapter> = jest.fn((cfg) =>
      Promise.resolve(okResponse(cfg, { data: [makeWire(), makeWire({ id: 'prod-2' })] }))
    );
    api.defaults.adapter = adapter as AxiosAdapter;

    const result = await productsApi.list();

    expect(result.total).toBe(2);
  });
});
