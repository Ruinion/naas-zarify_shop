// ─── Home-screen banners ───
//
// The carousel at the top of the storefront's home screen and the app's Home
// tab. Each banner has a wide picture for desktop and, optionally, a taller one
// for phones and the app (phones fall back to the wide one). A banner can be
// limited to some content languages (none = everyone) and to a date window.
//
// The link is stored as one string: a store path that the website and the app
// route the same way (/product/<id>, /catalog/list?…), or an outside web
// address. parseBannerLink is the one gate for both — the API refuses anything
// it returns null for, and the clients route by what it returns. It avoids
// URL/URLSearchParams on purpose: React Native implements only part of them.

/** Pictures are re-encoded to WebP by the API. */
export const BANNER_IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const BANNER_IMAGE_MAX_MB = 10;
export const BANNER_IMAGE_MAX_BYTES = BANNER_IMAGE_MAX_MB * 1024 * 1024;

/** The frames the storefronts draw; pictures of another shape are cropped to fill them. */
export const BANNER_DESKTOP_SIZE = { width: 1920, height: 480 } as const;
export const BANNER_MOBILE_SIZE = { width: 1080, height: 540 } as const;

/** How long each banner stays before the carousel moves on. */
export const BANNER_AUTOPLAY_MS = 5000;

export const BANNER_TITLE_MAX = 120;
export const BANNER_SEARCH_MAX = 100;
export const BANNER_URL_MAX = 2000;

/** A live banner, as the storefronts get it. */
export interface HomeBanner {
  id: string;
  /** Read out by screen readers; null when the manager left it empty. */
  title: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  linkUrl: string | null;
}

export type BannerLink =
  | { kind: 'product'; productId: string }
  | { kind: 'category'; categoryId?: string; subcategoryId?: string; subSubcategoryId?: string }
  | { kind: 'search'; query: string }
  | { kind: 'url'; url: string };

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const PRODUCT_PATH = /^\/product\/([A-Za-z0-9_-]{1,64})$/;
const LIST_PATH = '/catalog/list?';
const LEVEL_KEYS = ['categoryId', 'subcategoryId', 'subSubcategoryId'] as const;
// A host (non-ASCII letters too, for .рф domains), then nothing that could
// break out of an href or a log line. No \p{L}: not every RN engine has it.
const WEB_ADDRESS = /^https?:\/\/[A-Za-z0-9.¡-￿-]+(:\d{1,5})?([/?#][^\s<>"'`]*)?$/i;

/** What a stored link points at; null when it is not a link a banner may have. */
export function parseBannerLink(link: string): BannerLink | null {
  const value = link.trim();
  if (value.length === 0 || value.length > BANNER_URL_MAX) return null;

  if (/^https?:/i.test(value)) return WEB_ADDRESS.test(value) ? { kind: 'url', url: value } : null;

  const product = PRODUCT_PATH.exec(value);
  if (product) return { kind: 'product', productId: product[1] };

  if (!value.startsWith(LIST_PATH)) return null;
  const params = parseQuery(value.slice(LIST_PATH.length));
  if (!params) return null;

  const { search, ...levels } = params;
  if (Object.keys(levels).some((key) => !(LEVEL_KEYS as readonly string[]).includes(key))) return null;
  if (Object.values(levels).some((id) => !ID.test(id))) return null;

  const hasLevel = Object.keys(levels).length > 0;
  if (search !== undefined) {
    const query = search.trim();
    if (hasLevel || query.length === 0 || query.length > BANNER_SEARCH_MAX) return null;
    return { kind: 'search', query };
  }
  return hasLevel ? { kind: 'category', ...levels } : null;
}

/** The stored form of a link; parseBannerLink(bannerLinkHref(x)) gives x back. */
export function bannerLinkHref(link: BannerLink): string {
  switch (link.kind) {
    case 'product':
      return `/product/${link.productId}`;
    case 'search':
      return `${LIST_PATH}search=${encodeURIComponent(link.query.trim())}`;
    case 'category':
      return (
        LIST_PATH +
        LEVEL_KEYS.filter((key) => link[key])
          .map((key) => `${key}=${encodeURIComponent(link[key] as string)}`)
          .join('&')
      );
    case 'url':
      return link.url;
  }
}

/** `a=1&b=2` → { a: '1', b: '2' }; null for a repeated or empty key, or bad escaping. */
function parseQuery(query: string): Record<string, string> | null {
  const result: Record<string, string> = {};
  for (const pair of query.split('&')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) return null;
    let key: string;
    let val: string;
    try {
      key = decodeURIComponent(pair.slice(0, eq));
      val = decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, ' '));
    } catch {
      return null;
    }
    if (key in result) return null;
    result[key] = val;
  }
  return result;
}

export type BannerStatus = 'off' | 'scheduled' | 'live' | 'ended';

/**
 * Where a banner stands at `now`. The API's public query applies the same
 * rules in SQL: on, started (or no start), not yet ended (or no end).
 */
export function bannerStatus(
  banner: { isActive: boolean; startsAt: string | Date | null; endsAt: string | Date | null },
  now: Date = new Date(),
): BannerStatus {
  if (!banner.isActive) return 'off';
  if (banner.endsAt !== null && new Date(banner.endsAt).getTime() <= now.getTime()) return 'ended';
  if (banner.startsAt !== null && new Date(banner.startsAt).getTime() > now.getTime()) return 'scheduled';
  return 'live';
}
