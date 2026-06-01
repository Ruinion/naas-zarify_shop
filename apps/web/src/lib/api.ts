import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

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
  return config;
});

let isRefreshing = false;
let refreshQueue: Array<(token: string | null) => void> = [];

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    if (error.response?.status !== 401 || original?._retry) {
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
      const { data } = await axios.post<AuthTokens>(`${API_URL}/auth/refresh`, { refreshToken: rt });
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

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface User {
  id: string;
  email: string;
  role: string;
  fullName?: string;
  companyName?: string;
  phone?: string;
  language?: string;
  currency?: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  images: string[];
  category: string;
  stock: number;
  rating: number;
  reviewCount: number;
  minOrderQty?: number;
  priceTiers?: { minQty: number; price: number }[];
}

export interface Subcategory {
  id: string;
  categoryId: string;
  name: string;
  iconUrl?: string | null;
  sortOrder?: number;
}

export interface Category {
  id: string;
  name: string;
  slug?: string;
  iconUrl?: string | null;
  sortOrder?: number;
  subcategories?: Subcategory[];
}

export interface CartItem {
  id: string;
  productId: string;
  quantity: number;
  product?: Product;
}

export interface Address {
  id: string;
  label: string;
  city: string;
  street: string;
  building: string;
  apartment?: string;
  zip?: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  name: string;
  sku: string;
  quantity: number;
  unitPrice: string;
  total: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: string;
  deliveryCost: string;
  total: string;
  createdAt: string;
  items: OrderItem[];
}

export interface DeliveryTariff {
  id: string;
  country: string;
  deliveryType: string;
  ratePerKg: string;
  ratePerM3: string;
  fixedFee: string;
  createdAt: string;
  updatedAt: string;
}

// API functions

export const authApi = {
  login: async (email: string, password: string): Promise<AuthTokens> => {
    const res = await api.post<AuthTokens>('/auth/login', { email, password });
    return res.data;
  },
  register: async (dto: { email: string; password: string; fullName?: string; phone?: string; companyName?: string }): Promise<AuthTokens> => {
    const res = await api.post<AuthTokens>('/auth/register', dto);
    return res.data;
  },
  me: async (): Promise<User> => {
    const res = await api.get<User>('/profile');
    return res.data;
  },
};

export const productsApi = {
  list: async (params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    categoryId?: string;
    subcategoryId?: string;
  }): Promise<{ products: Product[]; total: number }> => {
    const res = await api.get<{ data: any[]; meta: { total: number } }>('/products', { params });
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
    const res = await api.get<any>(`/products/${id}`);
    const p = res.data;
    return {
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
    };
  },
};

export const categoriesApi = {
  list: async (): Promise<Category[]> => {
    const res = await api.get<Category[]>('/categories');
    return Array.isArray(res.data) ? res.data : [];
  },
};

export const cartApi = {
  get: async (): Promise<CartItem[]> => {
    const res = await api.get<CartItem[]>('/cart');
    return Array.isArray(res.data) ? res.data : [];
  },
  addItem: async (productId: string, quantity: number): Promise<CartItem> => {
    const res = await api.post<CartItem>('/cart', { productId, quantity });
    return res.data;
  },
  updateItem: async (itemId: string, quantity: number): Promise<CartItem> => {
    const res = await api.patch<CartItem>(`/cart/${itemId}`, { quantity });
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
  list: async (): Promise<Order[]> => {
    const res = await api.get<Order[] | { data: Order[] }>('/orders');
    return Array.isArray(res.data) ? res.data : (res.data as { data: Order[] }).data ?? [];
  },
  get: async (id: string): Promise<Order> => {
    const res = await api.get<Order>(`/orders/${id}`);
    return res.data;
  },
  create: async (dto: { addressId: string; country: string; deliveryType: string }): Promise<Order> => {
    const res = await api.post<Order>('/orders', dto);
    return res.data;
  },
};

export const addressApi = {
  list: async (): Promise<Address[]> => {
    const res = await api.get<Address[]>('/addresses');
    return Array.isArray(res.data) ? res.data : [];
  },
  create: async (dto: Omit<Address, 'id'>): Promise<Address> => {
    const res = await api.post<Address>('/addresses', dto);
    return res.data;
  },
  update: async (id: string, dto: Partial<Address>): Promise<Address> => {
    const res = await api.patch<Address>(`/addresses/${id}`, dto);
    return res.data;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/addresses/${id}`);
  },
};

export const deliveryApi = {
  tariffs: async (): Promise<DeliveryTariff[]> => {
    const res = await api.get<DeliveryTariff[]>('/delivery/tariffs');
    return Array.isArray(res.data) ? res.data : [];
  },
};

export default api;
