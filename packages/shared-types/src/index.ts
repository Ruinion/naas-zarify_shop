// ─── Zarify Shop — Shared Types ───
// Used by: apps/api, apps/admin, apps/mobile

import type {
  SignupCountry,
  CompanySource,
  CompanyStatus,
  RegistrationStatus,
  RegistrationReviewAction,
} from './registration';

export * from './registration';
export * from './rating';
export * from './password';
export * from './account-deletion';
export * from './order-qty';
export * from './variant-options';
export * from './characteristic-text';
export * from './product-media';
export * from './banner';
export * from './contacts';
export * from './legal';

// ─── Enums ───

export enum Role {
  BUYER = 'BUYER',
  MANAGER = 'MANAGER',
  OWNER = 'OWNER',
}

export enum OrderStatus {
  NEW = 'NEW',
  /** A manager fixed the final price; the balance is due. */
  CONFIRMED = 'CONFIRMED',
  PAID = 'PAID',
  PROCESSING = 'PROCESSING',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
}

/** Coarse payment state, derived on the server from the payments ledger
 *  (`OrderPaymentSummary.paidAmount` against the deposit / final total).
 *  Prefer `PaymentStage` for anything that drives UI. */
export enum PaymentStatus {
  UNPAID = 'UNPAID',
  PARTIAL = 'PARTIAL',
  PAID = 'PAID',
}

/**
 * Lifecycle status of a product. Only ACTIVE is purchasable — buyer UI gates
 * the add-to-cart button on `status === ACTIVE`. The legacy `stock` integer is
 * no longer used and is preserved on the wire only for back-compat.
 */
export enum ProductStatus {
  ACTIVE = 'ACTIVE',
  HIDDEN = 'HIDDEN',
  OUT_OF_STOCK = 'OUT_OF_STOCK',
  ARCHIVED = 'ARCHIVED',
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
  AF = 'AF',
  CN = 'CN',
}

/**
 * Stored UI preference on the user record. Distinct from `ContentLang`: this is
 * persisted, has no Persian member, and is never consulted when resolving
 * catalog text — the catalog endpoints are public and read the request instead.
 */
export enum Language {
  RU = 'RU',
  EN = 'EN',
  TR = 'TR',
}

// ─── Content language ───

/**
 * The language a catalog string is being asked for, or came back in. Arrives on
 * the request as `Accept-Language` (or the `?lang=` override) and never from the
 * JWT — catalog browsing is anonymous.
 */
export type ContentLang = 'ru' | 'en' | 'tr' | 'fa' | 'es';

/** Russian is the source every catalog row is authored in and falls back to. */
export const SOURCE_LANG: ContentLang = 'ru';

export const CONTENT_LANGS: readonly ContentLang[] = ['ru', 'en', 'tr', 'fa', 'es'];

export enum Currency {
  CNY = 'CNY',
  RUB = 'RUB',
  USD = 'USD',
  TRY = 'TRY',
}

// Two kinds of money, and a client must know which one it is converting:
// - catalog prices — a product's base price, its volume tiers, a variant's own
//   price and every cart line built from them — are entered in yuan;
// - orders are charged in roubles. Placing an order converts each cart line at
//   the shop's effective yuan rate (the owner's manual rate, else the Central
//   Bank's), and from then on everything — order totals, delivery, deposits,
//   payments — is roubles.

/** Currency of catalog prices and cart lines. */
export const CATALOG_CURRENCY = Currency.CNY;
/** Currency of orders, delivery quotes, deposits and payments. */
export const SETTLEMENT_CURRENCY = Currency.RUB;
/** API error `code` (503): no yuan rate yet, so no order can be priced in roubles. */
export const NO_EXCHANGE_RATE = 'NO_EXCHANGE_RATE';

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

/**
 * POST /auth/register — mirrors apps/api/src/modules/auth/dto/register.dto.ts.
 * Personal (INDIVIDUAL) and company (LEGAL) both wait for staff approval;
 * the response is never a token pair.
 */
