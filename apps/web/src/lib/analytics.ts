import { useSyncExternalStore } from 'react';
import type { OrderDetail, ProductListItem } from '@zarify/shared-types';
import { getCatalogRubRate } from '@/lib/i18n';

// Yandex Metrica on the storefront, strictly opt-in: nothing loads and no
// event is recorded until the visitor allows analytics in the cookie banner
// (privacy policy §10). A build without NEXT_PUBLIC_YANDEX_METRIKA_ID (local,
// staging) has no counter, no banner and no events at all.

/** The storefront's counter; null when the build has none. */
export const METRIKA_ID: number | null = Number(process.env.NEXT_PUBLIC_YANDEX_METRIKA_ID) || null;

type Ym = ((counter: number, method: string, ...args: unknown[]) => void) & { a?: unknown[][]; l?: number };

declare global {
  interface Window {
    ym?: Ym;
    dataLayer?: unknown[];
  }
}

// ─── Consent ───

export type AnalyticsConsent = 'granted' | 'denied';

const CONSENT_KEY = 'zarify-analytics-consent';
const consentListeners = new Set<() => void>();
/** The answer when the browser refuses storage: it lasts for this page load. */
let unsavedConsent: AnalyticsConsent | null = null;

/** The visitor's saved choice; null until they make one. */
export function readConsent(): AnalyticsConsent | null {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === 'granted' || value === 'denied' ? value : unsavedConsent;
  } catch {
    return unsavedConsent;
  }
}

function subscribeConsent(listener: () => void): () => void {
  consentListeners.add(listener);
  // Another tab answered the banner.
  const onStorage = (e: StorageEvent) => {
    if (e.key === CONSENT_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    consentListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * The saved choice, kept in step across the banner, Settings and the counter.
 * Undefined during server render and hydration: the choice lives in this
 * browser only, so nothing consent-dependent is in the server markup.
 */
export function useAnalyticsConsent(): AnalyticsConsent | null | undefined {
  return useSyncExternalStore(subscribeConsent, readConsent, () => undefined);
}

export function grantAnalytics(): void {
  saveConsent('granted');
}

/**
 * Withdraws consent. A counter already running cannot be unloaded, so its
 * cookies are cleared and the page reloads without it.
 */
export function revokeAnalytics(): void {
  saveConsent('denied');
  clearMetrikaStorage();
  if (window.ym) window.location.reload();
}

function saveConsent(value: AnalyticsConsent): void {
  unsavedConsent = value;
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // Storage refused (some private modes): unsavedConsent keeps the answer
    // for this page load, and the banner asks again on the next one.
  }
  consentListeners.forEach((listener) => listener());
}

// The site's own Metrica cookies and storage keys, as Metrica's help lists
// them (cookie-usage); yandexuid and the like live on Yandex's domains.
const METRIKA_COOKIE = /^(_ym|ymex$|usst$|yabs-sid$)/;
const METRIKA_STORAGE_KEY = /^(_ym|ytm_)|^zz$/;

/** Metrica's cookies and local storage keys, on this host and its parent domain. */
function clearMetrikaStorage(): void {
  const host = window.location.hostname;
  const domains = ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`];
  const names = document.cookie
    .split(';')
    .map((pair) => pair.split('=')[0].trim())
    .filter((name) => METRIKA_COOKIE.test(name));
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ''}`;
    }
  }
  try {
    Object.keys(localStorage)
      .filter((key) => METRIKA_STORAGE_KEY.test(key))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // No storage access: nothing was stored either.
  }
}

// ─── Counter ───

/** Init runs once per page load; a second one would count the visit twice. */
const startedCounters = new Set<number>();

/**
 * The counter code from the Metrica settings page, as a function: a queue
 * that holds calls until tag.js arrives, the script inserted once, then init.
 * The first page view is sent by init; later ones by `metrikaHit`.
 */
export function startMetrika(counter: number): void {
  if (startedCounters.has(counter)) return;
  startedCounters.add(counter);
  const src = `https://mc.yandex.ru/metrika/tag.js?id=${counter}`;
  if (!window.ym) {
    const queue: Ym = (...args: unknown[]) => {
      (queue.a = queue.a ?? []).push(args);
    };
    queue.l = Date.now();
    window.ym = queue;
  }
  if (!Array.from(document.scripts).some((script) => script.src === src)) {
    const script = document.createElement('script');
    script.async = true;
    script.src = src;
    document.head.appendChild(script);
  }
  window.dataLayer = window.dataLayer ?? [];
  window.ym(counter, 'init', {
    ssr: true,
    webvisor: true,
    clickmap: true,
    ecommerce: 'dataLayer',
    referrer: document.referrer,
    url: window.location.href,
    accurateTrackBounce: true,
    trackLinks: true,
  });
}

