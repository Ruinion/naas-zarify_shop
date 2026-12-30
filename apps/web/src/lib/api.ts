import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import {
  NOT_WHOLE_LOTS,
  NO_EXCHANGE_RATE,
  accountDeletionFailure,
  changePasswordProblem,
  checksCredentials,
  registrationCancelFailure,
  type AccountDeletionFailure,
  type CancelRegistrationDto,
  type ChangePasswordDto,
  type PasswordChangeProblem,
  type RegistrationCancelFailure,
} from '@zarify/shared-types';
import { getContentLocale } from '@/lib/i18n';
import type {
  AddressDto,
  AddressResolveResponse,
  AddressSuggestResponse,
  AuthTokens as SharedAuthTokens,
  CartView,
  CartViewItem,
  CategoryItem,
  ChatMessageView,
  ChatThread,
  CompanyLookupResponse,
  ContactChannels,
  Country,
  HomeBanner,
  CreatedPayment,
  CreatePaymentDto,
  DashboardMetrics,
  DeliveryCalcResult,
  DeliveryQuote,
  DeliveryTariffDto,
  DeliveryType,
  NotificationItem,
  OrderDetail,
  OrderListItem,
  OrderItemView,
  PaymentMethodOption,
  PaymentView,
  ProductDetail,
  ProductListItem,
  ProductRatingResult,
  RegisterDto,
  RegisterPendingResponse,
  RegistrationMetaResponse,
  ResubmitRegistrationDto,
  SignupCountry,
  SubcategoryItem,
  SubSubcategoryItem,
  TopProductItem,
  UserProfile,
} from '@zarify/shared-types';

// Re-export the canonical types from the shared contract so consumers keep
// their `from '@/lib/api'` imports unchanged.
export type {
  AddressDto,
  CategoryItem,
  ChatMessageView,
  ChatThread,
  DashboardMetrics,
  DeliveryCalcResult,
  DeliveryOptionQuote,
  DeliveryQuote,
  DeliveryTariffDto,
  NotificationItem,
  PriceTierItem,
  ProductDetail,
  ProductListItem,
  OrderListItem,
  OrderDetail,
  OrderItemView,
  CartView,
  CartViewItem,
  SubcategoryItem,
  SubSubcategoryItem,
  TopProductItem,
  UserProfile,
  BankTransferInstructions,
  CreatedPayment,
  OrderPaymentSummary,
  PaymentAction,
  PaymentMethodOption,
  PaymentStage,
  PaymentView,
} from '@zarify/shared-types';
/** Back-compat alias used by catalog cards, cart store, and other list-shape consumers. */
export type Product = ProductListItem;
/** Back-compat alias — the union of list/detail order shapes covers all existing call sites. */
export type Order = OrderDetail;
/** Back-compat alias for the wire shape of an order line item. */
export type OrderItem = OrderItemView;
/** Back-compat alias for the wire shape of a cart line item. */
export type CartItem = CartViewItem;
/** Back-compat alias for the wire shape of a saved address. */
export type Address = AddressDto;
/** Back-compat alias for the authenticated user profile. */
export type User = UserProfile;
/** Back-compat alias for a catalog category (with nested subcategories). */
export type Category = CategoryItem;
/** Back-compat alias for a catalog subcategory (level 2). */
export type Subcategory = SubcategoryItem;
/** Back-compat alias for a delivery tariff row. */
export type DeliveryTariff = DeliveryTariffDto;
/** Back-compat alias for a notification row. */
export type Notification = NotificationItem;

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('access_token');
}

function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('refresh_token');
}

export function setTokens(tokens: AuthTokens) {
  localStorage.setItem('access_token', tokens.accessToken);
  localStorage.setItem('refresh_token', tokens.refreshToken);
}

export function clearTokens() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
}

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // Category, product and cart text is resolved by the API per request. Read
  // here rather than captured at call sites, because the buyer can switch
  // locale without a reload.
  config.headers['Accept-Language'] = getContentLocale();
  return config;
});

