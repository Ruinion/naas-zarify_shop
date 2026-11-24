// Mobile types: local mirrors of the @zarify/shared-types wire contract
// (string-literal unions instead of enums so JSON payloads type cleanly),
// plus mobile-only view models. Compile-time drift guards at the bottom keep
// these in lock-step with packages/shared-types.

// ─── Contract mirrors ───

export type ProductStatus = 'ACTIVE' | 'HIDDEN' | 'OUT_OF_STOCK' | 'ARCHIVED';
export type OrderStatus =
  | 'NEW'
  | 'CONFIRMED'
  | 'PAID'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';
export type PaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type Country = 'RU' | 'BY' | 'TR' | 'AF' | 'CN';
export type DeliveryType = 'TRUCK' | 'RAILWAY' | 'AIR';

/**
 * The language a catalog string came back in. Distinct from AppLanguage: this
 * describes the payload, not the UI, and the two disagree whenever a row has
 * no translation yet and the Russian source was served instead.
 */
export type ContentLang = 'ru' | 'en' | 'tr' | 'fa' | 'es';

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
  /** Score shown to buyers, 1–5 with one decimal (shop baseline blended with buyer ratings). */
  rating?: number;
  /** Real buyer ratings behind `rating`. */
  ratingCount?: number;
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
  /** Public profile picture URL; null shows a letter avatar. */
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
  inn: string | null;
  kpp: string | null;
  legalName: string | null;
  language: 'RU' | 'EN' | 'TR';
  currency: MoneyCurrency;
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
  /** WGS-84 point of the gate/entrance; `null` in a request clears it. */
  latitude?: number | null;
  longitude?: number | null;
}

/** How deep a standardised address goes. */
export type AddressPrecision = 'house' | 'street' | 'city';

/** One standardised address from GET /addresses/suggest (DaData through the API). */
export interface AddressSuggestion {
  /** Short form for the dropdown, e.g. "г Москва, ул Тверская, д 12". */
  value: string;
  /** Full form with ZIP and region; passed to `resolve` for the coordinates. */
  unrestrictedValue: string;
  country: Country;
  city: string;
  street?: string;
  building?: string;
  apartment?: string;
  zipCode?: string;
  latitude?: number;
  longitude?: number;
  precision: AddressPrecision;
}

/** UNAVAILABLE = no key, quota exhausted or DaData down: the form falls back to manual entry. */
export interface AddressSuggestResponse {
  status: 'OK' | 'UNAVAILABLE';
  suggestions: AddressSuggestion[];
}

