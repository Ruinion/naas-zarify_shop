import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { CONFIG } from './config';
import { getAccessToken, getRefreshToken, setTokens, clearTokens } from './auth';
import type {
  Product, User, AuthTokens, LoginDto, RegisterDto,
  CartItem, Order, Address, DeliveryTariff, CheckoutDto,
  Category, Review, CreateReviewDto,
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
  return config;
});

// -- Token refresh with concurrent-request queue --
let isRefreshing = false;
let refreshQueue: Array<(token: string | null) => void> = [];

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status !== 401 || original?._retry) {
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
      if (!refreshToken) throw new Error('no_refresh_token');

      // Use a plain axios call (not `api`) to avoid interceptor loops
      const { data } = await axios.post<AuthTokens>(
        `${CONFIG.API_URL}/auth/refresh`,
        { refreshToken },
        { headers: { 'Content-Type': 'application/json' } }
      );

      await setTokens(data);

      refreshQueue.forEach((cb) => cb(data.accessToken));
      refreshQueue = [];

      original.headers['Authorization'] = `Bearer ${data.accessToken}`;
      return api(original);
    } catch {
      refreshQueue.forEach((cb) => cb(null));
      refreshQueue = [];
      await clearTokens();

      // Lazy import avoids circular-dep / init-order issues
      const { router } = await import('expo-router');
      router.replace('/(auth)/login');

      return Promise.reject(error);
    } finally {
      isRefreshing = false;
    }
  }
);

// -- Retry on network errors and 5xx (max 3 attempts, exponential back-off: 1s / 2s / 4s) --
// 4xx client errors are never retried — they indicate a permanent request problem.
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as InternalAxiosRequestConfig & { _retryCount?: number };

    if (!config) return Promise.reject(error);

    const status = error.response?.status;
    const isNetworkError = !error.response;
    const isServerError = status !== undefined && status >= 500;

    if (!isNetworkError && !isServerError) {
      return Promise.reject(error);
    }

    config._retryCount = (config._retryCount ?? 0) + 1;

    if (config._retryCount > 3) {
      return Promise.reject(error);
    }

    const backoff = 1000 * Math.pow(2, config._retryCount - 1); // 1s → 2s → 4s
    await new Promise<void>((resolve) => setTimeout(resolve, backoff));

    return api(config);
  }
);

// The API returns plain objects / { data: T[], meta: {...} } for lists.
// No { success, data } envelope — just unwrap .data from axios directly.

export const authApi = {
  login: async (dto: LoginDto): Promise<AuthTokens> => {
    const res = await api.post<AuthTokens>('/auth/login', dto);
    return res.data;
  },
  register: async (dto: RegisterDto): Promise<AuthTokens> => {
    const res = await api.post<AuthTokens>('/auth/register', dto);
    return res.data;
  },
  me: async (): Promise<User> => {
    const res = await api.get<User>('/auth/me');
    return res.data;
  },
};

export const productsApi = {
  list: async (params?: {
    page?: number;
    pageSize?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    subcategoryId?: string;
    sort?: 'newest' | 'price_asc' | 'price_desc' | 'rating';
  }): Promise<{ products: Product[]; total: number }> => {
    const { sort: _sort, limit, ...rest } = params ?? {};
    const query = { ...rest, pageSize: limit ?? rest.pageSize };
    const res = await api.get<{ data: any[]; meta: { total: number } }>('/products', { params: query });
    const products: Product[] = (res.data.data ?? []).map((p: any) => ({
      id: p.id,
      name: p.name,
      description: p.description ?? '',
      price: Number(p.basePrice ?? p.price ?? 0),
      images: p.media?.map((m: any) => m.url) ?? p.images ?? [],
      category: p.subcategory?.name ?? p.category ?? '',
      stock: p.stock ?? 0,
      rating: p.rating ?? 0,
      reviewCount: p.reviewCount ?? 0,
      minOrderQty: p.minOrderQty,
      priceTiers: p.priceTiers,
    }));
    return { products, total: res.data.meta?.total ?? 0 };
  },
  get: async (id: string): Promise<Product> => {
    const res = await api.get<Product>(`/products/${id}`);
    return res.data;
  },
};

export const cartApi = {
  get: async (): Promise<CartItem[]> => {
    const res = await api.get<CartItem[]>('/cart');
    return Array.isArray(res.data) ? res.data : [];
  },
  addItem: async (productId: string, quantity: number): Promise<CartItem> => {
    const res = await api.post<CartItem>('/cart/items', { productId, quantity });
    return res.data;
  },
  updateItem: async (itemId: string, quantity: number): Promise<CartItem> => {
    const res = await api.patch<CartItem>(`/cart/items/${itemId}`, { quantity });
    return res.data;
  },
  removeItem: async (itemId: string): Promise<void> => {
    await api.delete(`/cart/items/${itemId}`);
  },
};

export const addressApi = {
  list: async (): Promise<Address[]> => {
    const res = await api.get<Address[]>('/users/addresses');
    return Array.isArray(res.data) ? res.data : [];
  },
  create: async (dto: Omit<Address, 'id'>): Promise<Address> => {
    const res = await api.post<Address>('/users/addresses', dto);
    return res.data;
  },
  update: async (id: string, dto: Partial<Address>): Promise<Address> => {
    const res = await api.patch<Address>(`/users/addresses/${id}`, dto);
    return res.data;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/users/addresses/${id}`);
  },
};

export const deliveryApi = {
  tariffs: async (): Promise<DeliveryTariff[]> => {
    const res = await api.get<DeliveryTariff[]>('/delivery/tariffs');
    return Array.isArray(res.data) ? res.data : [];
  },
  calculate: async (tariffId: string, addressId: string): Promise<{ price: number; estimatedDays: number }> => {
    const res = await api.post<{ price: number; estimatedDays: number }>('/delivery/calculate', { tariffId, addressId });
    return res.data;
  },
};

export const categoriesApi = {
  list: async (): Promise<Category[]> => {
    const res = await api.get<Category[]>('/categories');
    return Array.isArray(res.data) ? res.data : [];
  },
};

export const reviewsApi = {
  list: async (productId: string): Promise<Review[]> => {
    const res = await api.get<Review[]>(`/products/${productId}/reviews`);
    return Array.isArray(res.data) ? res.data : [];
  },
  create: async (productId: string, dto: CreateReviewDto): Promise<Review> => {
    const res = await api.post<Review>(`/products/${productId}/reviews`, dto);
    return res.data;
  },
};

export const ordersApi = {
  list: async (): Promise<Order[]> => {
    const res = await api.get<Order[] | { data: Order[] }>('/orders');
    return Array.isArray(res.data) ? res.data : (res.data as { data: Order[] }).data ?? [];
  },
  get: async (id: string): Promise<Order> => {
    const res = await api.get<Order>(`/orders/${id}`);
    return res.data;
  },
  create: async (dto: CheckoutDto): Promise<Order> => {
    const res = await api.post<Order>('/orders', dto);
    return res.data;
  },
};

export default api;