export interface RegisterDto {
  accountType: 'INDIVIDUAL' | 'LEGAL';
  /** Sign-up country; decides the phone mask and the tax-number rules. */
  country: SignupCountry;
  email: string;
  password: string;
  /** Any accepted input format; the server stores E.164. */
  phone: string;
  /** Display name (personal accounts); optional for companies. */
  fullName?: string;
  // The tax number (ИНН in Russia, УНП in Belarus). Required for LEGAL.
  // The server looks it up in the state register; companyName is used only
  // when the register is unavailable.
  inn?: string;
  companyName?: string;
  /**
   * Public URLs from POST /auth/register/photos (or equivalent).
   * Required length: SHOP_PHOTOS_MIN … SHOP_PHOTOS_MAX.
   */
  shopPhotoUrls: string[];
  // Consents — all three required (see the legal documents' slugs):
  /** Read the privacy policy (/privacy). */
  consentPersonalData: boolean;
  /** Consent to personal-data processing, a separate document (/consent). */
  consentProcessing: boolean;
  /** Accepted the terms of use (/terms) and the agency agreement (/offer). */
  consentOffer: boolean;
}

/** Successful POST /auth/register — account created, awaiting approval. */
export interface RegisterPendingResponse {
  status: 'PENDING';
  userId: string;
}

/** Body of POST /auth/resubmit — credentials + replacement shop photos. */
export interface ResubmitRegistrationDto {
  email: string;
  password: string;
  fullName?: string;
  shopPhotoUrls: string[];
}

/** Body of POST /auth/cancel-registration — the applicant has no session yet. */
export interface CancelRegistrationDto {
  email: string;
  password: string;
}

/** Successful POST /auth/cancel-registration — the account no longer exists. */
export interface RegistrationCancelledResponse {
  status: 'CANCELLED';
}

/** Endpoints that take an email and a password instead of a session. */
const CREDENTIAL_ENDPOINTS: readonly string[] = ['/auth/login', '/auth/resubmit', '/auth/cancel-registration'];

/**
 * True when a 401 from this request means "wrong email or password", not "the
 * session has expired": the clients must show it, not refresh or log out.
 */
