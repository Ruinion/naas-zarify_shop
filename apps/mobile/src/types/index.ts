// Mobile types: local mirrors of the @zarify/shared-types wire contract
// (string-literal unions instead of enums so JSON payloads type cleanly),
// plus mobile-only view models. Compile-time drift guards at the bottom keep
// these in lock-step with packages/shared-types.

// ─── Contract mirrors ───

export type ProductStatus = 'ACTIVE' | 'HIDDEN' | 'OUT_OF_STOCK' | 'ARCHIVED';
export type OrderStatus = 'NEW' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type PaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type Country = 'RU' | 'BY' | 'TR';
export type DeliveryType = 'TRUCK' | 'RAILWAY' | 'AIR';

/**
 * The language a catalog string came back in. Distinct from AppLanguage: this
 * describes the payload, not the UI, and the two disagree whenever a row has
 * no translation yet and the Russian source was served instead.
 */
export type ContentLang = 'ru' | 'en' | 'tr' | 'fa';

export interface PriceTier {
  minQty: number;
  price: number;
}

/** Wire shape of GET /products list rows (shared-types ProductListItem). */
export interface ProductListItemWire {
  id: string;
  /** Already resolved for the request's Accept-Language — see `nameLang`. */
  name: string;
  /** Omitted by an API that predates translations; 'ru' when the row is untranslated. */
  nameLang?: ContentLang;
  sku: string;
  basePrice: number;
  minOrderQty: number;
  thumbnailUrl: string | null;
  stock: number; // legacy, always 0 — purchasability is status === 'ACTIVE'
  status: ProductStatus;
  isActive: boolean;
  categoryName: string | null;
  subcategoryName: string | null;
  subSubcategoryName: string | null;
  priceTiers: PriceTier[];
  variantsCount: number;
}

/** Wire shape of GET /products/:id (shared-types ProductDetail). */
export interface ProductDetailWire extends ProductListItemWire {
  description: string | null;
  descriptionLang?: ContentLang;
  weightKg: number | null;
  volumeM3: number | null;
  media: Array<{ id: string; url: string; type: 'photo' | 'video'; sortOrder: number }>;
}

export interface UserProfile {
  id: string;
  email: string;
  role: 'BUYER' | 'MANAGER' | 'OWNER';
  fullName: string | null;
  companyName: string | null;
  phone: string | null;
  inn: string | null;
  kpp: string | null;
  legalName: string | null;
  language: 'RU' | 'EN' | 'TR';
  currency: 'RUB' | 'USD' | 'TRY';
}

export interface Address {
  id: string;
  country: Country;
  city: string;
  street?: string;
  building?: string;
  apartment?: string;
  zipCode?: string;
  label?: string;
  isPrimary?: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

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

export interface OrderListItem {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: number;
  createdAt: string;
  itemCount: number;
}

export interface OrderItemView {
  id: string;
  productId: string;
  variantId: string | null;
  name: string;
  sku: string;
  variantLabel: string | null;
  thumbnailUrl: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface OrderDetail extends OrderListItem {
  subtotal: number;
  deliveryCost: number;
  country: Country;
  deliveryType: DeliveryType;
  trackingNumber: string | null;
  paidAt: string | null;
  items: OrderItemView[];
}

export interface CreateOrderDto {
  addressId: string;
  country: Country;
  deliveryType: DeliveryType;
}

export interface DeliveryTariff {
  id: string;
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
    appliedCost: 'weight' | 'volume';
    fixedFee: number;
  };
}

export interface ServerCartItemDto {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface ServerCartView {
  items: Array<{
    id: string;
    product: ProductListItemWire;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
  subtotal: number;
  totalWeight: number;
  totalVolume: number;
  itemCount: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: 'order_status' | 'new_order' | 'new_message';
  isRead: boolean;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  isRead: boolean;
  createdAt: string;
}

export interface ChatThread {
  partnerId: string;
  partnerName: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface SubSubcategory {
  id: string;
  name: string;
  /** Language `name` arrived in — see ProductListItemWire.nameLang. */
  nameLang?: ContentLang;
  iconUrl: string | null;
  sortOrder: number;
  subcategoryId: string;
  productCount?: number;
}

export interface Subcategory {
  id: string;
  name: string;
  nameLang?: ContentLang;
  iconUrl: string | null;
  sortOrder: number;
  categoryId: string;
  subSubcategories?: SubSubcategory[];
  productCount?: number;
}

/** GET /categories returns the full 3-level tree (shared-types CategoryItem). */
export interface Category {
  id: string;
  name: string;
  nameLang?: ContentLang;
  iconUrl: string | null;
  sortOrder: number;
  subcategories?: Subcategory[];
  productCount?: number;
}

// ─── Mobile view models ───

/** Normalized product for screens: price/images/category flattened, and
 *  `inStock` derived from lifecycle status (the legacy stock int is always 0). */
export interface Product {
  id: string;
  name: string;
  /** Language `name` arrived in — drives the bidi isolate and the Persian face. */
  nameLang?: ContentLang;
  /** Supplier article shown as "Product ID" on the product page. */
  sku: string;
  description: string;
  descriptionLang?: ContentLang;
  price: number;
  images: string[];
  category: string;
  status: ProductStatus;
  inStock: boolean;
  minOrderQty: number;
  weightKg: number | null;
  volumeM3: number | null;
  priceTiers: PriceTier[];
}

export interface CartItem {
  id: string;
  product: Product;
  quantity: number;
}

export type SortOption = 'newest' | 'price_asc' | 'price_desc';

// ─── Compile-time drift guards against @zarify/shared-types ───
// If the shared contract changes incompatibly, these lines stop compiling.

import type {
  ContentLang as SharedContentLang,
  OrderStatus as SharedOrderStatus,
  ProductStatus as SharedProductStatus,
  PaymentStatus as SharedPaymentStatus,
  Country as SharedCountry,
  DeliveryType as SharedDeliveryType,
  ProductListItem as SharedProductListItem,
  OrderListItem as SharedOrderListItem,
  UserProfile as SharedUserProfile,
} from '@zarify/shared-types';

type Extends<A, B> = A extends B ? true : never;
type _G1 = Extends<SharedOrderStatus, OrderStatus>;
type _G2 = Extends<SharedProductStatus, ProductStatus>;
type _G3 = Extends<SharedPaymentStatus, PaymentStatus>;
type _G4 = Extends<SharedCountry, Country>;
type _G5 = Extends<SharedDeliveryType, DeliveryType>;
type _G6 = Extends<SharedProductListItem, ProductListItemWire>;
type _G7 = Extends<SharedOrderListItem, OrderListItem>;
type _G8 = Extends<SharedUserProfile, UserProfile>;
type _G9 = Extends<SharedContentLang, ContentLang>;
type _AllGuards = _G1 | _G2 | _G3 | _G4 | _G5 | _G6 | _G7 | _G8 | _G9;
export type ContractGuards = _AllGuards; // referenced so guards are not "unused"