let isRefreshing = false;
let refreshQueue: Array<(token: string | null) => void> = [];

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    if (error.response?.status !== 401 || original?._retry || checksCredentials(original?.url)) {
      return Promise.reject(error);
    }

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
      const rt = getRefreshToken();
      if (!rt) throw new Error('no_refresh_token');
      // Same timeout as the client: a stalled refresh must not hang loadUser().
      const { data } = await axios.post<AuthTokens>(
        `${API_URL}/auth/refresh`,
        { refreshToken: rt },
        { timeout: api.defaults.timeout },
      );
      setTokens(data);
      refreshQueue.forEach((cb) => cb(data.accessToken));
      refreshQueue = [];
      original.headers['Authorization'] = `Bearer ${data.accessToken}`;
      return api(original);
    } catch {
      refreshQueue.forEach((cb) => cb(null));
      refreshQueue = [];
      clearTokens();
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return Promise.reject(error);
    } finally {
      isRefreshing = false;
    }
  },
);

// Types

/**
 * Wire shape of the JWT pair returned by /auth/login, /auth/register, and
 * /auth/refresh. Matches shared-types `AuthTokens` exactly; aliased so existing
 * `import { AuthTokens } from '@/lib/api'` call sites keep working.
 */
export type AuthTokens = SharedAuthTokens;

// API functions

