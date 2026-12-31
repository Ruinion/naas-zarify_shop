import { LEGAL_SITE_URL } from '@zarify/shared-types';

/**
 * The storefront's public origin, for canonical links, the sitemap and
 * structured data. A build for another host (staging) sets
 * NEXT_PUBLIC_SITE_URL; without a usable one (unset, or "https://" from an
 * empty deploy variable) it is the production domain the legal documents name.
 */
export const SITE_URL = siteOrigin(process.env.NEXT_PUBLIC_SITE_URL);

function siteOrigin(configured: string | undefined): string {
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Not a URL: fall through to the production domain.
    }
  }
  return LEGAL_SITE_URL;
}

export const SITE_NAME = 'Naas-Zarify';

// Search snippets and link previews are Russian whatever the visitor's UI
// language: the server renders the Russian catalog, and the buyers search
// Yandex in Russian. Every claim must stay true of the shop.
export const SITE_TITLE = 'Naas-Zarify — оптовые закупки одежды, обуви и аксессуаров';
export const SITE_DESCRIPTION =
  'Оптовая платформа для бизнеса: женская, мужская и детская одежда, обувь и аксессуары партиями от минимального лота. ' +
  'Цены за единицу со скидками за объём, доставка по России и Беларуси автотранспортом, железной дорогой и авиа.';

/** The link-preview card of pages without a photo of their own (app/og-image). */
export const OG_IMAGE = { url: '/og-image', width: 1200, height: 630, alt: SITE_NAME };

/**
 * A page's whole Open Graph block. A route's `openGraph` replaces the root
 * layout's instead of merging with it, so a page that names itself in link
 * previews must restate the rest (type, site name, card).
 */
export function pageOpenGraph(title: string, description: string | undefined, path: string) {
  return {
    type: 'website' as const,
    siteName: SITE_NAME,
    locale: 'ru_RU',
    url: path,
    title,
    ...(description ? { description } : {}),
    images: [OG_IMAGE],
  };
}

/**
 * Routes with nothing for a search engine: the buyer's account, cart and
 * checkout, and the sign-in screens. robots.txt closes them to crawlers.
 */
export const PRIVATE_PATHS = [
  '/account',
  '/cart',
  '/chat',
  '/checkout',
  '/favorites',
  '/orders',
  '/profile',
  '/settings',
  '/login',
  '/register',
] as const;

/** True for a private route or anything under one (/orders/123/pay). */
export function isPrivatePath(pathname: string | null): boolean {
  if (!pathname) return false;
  return PRIVATE_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** `path` on the public origin. */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}
