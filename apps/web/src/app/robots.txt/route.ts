import { PRIVATE_PATHS, SITE_URL } from '@/lib/site';

// A route handler rather than app/robots.ts: Next's robots object has no
// field for Yandex's Clean-param directive.

/**
 * Tracking parameters that never change the page. Yandex drops them when it
 * groups URLs, so an ad or newsletter link is not indexed as another copy of
 * the page.
 */
const CLEAN_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'yclid',
  'ysclid',
  'gclid',
  'fbclid',
  '_openstat',
];

function robotsTxt(): string {
  return [
    'User-agent: *',
    'Allow: /',
    // The public "how to delete your account" page the app stores link to.
    'Allow: /account/delete',
    ...PRIVATE_PATHS.map((path) => `Disallow: ${path}`),
    // Search results are thin, endless copies of the catalog pages.
    'Disallow: /catalog/list?search=',
    'Disallow: /*&search=',
    '',
    // Cross-section directive: Yandex reads it outside any User-agent group.
    `Clean-param: ${CLEAN_PARAMS.join('&')}`,
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
}

export function GET() {
  return new Response(robotsTxt(), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
