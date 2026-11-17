import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const MOCK = 'http://127.0.0.1:3999';
const AUTH = { Authorization: 'Bearer e2e-token' };

// Any Bearer token signs in against the mock API (e2e/mock-api.js).
async function signIn(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('access_token', 'e2e-token');
    window.localStorage.setItem('refresh_token', 'e2e-refresh');
  });
}

async function clearCart(request: APIRequestContext) {
  await request.delete(`${MOCK}/cart`, { headers: AUTH });
}

async function seedCart(request: APIRequestContext) {
  await clearCart(request);
  await request.post(`${MOCK}/cart`, {
    headers: { ...AUTH, 'Content-Type': 'application/json' },
    data: { productId: 'p1', quantity: 10 },
  });
}

const tabBar = (page: Page) => page.getByTestId('tab-bar');

// The storefront language, as the language picker saves it.
async function useLocale(page: Page, locale: string) {
  await page.addInitScript((code) => window.localStorage.setItem('zarify-locale', code), locale);
}

test.describe('auth gate', () => {
  test('guests are sent to login from the storefront', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
  });

  test('guests are sent to login from a product page', async ({ page }) => {
    await page.goto('/product/p1');
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe('phone app shell', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone only');

  test.beforeEach(async ({ page, request }) => {
    await signIn(page);
    // The mock API keeps one cart for the whole suite; clear it so badge/qty
    // assertions are not polluted by earlier tests.
    await clearCart(request);
  });

  test('home shows the tab bar instead of the desktop header', async ({ page }) => {
    await page.goto('/');
    await expect(tabBar(page)).toBeVisible();
    await expect(tabBar(page).getByRole('link')).toHaveCount(6);
    await expect(page.locator('header').first()).toBeHidden();
    // The Home tab: search pill and the newest-arrivals grid.
    await expect(page.getByRole('searchbox')).toBeVisible();
    await expect(page.getByTestId('product-card').first()).toBeVisible();
  });

  test('tab bar opens the categories tab', async ({ page }) => {
    await page.goto('/');
    await tabBar(page).locator('a[href="/catalog"]').click();
    await expect(page).toHaveURL(/\/catalog$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId('category-tile').first()).toBeVisible();
  });

  test('quick add from a card updates the cart badge', async ({ page }) => {
    await page.goto('/');
    const card = page.getByTestId('product-card').first();
    await card.getByTestId('quick-add').click();
    await expect(page.getByTestId('cart-badge')).toHaveText('1');
  });

  test('favorites survive a reload', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('product-card').first().getByTestId('favorite-toggle').click();
    await tabBar(page).locator('a[href="/favorites"]').click();
    await expect(page.getByTestId('product-card')).toHaveCount(1);
    await page.reload();
    await expect(page.getByTestId('product-card')).toHaveCount(1);
  });

  test('product screen has the sticky stepper and the add-to-cart CTA', async ({ page }) => {
    await page.goto('/product/p1');
    await expect(page.getByTestId('stack-header')).toBeVisible();
    await expect(page.getByTestId('stepper-value')).toHaveValue('10');
    await expect(page.getByTestId('add-to-cart')).toBeVisible();
    await page.getByTestId('add-to-cart').click();
    await expect(page.getByTestId('go-to-cart')).toBeVisible();
  });

  test('checkout runs through the three steps', async ({ page, request }) => {
    await seedCart(request);
    await page.goto('/checkout');
    await expect(page).toHaveURL(/\/checkout\/address$/);
    await expect(page.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('checkout-continue').click();

    await expect(page).toHaveURL(/\/checkout\/delivery$/);
    await page.getByRole('radio').first().click();
    await expect(page.getByTestId('checkout-continue')).toBeEnabled();
    await page.getByTestId('checkout-continue').click();

    await expect(page).toHaveURL(/\/checkout\/confirm$/);
    await expect(page.getByTestId('place-order')).toBeEnabled();
  });

  test('profile tab lists the account rows when signed in', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('a[href="/profile/addresses"]')).toBeVisible();
    await expect(page.locator('a[href="/settings"]')).toBeVisible();
  });

  test('the gallery pages through photos and a video', async ({ page }) => {
    // p5's gallery: photo, video, photo.
    await page.goto('/product/p5');
    const video = page.locator('video[controls]');
    await expect(video).toHaveCount(1);
    await expect(video).toHaveAttribute('preload', 'metadata');
    // Three thumbnails; the second shows the video's first frame, not an <img>.
    const thumbs = page.getByRole('button', { name: /^\d \/ 3$/ });
    await expect(thumbs).toHaveCount(3);
    await expect(thumbs.nth(1).locator('video')).toHaveCount(1);
    await expect(thumbs.nth(1).locator('img')).toHaveCount(0);
  });

  test('the Home tab shows the phone banners and hides them while searching', async ({ page }) => {
    await page.goto('/');
    const track = page.getByTestId('home-banners');
    await expect(track.locator('[aria-roledescription="slide"]')).toHaveCount(3);
    // b1 has a phone picture; b2 has none, so its wide one is shown whole.
    await expect(track.locator('img').nth(0)).toHaveAttribute('src', /banner1m/);
    await expect(track.locator('img').nth(1)).toHaveAttribute('src', /banner2/);
    await expect(track.locator('img').nth(1)).toHaveClass(/object-contain/);

    await page.getByRole('searchbox').fill('платье');
    await expect(track).toBeHidden();
  });

  test('the «Написать» button rides above the tab bar and offers the chat and the messengers', async ({ page }) => {
    await page.goto('/');
    const button = page.getByTestId('contact-button');
    await expect(button).toBeVisible();
    const buttonBox = await button.boundingBox();
    const barBox = await tabBar(page).boundingBox();
    expect(buttonBox && barBox && buttonBox.y + buttonBox.height <= barBox.y).toBeTruthy();

    await button.click();
    const sheet = page.getByTestId('contact-sheet');
    await expect(sheet.getByRole('link', { name: /Чат с администратором/ })).toHaveAttribute('href', '/chat');
    await expect(sheet.getByRole('link', { name: /Telegram/ })).toHaveAttribute('href', 'https://t.me/naas_zarify');
    await expect(sheet.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', /^https:\/\/wa\.me\/79991234567\?text=/);
    // Naming WhatsApp needs Meta's status stated next to it.
    await expect(sheet.getByTestId('contact-meta-disclaimer')).toContainText('Meta');
    // WeChat opens no chat from a link: the ID to copy and the QR code.
    await expect(sheet.getByTestId('contact-wechat')).toContainText('naas-zarify');
    await expect(sheet.getByRole('img', { name: 'QR-код WeChat' })).toBeVisible();
  });

  test('the «Написать» button stays off the chat and checkout, and out of the way while typing', async ({ page }) => {
    await page.goto('/chat');
    await expect(page.getByTestId('tab-bar')).toBeVisible();
    await expect(page.getByTestId('contact-button')).toHaveCount(0);

    await page.goto('/checkout/address');
    await expect(page.getByRole('radio').first()).toBeVisible();
    await expect(page.getByTestId('contact-button')).toHaveCount(0);

    // On the Home tab it steps aside while the search field has the keyboard.
    await page.goto('/');
    await expect(page.getByTestId('contact-button')).toBeVisible();
    await page.getByRole('searchbox').focus();
    await expect(page.getByTestId('contact-button')).toHaveCount(0);
    await page.getByRole('searchbox').blur();
    await expect(page.getByTestId('contact-button')).toBeVisible();
  });

  test('the variant list shows only the variants that can be ordered', async ({ page }) => {
    // p3's size axis lists 30 sizes; only 37 and 38 are orderable (39 is hidden).
    await page.goto('/product/p3');
    const rows = page.getByTestId('variant-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('37');
    await expect(rows.nth(1)).toContainText('38');
  });

  test('variant rows read in the storefront language', async ({ page }) => {
    // p6's colours are translated into Persian.
    await useLocale(page, 'fa');
    await page.goto('/product/p6');
    const rows = page.getByTestId('variant-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('مشکی');
    await expect(rows.nth(1)).toContainText('بژ');
  });

  test('cards and the product page show the rating', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('product-card').first().getByTestId('rating-chip')).toHaveText(/^\d[.,]\d$/);

    // p2 has one real buyer rating: the page shows the score and the count.
    await page.goto('/product/p2');
    const rating = page.getByTestId('product-rating');
    await expect(rating).toBeVisible();
    await expect(rating).toContainText(/4[.,]9/);
    await expect(rating).toContainText('1');
  });

  test('a delivered order lets the buyer rate each product once', async ({ page }) => {
    await page.goto('/orders/o3');
    const card = page.getByTestId('rate-order-card');
    await expect(card).toBeVisible();

    // Four order lines, three products: two variants of one product share a rating.
    const rows = card.getByTestId('rate-row');
    await expect(rows).toHaveCount(3);
    // The second product was rated before.
    await expect(rows.nth(1).getByTestId('rate-star-5')).toHaveAttribute('aria-checked', 'true');

    await rows.first().getByTestId('rate-star-4').click();
    await expect(rows.first().getByTestId('rate-star-4')).toHaveAttribute('aria-checked', 'true');
    await expect(rows.first().getByTestId('rate-note')).toContainText('4');
  });

  test('a new address is standardised from a suggestion and saved', async ({ page }) => {
    await page.goto('/profile/addresses');
    await page.getByTestId('address-add').click();

    // Typing asks the API for suggestions; picking one fills the fields.
    await page.getByTestId('address-search').fill('Тверская 12');
    const suggestion = page.getByTestId('address-suggestion').first();
    await expect(suggestion).toContainText('ул Тверская, д 12');
    await suggestion.click();
    await expect(page.getByTestId('address-city')).toHaveValue('Москва');
    await expect(page.getByTestId('address-street')).toHaveValue('ул Тверская');
    await expect(page.getByTestId('address-building')).toHaveValue('12');
    await expect(page.getByTestId('address-zip')).toHaveValue('125009');

    // The fields stay editable, e.g. for the office number. The label is
    // unique per run: a long-lived local mock API keeps earlier saves.
    const label = `Склад №${Date.now() % 100000}`;
    await page.getByTestId('address-apartment').fill('7');
    await page.getByTestId('address-label').fill(label);
    await page.getByTestId('address-save').click();

    await expect(page.getByTestId('address-form')).toBeHidden();
    await expect(page.getByText(label)).toBeVisible();
    await expect(page.getByText('125009, Москва, ул Тверская, 12, 7')).toBeVisible();
  });
});

test.describe('desktop storefront', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop only');

  test.beforeEach(async ({ page, request }) => {
    await signIn(page);
    await clearCart(request);
  });

  test('home keeps the desktop header and shows no tab bar', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('header').first()).toBeVisible();
    // Rendered for the tab routes so a phone's first paint has it, but hidden
    // from `md` up.
    await expect(tabBar(page)).toBeHidden();
    await expect(page.getByTestId('product-card').first()).toBeVisible();
    // The catalog page must span the viewport (filters at the start, grid
    // beside them), not shrink to its content in the middle of the screen.
    const main = page.locator('main').first();
    const mainBox = await main.boundingBox();
    const pageBox = await main.locator('> *').first().boundingBox();
    expect(pageBox && mainBox && pageBox.width >= mainBox.width - 1).toBeTruthy();
  });

  test('a gallery video plays in the main frame when its thumbnail is picked', async ({ page }) => {
    // p5's gallery: photo, video, photo. The main frame starts on the photo.
    await page.goto('/product/p5');
    const main = page.locator('main').first();
    await expect(main.locator('video[controls]')).toHaveCount(0);
    await main.locator('button:has(video[aria-hidden])').click();
    await expect(main.locator('video[controls]')).toHaveCount(1);
  });

  test('a home banner opens the product it links to', async ({ page }) => {
    await page.goto('/');
    const slides = page.getByTestId('home-banners').locator('[aria-roledescription="slide"]');
    await expect(slides).toHaveCount(3);
    await slides.first().getByRole('link', { name: 'Осенняя распродажа' }).click();
    await expect(page).toHaveURL(/\/product\/p2$/);
  });

  test('the banner arrows page the carousel, and each language gets its own banners', async ({ page }) => {
    await page.goto('/');
    const carousel = page.getByRole('region', { name: 'Акции' });
    const dots = carousel.getByRole('button', { name: /^Баннер \d из 3$/ });
    await expect(dots.nth(0)).toHaveAttribute('aria-current', 'true');
    await carousel.getByRole('button', { name: 'Следующий баннер' }).click();
    await expect(dots.nth(1)).toHaveAttribute('aria-current', 'true');
    // Autoplay can be stopped for good, and started again.
    await carousel.getByRole('button', { name: 'Остановить баннеры' }).click();
    await expect(carousel.getByRole('button', { name: 'Запустить баннеры' })).toBeVisible();

    // b3 is for Russian only.
    await useLocale(page, 'es');
    await page.goto('/');
    await expect(page.getByTestId('home-banners').locator('[aria-roledescription="slide"]')).toHaveCount(2);
  });

  test('on a product page, WhatsApp opens with that product in the first message', async ({ page }) => {
    await page.goto('/product/p1');
    await page.getByTestId('contact-button').click();
    const whatsapp = page.getByTestId('contact-sheet').getByRole('link', { name: /WhatsApp/ });
    const href = await whatsapp.getAttribute('href');
    expect(decodeURIComponent(href?.split('?text=')[1] ?? '')).toContain('/product/p1');
  });

  test('the variant matrix lists only the sizes that can be ordered', async ({ page }) => {
    // p3's size axis lists 30 sizes; only 37 and 38 are orderable (39 is hidden).
    await page.goto('/product/p3');
    const matrix = page.getByTestId('variant-matrix');
    const rows = matrix.getByTestId('variant-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('37');
    await expect(rows.nth(1)).toContainText('38');
    // The quantity column is labelled, not a raw i18n key.
    await expect(matrix).not.toContainText('product.qty');
  });

  test('characteristics and variants read in the storefront language', async ({ page }) => {
    await useLocale(page, 'es');
    await page.goto('/product/p6');
    const characteristics = page.getByTestId('product-characteristic');
    await expect(characteristics.nth(0)).toContainText('Material');
    await expect(characteristics.nth(0)).toContainText('Viscosa');
    // Translated into Russian only: the English base, not the Russian.
    await expect(characteristics.nth(1)).toContainText('Width');
    await expect(characteristics.nth(1)).toContainText('140 cm');

    const matrix = page.getByTestId('variant-matrix');
    await expect(matrix).toContainText('Color');
    await expect(matrix.getByTestId('variant-row').nth(0)).toContainText('Negro');
    await expect(matrix.getByTestId('variant-row').nth(1)).toContainText('Beige');
  });

  test('section headings read in the storefront language', async ({ page }) => {
    await useLocale(page, 'tr');
    const russianHeadings = /Описание|Характеристики|Варианты|Итого/;

    // p1 has no variants, so its order summary carries the total row.
    await page.goto('/product/p1');
    const main = page.locator('main').first();
    await expect(main.locator('h2', { hasText: 'Açıklama' })).toBeVisible();
    await expect(main.locator('h2', { hasText: 'Özellikler' })).toBeVisible();
    await expect(main.locator('tfoot')).toContainText('Toplam');
    await expect(main).not.toContainText(russianHeadings);

    await page.goto('/product/p6');
    await expect(page.getByTestId('variant-matrix').locator('h2')).toHaveText('Varyantlar');
    await expect(main).not.toContainText(russianHeadings);
  });

  test('cart page keeps its desktop layout', async ({ page, request }) => {
    await seedCart(request);
    await page.goto('/cart');
    await expect(page.locator('table').first()).toBeVisible();
  });
});