/** A page view after a client-side navigation (the storefront is a single-page app). */
export function metrikaHit(url: string, referer: string): void {
  if (!METRIKA_ID || !window.ym || readConsent() !== 'granted') return;
  window.ym(METRIKA_ID, 'hit', url, { referer });
}

// ─── Goals ───

/**
 * Goal identifiers: each needs a "JavaScript event" goal with the same
 * identifier in the counter's settings (docs/marketing/seo-and-analytics.md).
 */
export type MetrikaGoal = 'sign_up' | 'order_created';

export function reachGoal(goal: MetrikaGoal): void {
  if (!METRIKA_ID || !window.ym || readConsent() !== 'granted') return;
  window.ym(METRIKA_ID, 'reachGoal', goal);
}

// ─── E-commerce (Metrica reads window.dataLayer) ───

interface EcommerceProduct {
  id: string;
  name: string;
  category?: string;
  variant?: string;
  /** Roubles per unit. */
  price?: number;
  quantity?: number;
}

const roundKopecks = (value: number) => Math.round(value * 100) / 100;

/**
 * A catalog price (yuan) in roubles. Metrica counts only currencies it knows
 * and records zero for others, so every event is in roubles; without a live
 * rate the price is left out rather than guessed.
 */
function catalogPriceRub(cny: number, rubPerCny: number | null = getCatalogRubRate()): number | undefined {
  return rubPerCny ? roundKopecks(cny * rubPerCny) : undefined;
}

/** What an event needs from a product; the product page passes just this from the server. */
export type EcommerceProductSource = Pick<
  ProductListItem,
  'id' | 'sku' | 'name' | 'basePrice' | 'categoryName' | 'subcategoryName' | 'subSubcategoryName'
>;

/** "Женская/Платья/Вечерние": Metrica's category hierarchy. */
function categoryOf(product: EcommerceProductSource): string | undefined {
  const path = [product.categoryName, product.subcategoryName, product.subSubcategoryName].filter(Boolean).join('/');
  return path || undefined;
}

function pushEcommerce(action: 'detail' | 'add' | 'remove' | 'purchase', payload: Record<string, unknown>): void {
  // Recorded only with consent: a queued event would otherwise reach Metrica
  // the moment the visitor allows analytics later on the same page.
  if (!METRIKA_ID || typeof window === 'undefined' || readConsent() !== 'granted') return;
  // The counter must be initialised before its first event. When a product
  // page renders with consent, the page's own effect runs before the
  // counter's (it sits earlier in the tree); starting here is a no-op later.
  startMetrika(METRIKA_ID);
  (window.dataLayer = window.dataLayer ?? []).push({ ecommerce: { currencyCode: 'RUB', [action]: payload } });
}

function catalogProduct(product: EcommerceProductSource, unitPriceCny: number, rubPerCny?: number | null): EcommerceProduct {
  return {
    id: product.sku || product.id,
    name: product.name,
    category: categoryOf(product),
    price: catalogPriceRub(unitPriceCny, rubPerCny),
  };
}

export function trackProductView(product: EcommerceProductSource, rubPerCny: number | null): void {
  pushEcommerce('detail', { products: [catalogProduct(product, product.basePrice, rubPerCny)] });
}

export function trackAddToCart(
  product: EcommerceProductSource,
  quantity: number,
  variant?: { label: string; price: number } | null,
): void {
  pushEcommerce('add', {
    products: [{ ...catalogProduct(product, variant?.price ?? product.basePrice), variant: variant?.label, quantity }],
  });
}

export function trackRemoveFromCart(
  product: EcommerceProductSource,
  quantity: number,
  variant?: { label?: string | null; price?: number } | null,
): void {
  pushEcommerce('remove', {
    products: [
      { ...catalogProduct(product, variant?.price ?? product.basePrice), variant: variant?.label ?? undefined, quantity },
    ],
  });
}

/** A placed order: its lines and estimate are already roubles. */
export function trackPurchase(order: OrderDetail): void {
  pushEcommerce('purchase', {
    actionField: { id: order.orderNumber, revenue: order.total },
    products: (order.items ?? []).map((item) => ({
      id: item.sku || item.productId,
      name: item.name,
      variant: item.variantLabel ?? undefined,
      price: item.unitPrice,
      quantity: item.quantity,
    })),
  });
  reachGoal('order_created');
}
