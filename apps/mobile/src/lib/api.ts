import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import {
  accountDeletionFailure,
  changePasswordProblem,
  checksCredentials,
  registrationCancelFailure,
  type AccountDeletionFailure,
  type CancelRegistrationDto,
  type ChangePasswordDto,
  type ContactChannels,
  type HomeBanner,
  type PasswordChangeProblem,
  type RegisterPendingResponse,
  type RegistrationCancelFailure,
  type RegistrationMetaResponse,
  type ResubmitRegistrationDto,
} from '@zarify/shared-types';
import { CONFIG } from './config';
import { getAccessToken, getRefreshToken, setTokens } from './auth';
import { currentAppLanguage } from './language';
import type {
  Product, ProductListItemWire, ProductDetailWire, UserProfile, AuthTokens,
  LoginDto, RegisterDto, CartItem, OrderListItem, OrderDetail, CreateOrderDto,
  Address, DeliveryTariff, DeliveryCalcResult, DeliveryQuote, Category, Country, DeliveryType,
  NotificationItem, ChatMessage, ChatThread, ServerCartView, SortOption,
  PaymentMethodOption, CreatedPayment, PaymentView,
  SignupCountry, CompanyLookupResponse,
  AddressSuggestResponse, AddressResolveResponse,
  ProductRatingResult,
} from '@/types';

const api = axios.create({
  baseURL: CONFIG.API_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

api.interceptors.request.use(async (config) => {
  const token = await getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // Catalog text is resolved server-side from this header. It is read here,
  // per request, rather than set as an instance default: defaults are frozen
  // at module load, and the user can switch language mid-session.
  config.headers['Accept-Language'] = currentAppLanguage();
  return config;
});

// ─── Token refresh with concurrent-request queue ───
let isRefreshing = false;
let refreshQueue: Array<(token: string | null) => void> = [];

// Every exit from the refresh cycle MUST drain the queue: a resolver left
// behind would hang its request forever and then replay it out-of-context on
// the next successful refresh.
function drainRefreshQueue(token: string | null): void {
  const queue = refreshQueue;
  refreshQueue = [];
  queue.forEach((cb) => cb(token));
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status !== 401 || original?._retry || checksCredentials(original?.url)) {
      return Promise.reject(error);
    }

    // Queue concurrent requests while a refresh is in progress
    if (isRefreshing) {
      return new Promise<string | null>((resolve) => {
        refreshQueue.push(resolve);
      }).then((newToken) => {
        if (!newToken) return Promise.reject(error);
        original.headers['Authorization'] = `Bearer ${newToken}`;
        return api(original);
      });
    }

    original._retry = true;
    isRefreshing = true;

    try {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) {
        drainRefreshQueue(null);
        await forceLogout();
        return Promise.reject(error);
      }

      // Plain axios (not `api`) to avoid interceptor loops
      const { data } = await axios.post<AuthTokens>(
        `${CONFIG.API_URL}/auth/refresh`,
        { refreshToken },
        { headers: { 'Content-Type': 'application/json' }, timeout: 15000 }
      );

      await setTokens(data);

      drainRefreshQueue(data.accessToken);

      original.headers['Authorization'] = `Bearer ${data.accessToken}`;
      return api(original);
    } catch (refreshError) {
      drainRefreshQueue(null);

      // Only a definitive rejection of the refresh token ends the session.
      // Network failures / 5xx leave tokens intact so the next request can
      // retry the refresh instead of dumping the user to the login screen.
      const status = (refreshError as AxiosError).response?.status;
      if (status === 401 || status === 403) {
        await forceLogout();
      }

      return Promise.reject(error);
    } finally {
      isRefreshing = false;
    }
  }
);

async function forceLogout(): Promise<void> {
  // Lazy import: session.ts also imports api.ts for the revoke call.
  const { performLogout } = await import('./session');
  await performLogout({ revoke: false });
}