export const authApi = {
  login: async (email: string, password: string): Promise<AuthTokens> => {
    const res = await api.post<AuthTokens>('/auth/login', { email, password });
    return res.data;
  },
  /** Creates a PENDING buyer — no tokens until staff approve. */
  register: async (dto: RegisterDto): Promise<RegisterPendingResponse> => {
    const res = await api.post<RegisterPendingResponse>('/auth/register', dto);
    return res.data;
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
  me: async (): Promise<UserProfile> => {
    const res = await api.get<UserProfile>('/profile');
    return res.data;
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
  /** Upload or replace the signed-in user's profile picture (`image` field). */
  setAvatar: async (file: File): Promise<UserProfile> => {
    const body = new FormData();
    body.append('image', file);
    const res = await api.post<UserProfile>('/profile/avatar', body, {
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
export function changePasswordFailure(err: unknown): PasswordChangeProblem {
  if (!axios.isAxiosError(err)) return 'unknown';
  return changePasswordProblem(err.response?.status, err.response?.data);
}

/** Why POST /profile/delete-account refused the deletion (and which orders block it). */
export function deleteAccountFailure(err: unknown): AccountDeletionFailure {
  if (!axios.isAxiosError(err)) return { problem: 'unknown', orders: [] };
  return accountDeletionFailure(err.response?.status, err.response?.data);
}

/** Why POST /auth/cancel-registration was refused. */
export function cancelRegistrationFailure(err: unknown): RegistrationCancelFailure {
  if (!axios.isAxiosError(err)) return { problem: 'unknown', orders: [] };
  return registrationCancelFailure(err.response?.status, err.response?.data);
}

/** State company registers (business sign-up). */
export const registryApi = {
  lookupCompany: async (country: SignupCountry, taxId: string): Promise<CompanyLookupResponse> => {
    const res = await api.get<CompanyLookupResponse>('/registry/company', { params: { country, taxId } });
    return res.data;
  },
};

/** HTTP status and the API's machine-readable `code` of a failed request. */
export function apiErrorInfo(err: unknown): { status?: number; code?: string } {
  if (!axios.isAxiosError(err)) return {};
  const data = err.response?.data as { code?: unknown } | undefined;
  return { status: err.response?.status, code: typeof data?.code === 'string' ? data.code : undefined };
}

/**
 * The i18n key for a failed POST /orders: the API's own reason when it is one
 * the buyer can act on (a line between lots, no exchange rate yet), else `fallback`.
 */
export function orderFailureKey(err: unknown, fallback: string): string {
  const { code } = apiErrorInfo(err);
  if (code === NOT_WHOLE_LOTS) return 'shell.checkoutLotsError';
  if (code === NO_EXCHANGE_RATE) return 'shell.checkoutNoRate';
  return fallback;
}

export interface FilterOptionValue {
  id: string;
  /** English — the characteristic tables' base column. */
  value: string;
  valueRu: string | null;
  valueTr: string | null;
  /** Absent from APIs older than the Spanish release. */
  valueFa?: string | null;
  valueEs?: string | null;
  sortOrder: number;
}

export interface FilterOption {
  id: string;
  /** English — the characteristic tables' base column. */
  name: string;
  nameRu: string | null;
  nameTr: string | null;
  nameFa?: string | null;
  nameEs?: string | null;
  sortOrder: number;
  values: FilterOptionValue[];
}

export interface ProductFilterOptions {
  attributes: FilterOption[];
  variants: FilterOption[];
}

/** Catalog sort options shared with the app's SortPills. */
export type SortOption = 'newest' | 'price_asc' | 'price_desc';

const SORT_PARAMS: Record<SortOption, { sortBy: string; sortOrder: 'asc' | 'desc' }> = {
  newest: { sortBy: 'createdAt', sortOrder: 'desc' },
  price_asc: { sortBy: 'basePrice', sortOrder: 'asc' },
  price_desc: { sortBy: 'basePrice', sortOrder: 'desc' },
};

export interface ProductListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  categoryId?: string;
  subcategoryId?: string;
  subSubcategoryId?: string;
  characteristicValueIds?: string[];
  sort?: SortOption;
}

export const productsApi = {
  list: async (params?: ProductListParams): Promise<{ products: ProductListItem[]; total: number }> => {
    // Backend accepts repeated params or CSV — use CSV to keep URLs compact.
    const { sort, ...rest } = params ?? {};
    const flat: Record<string, unknown> | undefined = params
      ? {
          ...rest,
          ...(sort ? SORT_PARAMS[sort] : {}),
          characteristicValueIds:
            rest.characteristicValueIds && rest.characteristicValueIds.length > 0
              ? rest.characteristicValueIds.join(',')
              : undefined,
        }
      : undefined;
    const res = await api.get<{ data: ProductListItem[]; meta: { total: number } }>(
      '/products',
      { params: flat },
    );
    return { products: res.data.data ?? [], total: res.data.meta?.total ?? 0 };
  },
  filterOptions: async (scope?: {
    categoryId?: string;
    subcategoryId?: string;
    subSubcategoryId?: string;
  }): Promise<ProductFilterOptions> => {
    const res = await api.get<ProductFilterOptions>('/products/filter-options', {
      params: scope,
    });
    return res.data;
  },
  get: async (id: string): Promise<ProductDetail> => {
    const res = await api.get<ProductDetail>(`/products/${id}`);
    return res.data;
  },
  /** Rate a product 1–5 after an order with it was delivered; repeat to change the rating. */
  rate: async (productId: string, value: number): Promise<ProductRatingResult> => {
    const res = await api.put<ProductRatingResult>(`/products/${productId}/rating`, { value });
    return res.data;
  },
};

export const categoriesApi = {
  list: async (): Promise<CategoryItem[]> => {
    const res = await api.get<CategoryItem[]>('/categories');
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
  /** The banners live now for the storefront language. */
  list: async (): Promise<HomeBanner[]> => {
    const res = await api.get<HomeBanner[]>('/banners');
    return Array.isArray(res.data) ? res.data : [];
  },
};

export const cartApi = {
  /** API now returns the full CartView (items with nested ProductListItem + totals). */
  get: async (): Promise<CartView> => {
    const res = await api.get<CartView>('/cart');
    return res.data;
  },
  addItem: async (productId: string, quantity: number, variantId?: string): Promise<CartView> => {
    const res = await api.post<CartView>('/cart', { productId, quantity, ...(variantId && { variantId }) });
    return res.data;
  },
  updateItem: async (itemId: string, quantity: number): Promise<CartView> => {
    const res = await api.patch<CartView>(`/cart/${itemId}`, { quantity });
    return res.data;
  },
  removeItem: async (itemId: string): Promise<void> => {
    await api.delete(`/cart/${itemId}`);
  },
  clear: async (): Promise<void> => {
    await api.delete('/cart');
  },
};

export const ordersApi = {
  list: async (): Promise<OrderListItem[]> => {
    // API now emits OrderListItem[] directly via apps/api orders.mapper.
    const res = await api.get<OrderListItem[] | { data: OrderListItem[] }>('/orders');
    return Array.isArray(res.data) ? res.data : res.data.data ?? [];
  },
  get: async (id: string): Promise<OrderDetail> => {
    const res = await api.get<OrderDetail>(`/orders/${id}`);
    return res.data;
  },
  /** The server takes the country (the payment region) from the address itself. */
  create: async (dto: { addressId: string; deliveryType: string }): Promise<OrderDetail> => {
    const res = await api.post<OrderDetail>('/orders', dto);
    return res.data;
  },
};

// The server computes every amount from the order's stage; the client only
// chooses a method and where the hosted checkout sends the buyer back.
export const paymentsApi = {
  methods: async (orderId: string): Promise<PaymentMethodOption[]> => {
    const res = await api.get<PaymentMethodOption[]>(`/orders/${orderId}/payment-methods`);
    return Array.isArray(res.data) ? res.data : [];
  },
  create: async (orderId: string, dto: CreatePaymentDto): Promise<CreatedPayment> => {
    const res = await api.post<CreatedPayment>(`/orders/${orderId}/payments`, dto);
    return res.data;
  },
  get: async (orderId: string, paymentId: string): Promise<PaymentView> => {
    const res = await api.get<PaymentView>(`/orders/${orderId}/payments/${paymentId}`);
    return res.data;
  },
};

export const addressApi = {
  list: async (): Promise<AddressDto[]> => {
    const res = await api.get<AddressDto[]>('/addresses');
    return Array.isArray(res.data) ? res.data : [];
  },
  create: async (dto: Omit<AddressDto, 'id'>): Promise<AddressDto> => {
    const res = await api.post<AddressDto>('/addresses', dto);
    return res.data;
  },
  update: async (id: string, dto: Partial<AddressDto>): Promise<AddressDto> => {
    const res = await api.patch<AddressDto>(`/addresses/${id}`, dto);
    return res.data;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/addresses/${id}`);
  },
  /** Standardised suggestions for the address form (DaData, via the API). */
  suggest: async (country: AddressDto['country'], q: string): Promise<AddressSuggestResponse> => {
    const res = await api.get<AddressSuggestResponse>('/addresses/suggest', { params: { country, q } });
    return res.data;
  },
  /** The chosen suggestion in full, with coordinates: `q` is its unrestricted value. */
  resolve: async (country: AddressDto['country'], q: string): Promise<AddressResolveResponse> => {
    const res = await api.get<AddressResolveResponse>('/addresses/resolve', { params: { country, q } });
    return res.data;
  },
};

export const deliveryApi = {
  /**
   * Prices the signed-in buyer's server cart to one of their addresses, for
   * every transport — one shipment per warehouse the goods leave from. This
   * is the same calculation order creation runs, so the price shown is the
   * price the order gets.
   */
  quote: async (addressId: string): Promise<DeliveryQuote> => {
    const res = await api.post<DeliveryQuote>('/delivery/quote', { addressId });
    return res.data;
  },
  tariffs: async (): Promise<DeliveryTariffDto[]> => {
    const res = await api.get<DeliveryTariffDto[]>('/delivery/tariffs');
    return Array.isArray(res.data) ? res.data : [];
  },
  /** Prices one shipment: the larger of the weight and volume costs plus the fixed fee. */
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

export const chatApi = {
  threads: async (): Promise<ChatThread[]> => {
    const res = await api.get<ChatThread[]>('/chat/threads');
    return Array.isArray(res.data) ? res.data : [];
  },
  /** History with a partner; the server marks their messages read on read. */
  messages: async (partnerId: string): Promise<ChatMessageView[]> => {
    const res = await api.get<ChatMessageView[]>(`/chat/messages/${partnerId}`);
    return Array.isArray(res.data) ? res.data : [];
  },
};

export const notificationsApi = {
  list: async (): Promise<NotificationItem[]> => {
    const res = await api.get<NotificationItem[]>('/notifications');
    return Array.isArray(res.data) ? res.data : [];
  },
  unreadCount: async (): Promise<number> => {
    const res = await api.get<{ count: number }>('/notifications/unread-count');
    return res.data.count ?? 0;
  },
  markRead: async (id: string): Promise<void> => {
    await api.patch(`/notifications/${id}/read`);
  },
  markAllRead: async (): Promise<void> => {
    await api.post('/notifications/read-all');
  },
};

export default api;
