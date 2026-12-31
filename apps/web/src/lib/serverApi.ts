import { CATALOG_CURRENCY, type CategoryItem, type ProductDetail, type ProductListItem } from '@zarify/shared-types';

// Server-side reads of the public catalog, for page metadata, structured data
// and the sitemap. Inside the deployment the web container calls the API on
// the Docker network (API_INTERNAL_URL=http://api:3000, deploy/prod/compose.yml);
// elsewhere it uses the public address the browser bundle was built with.
// Every read degrades to "unavailable" instead of throwing: an API outage must
// never take a page down, it only loses the page its title and markup.
const API_URL = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000').replace(/\/+$/, '');

/** How long a catalog read is reused before the API is asked again. */
const REVALIDATE_SECONDS = 600;
const TIMEOUT_MS = 5_000;
/** The API's page-size cap (products.dto.ts). */
const PRODUCTS_PAGE_SIZE = 100;
/** The sitemap lists at most this many pages of products (5 000). */
const MAX_PRODUCT_PAGES = 50;

export type Fetched<T> =
  | { status: 'ok'; data: T }
  /** The API says there is no such record: the page is a real 404. */
  | { status: 'not-found' }
  /** The API failed or did not answer: nothing can be said about the record. */
  | { status: 'unavailable' };

const SSR_KEY = (process.env.CATALOG_SSR_KEY ?? '').trim();

async function getJson<T>(path: string): Promise<Fetched<T>> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      // The Russian catalog: the language search engines index the shop in.
      // CATALOG_SSR_KEY unlocks catalog GETs without a buyer session (API JWT guard).
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'ru',
        ...(SSR_KEY ? { 'x-catalog-ssr-key': SSR_KEY } : {}),
      },
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // 400 is a malformed id: as absent as an unknown one.
    if (res.status === 404 || res.status === 400) return { status: 'not-found' };
    if (!res.ok) return { status: 'unavailable' };
    return { status: 'ok', data: (await res.json()) as T };
  } catch {
    return { status: 'unavailable' };
  }
}

export function fetchProduct(id: string): Promise<Fetched<ProductDetail>> {
  return getJson<ProductDetail>(`/products/${encodeURIComponent(id)}`);
}

export async function fetchCategories(): Promise<CategoryItem[]> {
  const res = await getJson<CategoryItem[]>('/categories');
  return res.status === 'ok' && Array.isArray(res.data) ? res.data : [];
}

/** Every product a buyer can see (the API lists active and sold-out ones), page by page. */
export async function fetchListedProducts(): Promise<ProductListItem[]> {
  const products: ProductListItem[] = [];
  for (let page = 1; page <= MAX_PRODUCT_PAGES; page++) {
    const res = await getJson<{ data: ProductListItem[]; meta?: { total?: number } }>(
      `/products?page=${page}&pageSize=${PRODUCTS_PAGE_SIZE}`,
    );
    if (res.status !== 'ok') break;
    const batch = res.data.data ?? [];
    products.push(...batch);
    const total = res.data.meta?.total ?? 0;
    if (batch.length < PRODUCTS_PAGE_SIZE || products.length >= total) break;
  }
  return products;
}

/**
 * Roubles per yuan, as the storefront converts catalog prices for display
 * (the owner's rate when set, else the CBR one). Null when the API has none.
 */
export async function fetchCatalogRubRate(): Promise<number | null> {
  const res = await getJson<{ rates?: { code: string; rateToRub: number }[] }>('/currency/cbr');
  if (res.status !== 'ok') return null;
  const rate = res.data.rates?.find((r) => r.code === CATALOG_CURRENCY)?.rateToRub;
  return typeof rate === 'number' && rate > 0 ? rate : null;
}