export interface AddressResolveResponse {
  status: 'OK' | 'UNAVAILABLE';
  address: AddressSuggestion | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginDto {
  email: string;
  password: string;
}

// Sign-up is the shared contract itself (country step, company lookup): the
// API validates these exact shapes, so there is no local mirror to drift.
export type {
  RegisterDto,
  SignupCountry,
  CompanyInfo,
  CompanyLookupResponse,
} from '@zarify/shared-types';

// ─── Payments (order money is always RUB) ───

export type PaymentStage =
  | 'AWAITING_DEPOSIT'
  | 'AWAITING_CONFIRMATION'
  | 'AWAITING_BALANCE'
  | 'PAID'
  | 'OVERPAID'
  | 'REFUND_REVIEW'
  | 'NONE';
export type PaymentPurpose = 'DEPOSIT' | 'BALANCE';
export type PaymentTxStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED';
export type PaymentProviderCode =
  | 'TEST'
  | 'BANK_TRANSFER'
  | 'YOOKASSA'
  | 'ALFA_BANK_RU'
  | 'ALFA_BANK_BY';
// The database Currency enum; orders and payments are always RUB in practice.
export type MoneyCurrency = 'CNY' | 'RUB' | 'USD' | 'TRY';

export interface PaymentView {
  id: string;
  provider: PaymentProviderCode;
  methodCode: string | null;
  purpose: PaymentPurpose;
  status: PaymentTxStatus;
  amount: number;
  currency: MoneyCurrency;
  reference: string | null;
  /** Public code only, e.g. 'superseded' or 'payment_failed'. */
  failureReason: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface OrderPaymentSummary {
  stage: PaymentStage;
  currency: MoneyCurrency;
  purpose: PaymentPurpose | null;
  amountDue: number;
  depositPercent: number;
  depositAmount: number;
  finalDeliveryCost: number | null;
  priceAdjustment: number | null;
  adjustmentNote: string | null;
  finalTotal: number | null;
  confirmedAt: string | null;
  paidAmount: number;
  payments: PaymentView[];
}

export interface PaymentMethodOption {
  code: string;
  provider: PaymentProviderCode;
  flow: 'redirect' | 'offline';
  name: string;
  description: string | null;
}

export interface BankTransferInstructions {
  recipient: string;
  inn: string;
  kpp: string | null;
  bankName: string;
  bik: string | null;
  account: string;
  corrAccount: string | null;
  swift: string | null;
  iban: string | null;
  amount: number;
  currency: MoneyCurrency;
  paymentPurpose: string;
}

export type PaymentAction =
  | { type: 'redirect'; url: string }
  | { type: 'bank_transfer'; instructions: BankTransferInstructions }
  | { type: 'none' };

export interface CreatedPayment {
  payment: PaymentView;
  action: PaymentAction;
}

export interface OrderListItem {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentStage: PaymentStage;
  /** RUB payable right now; 0 when nothing is. */
  amountDue: number;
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
  /** The buyer's own rating of this line's product; null until rated. */
  myRating?: number | null;
}

export interface OrderDetail extends OrderListItem {
  subtotal: number;
  deliveryCost: number;
  country: Country;
  deliveryType: DeliveryType;
  trackingNumber: string | null;
  paidAt: string | null;
  items: OrderItemView[];
  payment: OrderPaymentSummary;
  /** The order is delivered and the viewer is its buyer: its products can be rated. */
  canRate?: boolean;
}

// Product rating: the shared contract itself (formula, labels, PUT body/answer).
export type { ProductRatingResult, RateableProduct } from '@zarify/shared-types';

export interface CreateOrderDto {
  addressId: string;
  country: Country;
  deliveryType: DeliveryType;
}

// The checkout quote is the shared contract itself: the API builds it and
// order creation re-runs the same calculation, so there is nothing to mirror.
export type {
  DeliveryQuote,
  DeliveryOptionQuote,
  DeliveryShipmentQuote,
} from '@zarify/shared-types';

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

import type { CartSettlement } from '@zarify/shared-types';

export interface ServerCartItemDto {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface ServerCartView {
  /** Line prices and `subtotal` are yuan (catalog prices). */
  items: Array<{
    id: string;
    product: ProductListItemWire;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
  subtotal: number;
  /**
   * The cart in roubles as an order placed now would charge it; null while
   * the shop has no yuan rate, absent from APIs that predate it.
   */
  settlement?: CartSettlement | null;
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

/** Mirrors shared-types ChatMessageView: one message of the buyer's conversation with the shop. */
export interface ChatMessage {
  id: string;
  senderId: string;
  /** The buyer for staff messages; null for the buyer's own messages to the shop. */
  receiverId: string | null;
  /** The buyer whose conversation this is. */
  buyerId?: string;
  /** Written by a manager or the owner. */
  fromStaff?: boolean;
  /** The manager's name on staff messages, when they have one. */
  senderName?: string | null;
  text: string;
  isRead: boolean;
  createdAt: string;
}

/** A buyer's one conversation with the shop; `partnerId` is 'support'. */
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

/** One item of a product's gallery. */
export interface ProductMedia {
  url: string;
  type: 'photo' | 'video';
}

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
  /** Photos only, in gallery order: cards, cart and favorites show images[0]. */
  images: string[];
  /**
   * The product page's gallery, photos and videos in the admin's order. Only
   * the detail endpoint fills it; absent on list rows and on snapshots cached
   * before videos existed — the gallery then falls back to `images`.
   */
  media?: ProductMedia[];
  category: string;
  status: ProductStatus;
  inStock: boolean;
  minOrderQty: number;
  weightKg: number | null;
  volumeM3: number | null;
  priceTiers: PriceTier[];
  /** Score shown on cards and the product page; null/absent on products cached before ratings existed. */
  rating?: number | null;
  /** Real buyer ratings behind `rating`. */
  ratingCount?: number;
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
  OrderDetail as SharedOrderDetail,
  UserProfile as SharedUserProfile,
  PaymentStage as SharedPaymentStage,
  PaymentMethodOption as SharedPaymentMethodOption,
  CreatedPayment as SharedCreatedPayment,
  AddressSuggestion as SharedAddressSuggestion,
  AddressDto as SharedAddressDto,
} from '@zarify/shared-types';

// The tuple wrap stops the conditional from distributing over unions (which
// let a partial match pass), and Assert turns a mismatch into a compile error —
// an alias that merely resolves to `never` compiles silently.
type Extends<A, B> = [A] extends [B] ? true : false;
type Assert<T extends true> = T;
type _G1 = Assert<Extends<SharedOrderStatus, OrderStatus>>;
type _G2 = Assert<Extends<SharedProductStatus, ProductStatus>>;
type _G3 = Assert<Extends<SharedPaymentStatus, PaymentStatus>>;
type _G4 = Assert<Extends<SharedCountry, Country>>;
type _G5 = Assert<Extends<SharedDeliveryType, DeliveryType>>;
type _G6 = Assert<Extends<SharedProductListItem, ProductListItemWire>>;
type _G7 = Assert<Extends<SharedOrderListItem, OrderListItem>>;
type _G8 = Assert<Extends<SharedUserProfile, UserProfile>>;
type _G9 = Assert<Extends<SharedContentLang, ContentLang>>;
type _G10 = Assert<Extends<SharedPaymentStage, PaymentStage>>;
type _G11 = Assert<Extends<SharedPaymentMethodOption, PaymentMethodOption>>;
type _G12 = Assert<Extends<SharedCreatedPayment, CreatedPayment>>;
type _G13 = Assert<Extends<SharedOrderDetail['payment'], OrderPaymentSummary>>;
type _G14 = Assert<Extends<SharedAddressSuggestion, AddressSuggestion>>;
type _G15 = Assert<Extends<SharedAddressDto, Address>>;
type _AllGuards =
  | _G1 | _G2 | _G3 | _G4 | _G5 | _G6 | _G7 | _G8 | _G9 | _G10 | _G11 | _G12 | _G13 | _G14 | _G15;
export type ContractGuards = _AllGuards; // referenced so guards are not "unused"
