// ─── Zarify Shop — Shared Types ───
// Used by: apps/api, apps/admin, apps/mobile

// ─── Enums ───

export enum Role {
  BUYER = 'BUYER',
  MANAGER = 'MANAGER',
  OWNER = 'OWNER',
}

export enum OrderStatus {
  NEW = 'NEW',
  PAID = 'PAID',
  PROCESSING = 'PROCESSING',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
}

export enum DeliveryType {
  TRUCK = 'TRUCK',
  RAILWAY = 'RAILWAY',
  AIR = 'AIR',
}

export enum Country {
  RU = 'RU',
  BY = 'BY',
  TR = 'TR',
}

export enum Language {
  RU = 'RU',
  EN = 'EN',
  TR = 'TR',
}

export enum Currency {
  RUB = 'RUB',
  USD = 'USD',
  TRY = 'TRY',
}

// ─── API Response Wrappers ───

export interface ApiResponse<T> {
  data: T;
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error?: string;
}

// ─── Auth DTOs ───

export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto {
  email: string;
  password: string;
  fullName?: string;
  companyName?: string;
  phone?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface JwtPayload {
  sub: string; // userId
  email: string;
  role: Role;
}

// ─── User / Profile ───

export interface UserProfile {
  id: string;
  email: string;
  role: Role;
  fullName: string | null;
  companyName: string | null;
  phone: string | null;
  inn: string | null;
  kpp: string | null;
  legalName: string | null;
  language: Language;
  currency: Currency;
}

// ─── Address ───

export interface AddressDto {
  id?: string;
  country: Country;
  city: string;
  street: string;
  building?: string;
  apartment?: string;
  zipCode?: string;
  label?: string;
  isPrimary?: boolean;
}

// ─── Product ───

export interface ProductListItem {
  id: string;
  name: string;
  sku: string;
  basePrice: number;
  minOrderQty: number;
  thumbnailUrl: string | null;
  stock: number;
  isActive: boolean;
}

export interface ProductDetail extends ProductListItem {
  description: string | null;
  keywords: string[];
  weightKg: number | null;
  volumeM3: number | null;
  subcategoryId: string;
  media: ProductMediaItem[];
  priceTiers: PriceTierItem[];
}

export interface ProductMediaItem {
  id: string;
  url: string;
  type: 'photo' | 'video';
  sortOrder: number;
}

export interface PriceTierItem {
  minQty: number;
  price: number;
}

// ─── Category ───

export interface CategoryItem {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  subcategories?: SubcategoryItem[];
}

export interface SubcategoryItem {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  categoryId: string;
}

// ─── Cart ───

export interface CartItemDto {
  productId: string;
  quantity: number;
}

export interface CartView {
  items: CartViewItem[];
  subtotal: number;
}

export interface CartViewItem {
  id: string;
  product: ProductListItem;
  quantity: number;
  unitPrice: number;
  total: number;
}

// ─── Order ───

export interface CreateOrderDto {
  addressId: string;
  country: Country;
  deliveryType: DeliveryType;
}

export interface OrderListItem {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  total: number;
  createdAt: string;
  itemCount: number;
}

export interface OrderDetail extends OrderListItem {
  subtotal: number;
  deliveryCost: number;
  country: Country;
  deliveryType: DeliveryType;
  trackingNumber: string | null;
  items: OrderItemView[];
}

export interface OrderItemView {
  name: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

// ─── Delivery ───

export interface DeliveryTariffDto {
  country: Country;
  deliveryType: DeliveryType;
  ratePerKg: number;
  ratePerM3: number;
  fixedFee: number;
}

export interface DeliveryCalcResult {
  country: Country;
  deliveryType: DeliveryType;
  cost: number;
  breakdown: {
    weightCost: number;
    volumeCost: number;
    fixedFee: number;
  };
}

// ─── Dashboard (Owner) ───

export interface DashboardMetrics {
  period: 'day' | 'week' | 'month';
  revenue: number;
  ordersCount: number;
  uniqueBuyers: number;
  newBuyers: number;
  topProducts: TopProductItem[];
}

export interface TopProductItem {
  productId: string;
  name: string;
  totalSold: number;
  revenue: number;
}

// ─── Notification ───

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: 'order_status' | 'new_order' | 'new_message';
  isRead: boolean;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

// ─── Chat ───

export interface ChatMessageDto {
  receiverId: string;
  text: string;
}

export interface ChatMessageView {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  isRead: boolean;
  createdAt: string;
}

export interface ChatThread {
  userId: string;
  userName: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}