export function checksCredentials(url: string | undefined): boolean {
  return url !== undefined && CREDENTIAL_ENDPOINTS.includes(url);
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/** Body of PATCH /users/:id/registration. */
export interface ReviewRegistrationDto {
  action: RegistrationReviewAction;
  note?: string;
}

/** GET /auth/registration-meta?country= */
export interface RegistrationMetaResponse {
  country: SignupCountry;
  hasLocalManager: boolean;
}

export interface ShopPhotoDto {
  id: string;
  url: string;
  sortOrder: number;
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
  /** Public profile picture URL; null shows a letter avatar on clients. */
  avatarUrl: string | null;
  /** ISO timestamp when the email was confirmed; null = soft-unverified (login still allowed). */
  emailVerifiedAt: string | null;
  inn: string | null;
  kpp: string | null;
  legalName: string | null;
  language: Language;
  currency: Currency;
  /**
   * Staff only: the countries whose orders, buyers and chats this account
   * sees. Owners see every country and get all three; absent for buyers.
   */
  managedCountries?: Country[];
}

/** A staff account as the owner's "Managers" page lists it. */
export interface StaffMember {
  id: string;
  email: string;
  role: Role;
  fullName: string | null;
  phone: string | null;
  /** Countries the manager works with; empty = sees no orders, buyers or chats. */
  managedCountries: Country[];
  isBlocked: boolean;
  createdAt: string;
}

/** Body of POST /users/staff (owner): a new manager account. */
export interface CreateStaffDto {
  email: string;
  fullName?: string;
  phone?: string;
  countries: Country[];
}

/** Answer of POST /users/staff: the account and its one-time password. */
export interface CreatedStaffMember {
  member: StaffMember;
  /** Shown once; the manager changes it after signing in. */
  temporaryPassword: string;
}

/** Body of PATCH /users/:id/countries (owner). */
export interface UpdateStaffCountriesDto {
  countries: Country[];
}

export interface AdminUserListItem {
  id: string;
  email: string;
  role: Role;
  accountType: 'INDIVIDUAL' | 'COMPANY';
  fullName: string | null;
  companyName: string | null;
  phone: string | null;
  inn: string | null;
  isBlocked: boolean;
  /** Buyer sign-up moderation; staff are typically APPROVED. */
  registrationStatus?: RegistrationStatus;
  createdAt: string;
  ordersCount: number;
  ordersTotal: number;
  /** The buyer's region (sign-up country, else primary address country); null = unassigned. */
  region?: Country | null;
}

export interface AdminUserAddressItem {
  id: string;
  country: string;
  city: string;
  street: string | null;
  building: string | null;
  apartment: string | null;
  zipCode: string | null;
  label: string | null;
  isPrimary: boolean;
  latitude: number | null;
  longitude: number | null;
}

export interface AdminUserDetail {
  id: string;
  email: string;
  role: Role;
  /** When the buyer deleted their account (personal data erased); null = active. */
  deletedAt?: string | null;
  accountType: 'INDIVIDUAL' | 'COMPANY';
  fullName: string | null;
  companyName: string | null;
  legalName: string | null;
  phone: string | null;
  inn: string | null;
  kpp: string | null;
  /** Sign-up country; null for accounts created before the country step. */
  country: SignupCountry | null;
  /** ОГРН / ОГРНИП (Russian companies). */
  ogrn: string | null;
  legalAddress: string | null;
  companyStatus: CompanyStatus | null;
  /** Where the company data came from; null = typed by the user, not verified. */
  companySource: CompanySource | null;
  /** When the state register confirmed the company; null = not verified. */
  companyVerifiedAt: string | null;
  isBlocked: boolean;
  registrationStatus?: RegistrationStatus;
  registrationNote?: string | null;
  registrationReviewedAt?: string | null;
  shopPhotos?: ShopPhotoDto[];
  createdAt: string;
  language: string;
  currency: string;
  addresses: AdminUserAddressItem[];
}

export interface AdminUserCartItem {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  variantId: string | null;
  variantLabel: string | null;
  thumbnailUrl: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
}

// ─── Address ───

export interface AddressDto {
  // Required on responses (API always returns it); use `Omit<AddressDto, 'id'>`
  // when building a create-payload that hasn't been persisted yet.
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

// ─── Address suggestions (DaData, behind GET /addresses/suggest) ───

/** How deep the standardised address goes. */
export type AddressPrecision = 'house' | 'street' | 'city';

export interface AddressSuggestion {
  /** Short form for the dropdown, e.g. "г Москва, ул Тверская, д 12". */
  value: string;
  /** Full form with ZIP and region; pass it to `resolve` to get the coordinates. */
  unrestrictedValue: string;
  country: Country;
  city: string;
  street?: string;
  building?: string;
  apartment?: string;
  zipCode?: string;
  /** Filled by `resolve` (one-address lookup); usually absent in the list. */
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

/**
 * The one-address lookup (`resolve`) can know less than the list entry the
 * buyer picked (no postal code, a coarser point), so the list entry stays
 * authoritative and the lookup only fills what it lacked.
 */
export function mergeResolvedAddress<
  T extends { zipCode?: string; apartment?: string; latitude?: number; longitude?: number },
>(list: T, resolved: T): T {
  const hasPoint = list.latitude !== undefined && list.longitude !== undefined;
  const resolvedPoint = resolved.latitude !== undefined && resolved.longitude !== undefined;
  return {
    ...list,
    ...(list.zipCode === undefined && resolved.zipCode !== undefined ? { zipCode: resolved.zipCode } : {}),
    ...(list.apartment === undefined && resolved.apartment !== undefined ? { apartment: resolved.apartment } : {}),
    ...(!hasPoint && resolvedPoint ? { latitude: resolved.latitude, longitude: resolved.longitude } : {}),
  };
}

// ─── Product ───

export interface ProductListItem {
  id: string;
  /** Already resolved for the request language — see `nameLang`. */
  name: string;
  /**
   * Which language `name` actually came back in. Omitted on responses from an
   * API that predates translations. It is `'ru'` when the requested language has
   * no translation yet and the Russian source was served instead, which is what
   * lets a client isolate an LTR fallback inside an RTL screen, apply the
   * Persian face to a Persian string in a non-Persian session, and badge
   * untranslated rows in the admin.
   */
  nameLang?: ContentLang;
  sku: string;
  /** Per unit, in CATALOG_CURRENCY (yuan) — like the tiers and variant prices. */
  basePrice: number;
  /** The lot the product sells in: a cart line is a whole number of these. */
  minOrderQty: number;
  thumbnailUrl: string | null;
  // Legacy integer — always 0 in the current schema. Kept on the wire for
  // back-compat; UI should gate purchasability on `status === ACTIVE` instead.
  stock: number;
  /** Lifecycle status; the buyer UI's source of truth for "in stock". */
  status: ProductStatus;
  isActive: boolean;
  categoryName: string | null;
  subcategoryName: string | null;
  subSubcategoryName: string | null;
  // Volume-discount tiers (always returned so list cards can show "from X").
  priceTiers: PriceTierItem[];
  /** Number of variants for this product. 0 for simple products. */
  variantsCount: number;
  /**
   * Score shown to buyers, 1–5 with one decimal: the shop baseline blended
   * with buyers' ratings (see rating.ts). Always sent by the API; optional
   * because products cached on devices before ratings existed (favorites,
   * cart) lack it.
   */
  rating?: number;
  /** Real buyer ratings behind `rating`; 0 = the baseline alone. */
  ratingCount?: number;
}

export interface ProductDetail extends ProductListItem {
  description: string | null;
  /** Which language `description` came back in — see `ProductListItem.nameLang`. */
  descriptionLang?: ContentLang;
  keywords: string[];
  weightKg: number | null;
  volumeM3: number | null;
  categoryId: string;
  subcategoryId: string;
  subSubcategoryId: string;
  media: ProductMediaItem[];
  characteristics: ProductCharacteristicItem[];
  /** Characteristics marked as variant-defining for this product. Empty when the
   *  product has no variants (the typical case). */
  variantAxes: ProductVariantAxisItem[];
  /** All variants of this product. Empty when the product has no variants. */
  variants: ProductVariantItem[];
  /** Warehouses it ships from; empty = the default warehouse. */
  warehouseIds?: string[];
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

// ─── Characteristics ───

export interface CharacteristicValueItem {
  id: string;
  /** English, per the characteristic tables' own convention. */
  value: string;
  valueRu: string | null;
  valueTr: string | null;
  valueFa: string | null;
  valueEs: string | null;
  sortOrder: number;
}

/** STATIC = fixed attribute (e.g. brand, manufacturer — one value per product).
 *  VARIANT = variant axis (e.g. color, size — combined to form ProductVariant rows). */
export enum CharacteristicType {
  STATIC = 'STATIC',
  VARIANT = 'VARIANT',
}

export interface CharacteristicItem {
  id: string;
  /** English, per the characteristic tables' own convention. */
  name: string;
  nameRu: string | null;
  nameTr: string | null;
  nameFa: string | null;
  nameEs: string | null;
  unit: string | null;
  type: CharacteristicType;
  sortOrder: number;
  values: CharacteristicValueItem[];
}

/** A single characteristic-value assignment on a product. The client picks the
 *  buyer's language with characteristicText(). */
export interface ProductCharacteristicItem {
  id: string;
  characteristicId: string;
  /** English, per the characteristic tables' own convention. */
  characteristicName: string;
  characteristicNameRu: string | null;
  characteristicNameTr: string | null;
  characteristicNameFa: string | null;
  characteristicNameEs: string | null;
  unit: string | null;
  valueId: string;
  /** English, per the characteristic tables' own convention. */
  value: string;
  valueRu: string | null;
  valueTr: string | null;
  valueFa: string | null;
  valueEs: string | null;
  sortOrder: number;
}

// ─── Product Variants ───

/** A characteristic marked as variant-defining for a specific product
 *  (e.g. "Color" and "Size" are axes for a T-shirt). */
export interface ProductVariantAxisItem {
  characteristicId: string;
  /** English, per the characteristic tables' own convention. */
  characteristicName: string;
  characteristicNameRu: string | null;
  characteristicNameTr: string | null;
  characteristicNameFa: string | null;
  characteristicNameEs: string | null;
  unit: string | null;
  sortOrder: number;
  /** All possible values for this characteristic (the admin generates variants
   *  from them). Buyer UIs show only the ones in use: availableAxisValues(). */
  values: CharacteristicValueItem[];
}

/** One value the variant represents on a given axis (e.g. Color=Red). */
export interface ProductVariantValueItem {
  characteristicId: string;
  /** English, per the characteristic tables' own convention. */
  characteristicName: string;
  characteristicNameRu: string | null;
  characteristicNameTr: string | null;
  characteristicNameFa: string | null;
  characteristicNameEs: string | null;
  valueId: string;
  /** English, per the characteristic tables' own convention. */
  value: string;
  valueRu: string | null;
  valueTr: string | null;
  valueFa: string | null;
  valueEs: string | null;
}

/** A single variant of a product — a specific combination of axis values
 *  with its own SKU, price, status, and optional weight/volume overrides. */
export interface ProductVariantItem {
  id: string;
  sku: string;
  /** Effective per-unit price (override if set, otherwise parent product basePrice). */
  price: number;
  /** True if the variant has its own price override (not inherited). */
  hasPriceOverride: boolean;
  /** Effective shipping weight in kg (override or inherited). */
  weightKg: number | null;
  /** Effective shipping volume in m³ (override or inherited). */
  volumeM3: number | null;
  /** Effective minimum order quantity (override if set, otherwise parent product minOrderQty). */
  minOrderQty: number;
  /** True if the variant has its own minOrderQty override (not inherited). */
  hasMinOrderQtyOverride: boolean;
  thumbnailUrl: string | null;
  status: ProductStatus;
  sortOrder: number;
  values: ProductVariantValueItem[];
}

// ─── Category ───

export interface CategoryItem {
  id: string;
  /** Already resolved for the request language — see `nameLang`. */
  name: string;
  /** Which language `name` came back in — see `ProductListItem.nameLang`. */
  nameLang?: ContentLang;
  iconUrl: string | null;
  sortOrder: number;
  subcategories?: SubcategoryItem[];
  productCount?: number;
}

export interface SubcategoryItem {
  id: string;
  name: string;
  nameLang?: ContentLang;
  iconUrl: string | null;
  sortOrder: number;
  categoryId: string;
  /** Third level of the catalog tree — present on list/detail responses, omitted
   *  by the standalone /subcategories endpoint. */
  subSubcategories?: SubSubcategoryItem[];
  productCount?: number;
}

export interface SubSubcategoryItem {
  id: string;
  name: string;
  nameLang?: ContentLang;
  iconUrl: string | null;
  sortOrder: number;
  subcategoryId: string;
  productCount?: number;
}

// ─── Cart ───

export interface CartItemDto {
  productId: string;
  /** When the product has variants, the buyer MUST select one. Omit for simple products. */
  variantId?: string;
  quantity: number;
}

/**
 * What the cart would cost as an order placed now: each line converted to
 * roubles at `rate` (to the kopeck per unit, then × quantity), exactly as
 * order creation does it.
 */
export interface CartSettlement {
  /** SETTLEMENT_CURRENCY. */
  currency: Currency;
  /** Roubles per one unit of CATALOG_CURRENCY. */
  rate: number;
  subtotal: number;
}

export interface CartView {
  /** Line prices and `subtotal` are in CATALOG_CURRENCY (yuan). */
  items: CartViewItem[];
  subtotal: number;
  /**
   * The same cart in roubles, as an order placed now would charge it. Null
   * while the shop has no yuan rate; absent from APIs that predate it.
   */
  settlement?: CartSettlement | null;
  /** Sum of `weightKg * quantity` across items, kept on the view so the
   *  checkout flow can compute delivery without a second product fetch. */
  totalWeight: number;
  /** Same idea for `volumeM3 * quantity`. */
  totalVolume: number;
  itemCount: number;
}

export interface CartViewItem {
  id: string;
  product: ProductListItem;
  /** Present when this line refers to a specific variant (e.g. T-shirt Red/S).
   *  Null/undefined for simple products with no variants. */
  variant?: ProductVariantItem | null;
  /** Pretty label like "Red / S" derived from variant values; null for simple products. */
  variantLabel?: string | null;
  quantity: number;
  /** Effective per-unit price after volume-tier discounts, in yuan. */
  unitPrice: number;
  total: number;
}

// ─── Order ───

export interface CreateOrderDto {
  addressId: string;
  /** Optional: the server derives the country from the address and rejects a mismatch. */
  country?: Country;
  deliveryType: DeliveryType;
}

/** Buyer summary attached to an order. Populated for manager-facing list/detail views. */
export interface OrderBuyerInfo {
  id: string;
  /** Empty for a deleted account. */
  email: string;
  fullName: string | null;
  companyName: string | null;
  legalName: string | null;
  phone: string | null;
  inn: string | null;
  kpp: string | null;
  /** The buyer deleted their account: only a business's requisites remain, for accounting. */
  deleted?: boolean;
}

export interface OrderListItem {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  /** Where the order stands money-wise; drives "pay deposit / pay balance" UI. */
  paymentStage: PaymentStage;
  /** RUB the buyer can pay right now; 0 when nothing is payable. */
  amountDue: number;
  /** Checkout estimate (subtotal + estimated delivery). The final price, once a
   *  manager confirms the order, is `OrderDetail.payment.finalTotal`. */
  total: number;
  createdAt: string;
  itemCount: number;
  /** Formatted delivery address (city, street, building). Present on manager-facing lists. */
  deliveryAddress?: string | null;
  /** Present on manager-facing lists; optional because buyers see only their own orders. */
  buyer?: OrderBuyerInfo;
}

export interface OrderAddressFull {
  city: string;
  street: string | null;
  building: string | null;
  apartment: string | null;
  zipCode: string | null;
  label: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface OrderDetail extends OrderListItem {
  subtotal: number;
  deliveryCost: number;
  country: Country;
  deliveryType: DeliveryType;
  trackingNumber: string | null;
  /** ISO timestamp of when the order became fully paid, or null. */
  paidAt: string | null;
  items: OrderItemView[];
  addressFull: OrderAddressFull | null;
  payment: OrderPaymentSummary;
  /** How the delivery was priced (zone, shipments per warehouse); null on older orders. */
  deliveryBreakdown?: DeliveryBreakdown | null;
  /**
   * Roubles per yuan the catalog prices were converted at when the order was
   * placed. Null on orders from before catalog prices were in yuan.
   */
  catalogRate?: number | null;
  /** True when the viewer is the buyer and the order is delivered: its products can be rated. */
  canRate?: boolean;
}

// ─── Payments ───
// Order money is always RUB. Amounts are numbers with kopeck precision.

export type PaymentStage =
  | 'AWAITING_DEPOSIT'
  | 'AWAITING_CONFIRMATION'
  | 'AWAITING_BALANCE'
  | 'PAID'
  | 'OVERPAID'
  | 'REFUND_REVIEW'
  | 'NONE';

export type PaymentProviderCode =
  | 'TEST'
  | 'BANK_TRANSFER'
  | 'YOOKASSA'
  | 'ALFA_BANK_RU'
  | 'ALFA_BANK_BY';
/** The database `AccountType` values (note: the admin user types above say COMPANY for LEGAL). */
export type PaymentAccountType = 'INDIVIDUAL' | 'LEGAL';
export type PaymentPurpose = 'DEPOSIT' | 'BALANCE';
export type PaymentTxStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED';

/** One payment attempt as buyers and managers see it. */
export interface PaymentView {
  id: string;
  provider: PaymentProviderCode;
  /** Code of the method used; null for payments a manager recorded by hand. */
  methodCode: string | null;
  purpose: PaymentPurpose;
  status: PaymentTxStatus;
  amount: number;
  currency: Currency;
  reference: string | null;
  failureReason: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface OrderPaymentSummary {
  stage: PaymentStage;
  currency: Currency;
  /** Purpose a payment made now would settle; null when nothing is payable. */
  purpose: PaymentPurpose | null;
  amountDue: number;
  depositPercent: number;
  depositAmount: number;
  /** Set when a manager confirms the order. */
  finalDeliveryCost: number | null;
  /** Signed: a discount is negative. */
  priceAdjustment: number | null;
  adjustmentNote: string | null;
  finalTotal: number | null;
  confirmedAt: string | null;
  paidAmount: number;
  payments: PaymentView[];
}

/** A method the buyer can choose for the current stage, in the request language. */
export interface PaymentMethodOption {
  code: string;
  provider: PaymentProviderCode;
  /** `redirect` = hosted page; `offline` = instructions, confirmed by a manager. */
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
  currency: Currency;
  /** Text the buyer must put in the payment-order purpose field. */
  paymentPurpose: string;
}

export type PaymentAction =
  | { type: 'redirect'; url: string }
  | { type: 'bank_transfer'; instructions: BankTransferInstructions }
  | { type: 'none' };

export interface CreatePaymentDto {
  methodCode: string;
  /** Required for redirect methods; must match the server's allowlist. */
  returnUrl?: string;
}

export interface CreatedPayment {
  payment: PaymentView;
  action: PaymentAction;
}

export interface ConfirmOrderDto {
  /** Defaults to the current delivery cost. */
  finalDeliveryCost?: number;
  /** Signed; requires `adjustmentNote` when non-zero. */
  priceAdjustment?: number;
  adjustmentNote?: string;
}

export interface RecordManualPaymentDto {
  amount: number;
  /** Defaults to the order's current stage. */
  purpose?: PaymentPurpose;
  reference: string;
  /** ISO date; defaults to now. */
  receivedAt?: string;
  /** Record it even above what is owed; the order then reads as overpaid. */
  allowOverpayment?: boolean;
}

/** Admin view of a method, including whether it can actually be offered. */
export interface PaymentMethodAdmin {
  id: string;
  code: string;
  provider: PaymentProviderCode;
  providerMethod: string | null;
  countries: Country[];
  /** Empty = every account type. */
  accountTypes: PaymentAccountType[];
  /** Empty = deposit and balance. */
  purposes: PaymentPurpose[];
  minAmount: number | null;
  maxAmount: number | null;
  isEnabled: boolean;
  sortOrder: number;
  name: string;
  nameEn: string | null;
  nameTr: string | null;
  nameFa: string | null;
  nameEs: string | null;
  description: string | null;
  descriptionEn: string | null;
  descriptionTr: string | null;
  descriptionFa: string | null;
  descriptionEs: string | null;
  settings: Record<string, unknown> | null;
  /** Adapter registered in this environment and its credentials present. */
  providerReady: boolean;
  /** Problems with `settings` that keep the method from being offered. */
  settingsErrors: string[];
}

export interface PaymentSettingsView {
  depositPercent: number;
}

export interface OrderItemView {
  id: string;
  productId: string;
  /** Set when the order item is for a specific variant; null for simple products. */
  variantId: string | null;
  name: string;
  sku: string;
  /** Snapshot of variant axes at order time, e.g. "Color: Red, Size: S".
   *  Stays readable even if the variant is later renamed or deleted. */
  variantLabel: string | null;
  /** Variant thumbnail if set; otherwise falls back to the product's first photo. */
  thumbnailUrl: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
  /** Effective weight per unit (variant overrides product). Null if not set. */
  weightKg: number | null;
  /** Effective volume per unit (variant overrides product). Null if not set. */
  volumeM3: number | null;
  /**
   * The order owner's own rating of this line's product (from any of their
   * orders), null until they rate it. Absent for staff viewers.
   */
  myRating?: number | null;
}

// ─── Delivery ───
// Priced per warehouse × destination zone × transport. A cart whose products
// sit in several warehouses ships as several shipments, each priced alone.

export interface WarehouseDto {
  id: string;
  name: string;
  /** ISO 3166-1 alpha-2 of the origin (CN, TR, RU, …) — not limited to `Country`. */
  country: string;
  city: string;
  address: string | null;
  /** Products without an assignment ship from here. At most one warehouse. */
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  /** Products explicitly assigned (the default warehouse also serves unassigned ones). */
  productCount: number;
}

export interface DeliveryZoneDto {
  id: string;
  /** Destination country. */
  country: Country;
  name: string;
  /** City names this zone covers; empty on a fallback zone. */
  cities: string[];
  /** "Rest of the country": every city no other zone of `country` lists. */
  isFallback: boolean;
  sortOrder: number;
}

/** One lane: (warehouse, zone, transport). */
export interface DeliveryRateDto {
  id: string;
  warehouseId: string;
  zoneId: string;
  deliveryType: DeliveryType;
  ratePerKg: number;
  ratePerM3: number;
  fixedFee: number;
  /** Floor for the variable (kg / m³) part. */
  minCharge: number;
  transitDaysMin: number | null;
  transitDaysMax: number | null;
}

/** One shipment of a quote: the cart lines that leave from one warehouse. */
export interface DeliveryShipmentQuote {
  warehouseId: string;
  warehouseName: string;
  warehouseCountry: string;
  warehouseCity: string;
  /** Cart lines in this shipment. */
  lineCount: number;
  weightKg: number;
  volumeM3: number;
  ratePerKg: number;
  ratePerM3: number;
  fixedFee: number;
  minCharge: number;
  /** Which variable cost won: weight, volume, or the minimum charge. */
  appliedCost: 'weight' | 'volume' | 'minimum';
  cost: number;
  transitDaysMin: number | null;
  transitDaysMax: number | null;
}

export type DeliveryUnavailableReason =
  /** No zone covers the address and its country has no fallback zone. */
  | 'NO_ZONE'
  /** Some warehouse in the cart has no rate for this zone and transport. */
  | 'NO_RATE'
  /** No warehouse is set up (or the products' warehouses are all inactive). */
  | 'NO_WAREHOUSE';

export interface DeliveryOptionQuote {
  deliveryType: DeliveryType;
  available: boolean;
  /** Σ shipment costs; null when unavailable. */
  cost: number | null;
  /** The slowest shipment decides the window. */
  transitDaysMin: number | null;
  transitDaysMax: number | null;
  shipments: DeliveryShipmentQuote[];
  unavailableReason: DeliveryUnavailableReason | null;
}

export interface DeliveryQuoteRequest {
  /** One of the buyer's saved addresses; the quote prices the buyer's cart to it. */
  addressId: string;
}

export interface DeliveryQuote {
  country: Country;
  city: string;
  zone: { id: string; name: string } | null;
  totalWeightKg: number;
  totalVolumeM3: number;
  /** Every transport, in the order AIR, TRUCK, RAILWAY; check `available`. */
  options: DeliveryOptionQuote[];
}

/** Snapshot stored on an order: how its delivery cost was priced at checkout. */
export interface DeliveryBreakdown {
  zoneId: string;
  zoneName: string;
  deliveryType: DeliveryType;
  transitDaysMin: number | null;
  transitDaysMax: number | null;
  shipments: DeliveryShipmentQuote[];
}

/** Legacy flat tariff (one per destination × transport) for installed app builds.
 *  Served from the default warehouse's rates to each country's fallback zone. */
export interface DeliveryTariffDto {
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
    /** Which of the two variable costs was applied (the larger of the two). */
    appliedCost: 'weight' | 'volume';
    fixedFee: number;
  };
}

// ─── Dashboard (Owner) ───

export interface DashboardMetrics {
  period: 'day' | 'week' | 'month';
  /** ISO timestamp marking the start of the rolling window. */
  since: string;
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

/**
 * Chats are regional: each buyer has ONE conversation with the shop, read and
 * answered by every manager whose countries include the buyer's region (and by
 * the owner). A buyer sees it as a single thread with this partner id; the
 * buyer's own messages have no single receiver.
 */
export const SUPPORT_THREAD_ID = 'support';

export interface ChatMessageView {
  id: string;
  senderId: string;
  /** The buyer for staff messages; null for a buyer's message to the shop. */
  receiverId: string | null;
  /** The buyer whose conversation this message belongs to. */
  buyerId?: string;
  /** Sent by a manager or the owner (shown on the shop's side). */
  fromStaff?: boolean;
  /** Display name of the sender (staff see which manager answered). */
  senderName?: string | null;
  text: string;
  isRead: boolean;
  createdAt: string;
}

export interface ChatThread {
  /**
   * Staff: the buyer's user id. Buyer: SUPPORT_THREAD_ID — their one
   * conversation with the shop, listed even before the first message.
   */
  partnerId: string;
  /** Staff: the buyer's fullName ?? companyName ?? email. Buyer: the shop's name. */
  partnerName: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  /** Staff view: the buyer's region; null = unassigned (owner only). */
  country?: Country | null;
}
