import { expect, test, type APIRequestContext } from '@playwright/test';

// What crawlers get from the server (robots.txt, sitemap, page metadata and
// schema.org markup), and the opt-in Yandex Metrica counter. The build has a
// dummy counter id (playwright.config.ts); Metrica's script is stubbed, so no
// test ever talks to Yandex.

const SITE = 'https://naas-zarify.shop';
// Next.js renders metadata into <head> up front for crawlers (htmlLimitedBots).
const YANDEX_BOT = { 'User-Agent': 'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)' };

async function crawl(request: APIRequestContext, path: string) {
  const res = await request.get(path, { headers: YANDEX_BOT });
  return { status: res.status(), html: await res.text() };
}

/** What the page queued for Metrica (the stub never drains it) and its e-commerce events. */
type MetrikaWindow = { ym?: { a?: unknown[][] }; dataLayer?: { ecommerce?: Record<string, unknown> }[] };

function jsonLd(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1]));
}

test.describe('search engines', () => {
  // Server output does not depend on the device.
  test.skip(({ isMobile }) => isMobile, 'desktop project only');

  test('robots.txt closes private pages and points to the sitemap', async ({ request }) => {
    const { status, html: body } = await crawl(request, '/robots.txt');
    expect(status).toBe(200);
    for (const path of ['/cart', '/checkout', '/orders', '/profile', '/chat', '/login']) {
      expect(body).toContain(`Disallow: ${path}\n`);
    }
    expect(body).toContain('Allow: /account/delete\n');
    expect(body).toMatch(/^Clean-param: utm_source&utm_medium&/m);
    expect(body).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });

  test('the Yandex Webmaster verification file is served at the site root', async ({ request }) => {
    const { status, html } = await crawl(request, '/yandex_4beeae182059df92.html');
    expect(status).toBe(200);
    expect(html).toContain('Verification: 4beeae182059df92');
  });

  test('the sitemap lists catalog levels and products from the API', async ({ request }) => {
    const { status, html: xml } = await crawl(request, '/sitemap.xml');
    expect(status).toBe(200);
    expect(xml).toContain(`<loc>${SITE}/</loc>`);
    expect(xml).toContain(`<loc>${SITE}/catalog/c1</loc>`);
    expect(xml).toContain(`<loc>${SITE}/catalog/list?categoryId=c1</loc>`);
    expect(xml).toContain(`<loc>${SITE}/catalog/list?subcategoryId=s1</loc>`);
    expect(xml).toContain(`<loc>${SITE}/catalog/list?subSubcategoryId=ss1</loc>`);
    // A subcategory's screen of types shares its category's title: not listed.
    expect(xml).not.toContain(`${SITE}/catalog/c1?subcategoryId=s1`);
    expect(xml).toContain(`<loc>${SITE}/product/p1</loc>`);
    expect(xml).toContain(`<loc>${SITE}/product/p30</loc>`);
    expect(xml).not.toContain('/checkout');
  });

  test('a product page has its title, canonical link and Product markup in the server HTML', async ({ request }) => {
    const { status, html } = await crawl(request, '/product/p1');
    expect(status).toBe(200);
    expect(html).toContain('<html lang="ru"');
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head).toContain('<title>Платье миди с длинным рукавом, артикул 1000 — купить оптом | Naas-Zarify</title>');
    expect(head).toContain(`<link rel="canonical" href="${SITE}/product/p1"/>`);
    expect(head).toMatch(/<meta property="og:image" content="https:\/\/picsum\.photos\/seed\/p1a\//);

    const product = jsonLd(html).find((d) => d['@type'] === 'Product');
    expect(product).toMatchObject({
      name: 'Платье миди с длинным рукавом, артикул 1000',
      sku: 'SKU-1000',
      category: 'Женская одежда > Платья',
      // 100 yuan at the mock's 12.7 roubles per yuan.
      offers: { priceCurrency: 'RUB', price: 1270, eligibleQuantity: { minValue: 10 } },
    });
    // The shown score blends in a shop baseline: never published as reviews.
    expect(product).not.toHaveProperty('aggregateRating');
    expect(jsonLd(html).some((d) => d['@type'] === 'BreadcrumbList')).toBe(true);
  });

  test('an unknown product answers 404', async ({ request }) => {
    const { status } = await crawl(request, '/product/no-such-product');
    expect(status).toBe(404);
  });

  test('a catalog level names itself in the title', async ({ request }) => {
    const { html } = await crawl(request, '/catalog/list?subcategoryId=s1');
    expect(html).toContain('<title>Платья — купить оптом | Naas-Zarify</title>');
    expect(html).toContain(`<link rel="canonical" href="${SITE}/catalog/list?subcategoryId=s1"/>`);
  });
});

test.describe('analytics consent', () => {
  // A first visit: no saved answer (the suite's default is "declined").
  test.use({ storageState: { cookies: [], origins: [] } });

  let metrikaRequests: string[];

  test.beforeEach(async ({ page }) => {
    // Catalog is members-only; consent still shows on the first authenticated paint.
    await page.addInitScript(() => {
      window.localStorage.setItem('access_token', 'e2e-token');
      window.localStorage.setItem('refresh_token', 'e2e-refresh');
    });
    metrikaRequests = [];
    page.on('request', (r) => {
      if (r.url().startsWith('https://mc.yandex.ru/')) metrikaRequests.push(r.url());
    });
    await page.route('https://mc.yandex.ru/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
    );
  });

  test('nothing loads until the visitor allows analytics, then page views follow navigation', async ({ page }) => {
    await page.goto('/');
    const banner = page.getByTestId('cookie-consent');
    await expect(banner).toBeVisible();
    await expect(banner.getByRole('link')).toHaveAttribute('href', '/privacy');
    expect(metrikaRequests).toEqual([]);

    await page.getByTestId('consent-accept').click();
    await expect(banner).toBeHidden();
    await expect.poll(() => metrikaRequests.some((url) => url.includes('/metrika/tag.js?id=12345678'))).toBe(true);

    // A client-side navigation (tab bar on phones, header on desktop) is a page view of its own.
    await page.locator('a[href="/catalog"]:visible').first().click();
    await expect(page).toHaveURL(/\/catalog$/);
    await expect
      .poll(() =>
        page.evaluate(() =>
          ((window as unknown as MetrikaWindow).ym?.a ?? []).some(
            (args) => args[1] === 'hit' && String(args[2]).endsWith('/catalog'),
          ),
        ),
      )
      .toBe(true);

    // A product page opened with consent already given: the counter starts
    // before its first e-commerce event, which carries the price in roubles.
    await page.goto('/product/p1');
    await expect(page.getByTestId('cookie-consent')).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const w = window as unknown as MetrikaWindow;
          return {
            first: w.ym?.a?.[0]?.[1],
            detail: (w.dataLayer ?? []).map((e) => e.ecommerce?.detail).find(Boolean),
          };
        }),
      )
      .toEqual({
        first: 'init',
        detail: { products: [expect.objectContaining({ id: 'SKU-1000', price: 1270 })] },
      });
  });

  test('declining keeps the counter off until the visitor allows it in Settings', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('consent-decline').click();
    await expect(page.getByTestId('cookie-consent')).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('cookie-consent')).toBeHidden();
    expect(metrikaRequests).toEqual([]);
    expect(await page.evaluate(() => ((window as unknown as MetrikaWindow).dataLayer ?? []).length)).toBe(0);

    await page.goto('/settings');
    await page.getByRole('radio', { name: /Разрешить аналитические cookie/ }).click();
    await expect.poll(() => metrikaRequests.length).toBeGreaterThan(0);
  });
});