// ─── Retry on network errors and 5xx — idempotent (GET) requests only ───
// Retrying POST/PATCH/DELETE after a timeout can duplicate side effects
// (e.g. a second order): those surface the error to the caller instead.
const RETRY_MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 1000;

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as InternalAxiosRequestConfig & { _retryCount?: number };

    if (!config || (config.method ?? 'get').toLowerCase() !== 'get') {
      return Promise.reject(error);
    }

    const status = error.response?.status;
    const isNetworkError = !error.response;
    const isServerError = status !== undefined && status >= 500;

    if (!isNetworkError && !isServerError) {
      return Promise.reject(error);
    }

    config._retryCount = (config._retryCount ?? 0) + 1;

    if (config._retryCount > RETRY_MAX_ATTEMPTS) {
      return Promise.reject(error);
    }

    const backoff = RETRY_BASE_DELAY_MS * Math.pow(2, config._retryCount - 1); // 1s → 2s → 4s
    await new Promise<void>((resolve) => setTimeout(resolve, backoff));

    return api(config);
  }
);

// ─── Wire → view-model mappers ───
// The backend serves @zarify/shared-types shapes: list rows carry thumbnailUrl
// and category names; details add media[] and description. The legacy `stock`
// int is always 0 — purchasability is `status === 'ACTIVE'`.

// Exported for unit tests (behavior unchanged).
export function mapListItem(p: ProductListItemWire): Product {
  return {
    id: p.id,
    name: p.name,
    nameLang: p.nameLang,
    sku: p.sku ?? '',
    description: '',
    price: Number(p.basePrice ?? 0),
    images: p.thumbnailUrl ? [p.thumbnailUrl] : [],
    category: p.subcategoryName ?? p.categoryName ?? '',
    status: p.status,
    inStock: p.status === 'ACTIVE',
    minOrderQty: p.minOrderQty ?? 1,
    weightKg: null,
    volumeM3: null,
    priceTiers: p.priceTiers ?? [],
    rating: typeof p.rating === 'number' ? p.rating : null,
    ratingCount: p.ratingCount ?? 0,
  };
}

