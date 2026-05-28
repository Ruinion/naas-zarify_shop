export interface PriceTier {
  minQty: number;
  price: number;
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
  priceTiers?: PriceTier[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface CartItem {
  id: string;
  product: Product;
  quantity: number;
}

export interface Order {
  id: string;
  items: CartItem[];
  total: number;
  status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
  createdAt: string;
  address: Address;
}

export interface Address {
  id: string;
  label?: string;
  street: string;
  city: string;
  country: string;
  postalCode: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  meta?: {
    total: number;
    page: number;
    limit: number;
  };
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto {
  name: string;
  email: string;
  password: string;
  phone?: string;
}

export interface DeliveryTariff {
  id: string;
  name: string;
  price: number;
  estimatedDays: number;
}

export interface CheckoutDto {
  addressId: string;
  deliveryTariffId: string;
  paymentMethod: 'mock' | 'card' | 'cash';
  items: Array<{ productId: string; quantity: number }>;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  senderId: string;
  createdAt: string;
}

export interface Currency {
  code: string;
  symbol: string;
  rate: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface Review {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string; // ISO-8601
}

export interface CreateReviewDto {
  rating: number;
  comment: string;
}
