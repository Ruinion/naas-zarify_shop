import type { AppLanguage } from './language';
import type { Country, DeliveryType, PaymentStage, SortOption } from '@/types';

/**
 * Every react-query key the app uses, built in one place.
 *
 * Keys written inline at the call site drift: a mutation invalidates
 * `['orders']` while the screen reads `['orders', filter]`, and nothing fails
 * loudly — the list just never refreshes. Building them here makes the reader
 * and the invalidator use the same function.
 */

/**
 * Everything that selects a product page, so the key and the request can
 * never disagree. `limit` is part of it because Home (20) and the results
 * list (40) share filters but not page size, and a shared key would hand one
 * screen the other's truncated page.
 */
export interface ProductListQuery {
  search?: string;
  categoryId?: string;
  subcategoryId?: string;
  subSubcategoryId?: string;
  sort: SortOption;
  limit: number;
}

export interface DeliveryCalcQuery {
  country: Country | null;
  deliveryType: DeliveryType | null;
  totalWeightKg?: number;
  totalVolumeM3?: number;
}

export const queryKeys = {
  /**
   * Catalog reads. The API resolves category and product text from the
   * request's `Accept-Language`, so the language is part of the key: without
   * it a cache entry filled in Russian would keep serving Russian names to a
   * Turkish session — permanently, for the tree, which is cached forever.
   */
  catalog: {
    categories: (lang: AppLanguage) => ['catalog', lang, 'categories'] as const,
    products: (lang: AppLanguage, query: ProductListQuery) =>
      ['catalog', lang, 'products', query] as const,
    product: (lang: AppLanguage, id: string | undefined) =>
      ['catalog', lang, 'product', id] as const,
    /** Each language has its own banners. */
    banners: (lang: AppLanguage) => ['catalog', lang, 'banners'] as const,
  },

  // Payloads below carry no catalog text — ids, amounts, addresses and the
  // buyer's own input — so they survive a language switch untouched.
  me: () => ['me'] as const,
  /** The «Написать» messengers: store-wide, the same in every language. */
  contacts: () => ['contacts'] as const,
  addresses: () => ['addresses'] as const,
  orders: () => ['orders'] as const,
  order: (id: string | undefined) => ['order', id] as const,
  /** Prefix of every `order(id)`: invalidates them all at once. */
  orderDetails: () => ['order'] as const,
  /**
   * Method names come back in the request language, so it is part of the key.
   * So is the stage: the deposit and the balance can be offered different methods.
   */
  paymentMethods: (lang: AppLanguage, orderId: string | undefined, stage: PaymentStage | undefined) =>
    ['payment-methods', lang, orderId, stage] as const,
  paymentAttempt: (orderId: string | undefined, paymentId: string | null) =>
    ['payment', orderId, paymentId] as const,
  currencyRates: () => ['currency', 'cbr'] as const,
  chatThreads: () => ['chat', 'threads'] as const,
  chatMessages: (partnerId: string | null) => ['chat', 'messages', partnerId] as const,
  /** The checkout's server-cart push, shared by the delivery and confirm steps. */
  cartSync: () => ['checkout', 'cart-sync'] as const,
  deliveryTariffs: () => ['delivery-tariffs'] as const,
  /**
   * The quote prices the SERVER cart, so the synced cart's shape is part of
   * the key: a quantity change on the way back refetches it.
   */
  deliveryQuote: (addressId: string | null, cartWeight: number | undefined, cartVolume: number | undefined, lines: number | undefined) =>
    ['delivery-quote', addressId, cartWeight, cartVolume, lines] as const,
  deliveryCalc: (query: DeliveryCalcQuery) =>
    [
      'delivery-calc',
      query.country,
      query.deliveryType,
      query.totalWeightKg,
      query.totalVolumeM3,
    ] as const,
} as const;