// Exported for unit tests (behavior unchanged).
export function mapDetail(p: ProductDetailWire): Product {
  const sorted = [...(p.media ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const photos = sorted.filter((m) => m.type === 'photo').map((m) => m.url);
  return {
    ...mapListItem(p),
    description: p.description ?? '',
    descriptionLang: p.descriptionLang,
    images: photos.length > 0 ? photos : p.thumbnailUrl ? [p.thumbnailUrl] : [],
    media: sorted.map((m) => ({ url: m.url, type: m.type === 'video' ? 'video' : 'photo' })),
    weightKg: p.weightKg,
    volumeM3: p.volumeM3,
  };
}

// UI sort options → backend sortBy/sortOrder (ValidationPipe whitelists params,
// so unknown keys like a raw `sort` would 400 the request).
export const SORT_PARAMS: Record<SortOption, { sortBy?: string; sortOrder?: 'asc' | 'desc' }> = {
  newest: { sortBy: 'createdAt', sortOrder: 'desc' },
  price_asc: { sortBy: 'basePrice', sortOrder: 'asc' },
  price_desc: { sortBy: 'basePrice', sortOrder: 'desc' },
};

// ─── Company registers (business sign-up) ───

export const registryApi = {
  lookupCompany: async (country: SignupCountry, taxId: string): Promise<CompanyLookupResponse> => {
    const res = await api.get<CompanyLookupResponse>('/registry/company', { params: { country, taxId } });
    return res.data;
  },
};

// ─── Auth / profile ───

export const authApi = {
  login: async (dto: LoginDto): Promise<AuthTokens> => {
    const res = await api.post<AuthTokens>('/auth/login', dto);
    return res.data;
  },
  /** Creates a PENDING buyer — no tokens until staff approve. */
  register: async (dto: RegisterDto): Promise<RegisterPendingResponse> => {
    const res = await api.post<RegisterPendingResponse>('/auth/register', dto);
    return res.data;
  },
  /**
   * Pre-account shop photos (multipart `files`). Camera captures on device;
   * returns public URLs for POST /auth/register or /auth/resubmit.
   */
  uploadRegisterPhotos: async (uris: string[]): Promise<string[]> => {
    const body = new FormData();
    uris.forEach((uri, index) => {
      body.append('files', {
        uri,
        name: `shop-${index}.jpg`,
        type: 'image/jpeg',
      } as unknown as Blob);
    });
    const res = await api.post<{ urls: string[] }>('/auth/register/photos', body, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return res.data.urls;
  },
  registrationMeta: async (country: SignupCountry): Promise<RegistrationMetaResponse> => {
    const res = await api.get<RegistrationMetaResponse>('/auth/registration-meta', {
      params: { country },
    });
    return res.data;
  },
  resubmit: async (dto: ResubmitRegistrationDto): Promise<RegisterPendingResponse> => {
    const res = await api.post<RegisterPendingResponse>('/auth/resubmit', dto);
    return res.data;
  },
  /** Withdraws a registration that is not approved and deletes the account (no session needed). */
  cancelRegistration: async (dto: CancelRegistrationDto): Promise<void> => {
    await api.post('/auth/cancel-registration', dto);
  },
  logout: async (refreshToken: string): Promise<void> => {
    await api.post('/auth/logout', { refreshToken });
  },
  /** On success the API ends every session of the user, this one included. */
  changePassword: async ({ currentPassword, newPassword, confirmPassword }: ChangePasswordDto): Promise<void> => {
    // Exactly these three: the API's ValidationPipe refuses any other field.
    await api.post('/auth/change-password', { currentPassword, newPassword, confirmPassword });
  },
  /**
   * Deletes the buyer's own account; the current password confirms it. On
   * success the API has erased the personal data and ended every session.
   */
  deleteAccount: async (password: string): Promise<void> => {
    await api.post('/profile/delete-account', { password });
  },
  me: async (): Promise<UserProfile> => {
    const res = await api.get<UserProfile>('/profile');
    return res.data;
  },
  updateProfile: async (dto: Partial<Pick<UserProfile, 'fullName' | 'companyName' | 'phone' | 'inn' | 'kpp' | 'legalName'>>): Promise<UserProfile> => {
    const res = await api.patch<UserProfile>('/profile', dto);
    return res.data;
  },
  /**
   * Upload or replace the signed-in user's profile picture. `uri` is a local
   * file from the image picker; the field name must stay `image` (API).
   */
  setAvatar: async (uri: string, mimeType = 'image/jpeg', fileName = 'avatar.jpg'): Promise<UserProfile> => {
    const body = new FormData();
    body.append('image', { uri, name: fileName, type: mimeType } as unknown as Blob);
    const res = await api.post<UserProfile>('/profile/avatar', body, {
      // Drop the JSON default so RN sets the multipart boundary.
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
    return res.data;
  },
  removeAvatar: async (): Promise<UserProfile> => {
    const res = await api.delete<UserProfile>('/profile/avatar');
    return res.data;
  },
};

/** Why POST /auth/change-password refused the change, read from its answer. */
export function changePasswordFailure(error: unknown): PasswordChangeProblem {
  if (!axios.isAxiosError(error)) return 'unknown';
  return changePasswordProblem(error.response?.status, error.response?.data);
}

/** Why POST /profile/delete-account refused the deletion (and which orders block it). */
export function deleteAccountFailure(error: unknown): AccountDeletionFailure {
  if (!axios.isAxiosError(error)) return { problem: 'unknown', orders: [] };
  return accountDeletionFailure(error.response?.status, error.response?.data);
}

/** Why POST /auth/cancel-registration was refused. */
export function cancelRegistrationFailure(error: unknown): RegistrationCancelFailure {
  if (!axios.isAxiosError(error)) return { problem: 'unknown', orders: [] };
  return registrationCancelFailure(error.response?.status, error.response?.data);
}

// ─── Products / categories ───

export const productsApi = {
  list: async (params?: {
    page?: number;
    pageSize?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    subcategoryId?: string;
    subSubcategoryId?: string;
    sort?: SortOption;
  }): Promise<{ products: Product[]; total: number }> => {
    const { sort, limit, ...rest } = params ?? {};
    const query = {
      ...rest,
      pageSize: limit ?? rest.pageSize,
      ...(sort ? SORT_PARAMS[sort] : {}),
    };
    const res = await api.get<{ data: ProductListItemWire[]; meta?: { total: number } }>(
      '/products',
      { params: query }
    );
    const products = (res.data.data ?? []).map(mapListItem);
    return { products, total: res.data.meta?.total ?? products.length };
  },
  get: async (id: string): Promise<Product> => {
    const res = await api.get<ProductDetailWire>(`/products/${id}`);
    return mapDetail(res.data);
  },
  /** Rate a product 1–5 after an order with it was delivered; repeat to change the rating. */
  rate: async (productId: string, value: number): Promise<ProductRatingResult> => {
    const res = await api.put<ProductRatingResult>(`/products/${productId}/rating`, { value });
    return res.data;
  },
};

export const categoriesApi = {
  list: async (): Promise<Category[]> => {
    const res = await api.get<Category[]>('/categories');
    return Array.isArray(res.data) ? res.data : [];
  },
};

export const contactsApi = {
  /** The messengers behind the «Написать» button; empty ones are null. */
  get: async (): Promise<ContactChannels> => {
    const res = await api.get<ContactChannels>('/contacts');
    return res.data;
  },
};

export const bannersApi = {
  /** The home banners live now for the app language. */
  list: async (): Promise<HomeBanner[]> => {
    const res = await api.get<HomeBanner[]>('/banners');
    return Array.isArray(res.data) ? res.data : [];
  },
};

// ─── Currency (display conversion; charging stays in RUB) ───

export interface CbrRatesResponse {
  date: string;
  updatedAt: string;
  source: string;
  rates: Array<{ code: string; name: string; rateToRub: number; rateToCny: number; payable: boolean }>;
}

export const currencyApi = {
  cbr: async (): Promise<CbrRatesResponse> => {
    const res = await api.get<CbrRatesResponse>('/currency/cbr');
    return res.data;
  },
};

// ─── Server cart (source of truth for order creation) ───
// POST /orders builds the order from the SERVER-side cart, so checkout must
// sync the local cart up before creating the order.

export const cartApi = {
  get: async (): Promise<ServerCartView> => {
    const res = await api.get<ServerCartView>('/cart');
    return res.data;
  },
  addItem: async (productId: string, quantity: number, variantId?: string): Promise<void> => {
    await api.post('/cart', { productId, quantity, ...(variantId ? { variantId } : {}) });
  },
  clear: async (): Promise<void> => {
    await api.delete('/cart');
  },
  /** Replace the server cart with the local cart's contents. */
  syncFromLocal: async (items: CartItem[]): Promise<ServerCartView> => {
    await cartApi.clear();
    for (const item of items) {
      await cartApi.addItem(item.product.id, item.quantity);
    }
    return cartApi.get();
  },
};

// ─── Addresses ───

export const addressApi = {
  list: async (): Promise<Address[]> => {
    const res = await api.get<Address[]>('/addresses');
    return Array.isArray(res.data) ? res.data : [];
  },
  create: async (dto: Omit<Address, 'id'>): Promise<Address> => {
    const res = await api.post<Address>('/addresses', dto);
    return res.data;
  },
  update: async (id: string, dto: Partial<Omit<Address, 'id'>>): Promise<Address> => {
    const res = await api.patch<Address>(`/addresses/${id}`, dto);
    return res.data;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/addresses/${id}`);
  },
  /** Standardised suggestions for the address form (DaData, through the API). */
  suggest: async (country: Country, q: string): Promise<AddressSuggestResponse> => {
    const res = await api.get<AddressSuggestResponse>('/addresses/suggest', { params: { country, q } });
    return res.data;
  },
  /** The chosen suggestion in full, with coordinates: `q` is its unrestricted value. */
  resolve: async (country: Country, q: string): Promise<AddressResolveResponse> => {
    const res = await api.get<AddressResolveResponse>('/addresses/resolve', { params: { country, q } });
    return res.data;
  },
};

// ─── Delivery ───

export const deliveryApi = {
  /**
   * The server cart priced to one of the buyer's addresses, per transport,
   * one shipment per warehouse. Order creation runs the same calculation.
   */
  quote: async (addressId: string): Promise<DeliveryQuote> => {
    const res = await api.post<DeliveryQuote>('/delivery/quote', { addressId });
    return res.data;
  },
  tariffs: async (): Promise<DeliveryTariff[]> => {
    const res = await api.get<DeliveryTariff[]>('/delivery/tariffs');
    return Array.isArray(res.data) ? res.data : [];
  },
  calculate: async (params: {
    country: Country;
    deliveryType: DeliveryType;
    totalWeightKg: number;
    totalVolumeM3: number;
  }): Promise<DeliveryCalcResult> => {
    const res = await api.post<DeliveryCalcResult>('/delivery/calculate', params);
    return res.data;
  },
};

// ─── Orders ───

export const ordersApi = {
  list: async (): Promise<OrderListItem[]> => {
    const res = await api.get<{ data: OrderListItem[] } | OrderListItem[]>('/orders');
    return Array.isArray(res.data) ? res.data : res.data.data ?? [];
  },
  get: async (id: string): Promise<OrderDetail> => {
    const res = await api.get<OrderDetail>(`/orders/${id}`);
    return res.data;
  },
  create: async (dto: CreateOrderDto): Promise<OrderDetail> => {
    const res = await api.post<OrderDetail>('/orders', dto);
    return res.data;
  },
};

// ─── Payments ───
// The server computes every amount from the order's stage; the client only
// chooses a method and where the hosted checkout sends the buyer back.

export const paymentsApi = {
  methods: async (orderId: string): Promise<PaymentMethodOption[]> => {
    const res = await api.get<PaymentMethodOption[]>(`/orders/${orderId}/payment-methods`);
    return Array.isArray(res.data) ? res.data : [];
  },
  create: async (
    orderId: string,
    dto: { methodCode: string; returnUrl?: string },
  ): Promise<CreatedPayment> => {
    const res = await api.post<CreatedPayment>(`/orders/${orderId}/payments`, dto);
    return res.data;
  },
  get: async (orderId: string, paymentId: string): Promise<PaymentView> => {
    const res = await api.get<PaymentView>(`/orders/${orderId}/payments/${paymentId}`);
    return res.data;
  },
};

// ─── Notifications (in-app) ───

export const notificationsApi = {
  list: async (): Promise<NotificationItem[]> => {
    const res = await api.get<NotificationItem[]>('/notifications');
    return Array.isArray(res.data) ? res.data : [];
  },
  unreadCount: async (): Promise<number> => {
    const res = await api.get<{ count: number }>('/notifications/unread-count');
    return res.data?.count ?? 0;
  },
  markRead: async (id: string): Promise<void> => {
    await api.patch(`/notifications/${id}/read`);
  },
  markAllRead: async (): Promise<void> => {
    await api.post('/notifications/read-all');
  },
};

// ─── Chat (REST side; realtime lives in socket.ts) ───

export const chatApi = {
  threads: async (): Promise<ChatThread[]> => {
    const res = await api.get<ChatThread[]>('/chat/threads');
    return Array.isArray(res.data) ? res.data : [];
  },
  messages: async (partnerId: string): Promise<ChatMessage[]> => {
    const res = await api.get<ChatMessage[]>(`/chat/messages/${partnerId}`);
    return Array.isArray(res.data) ? res.data : [];
  },
};

export default api;
