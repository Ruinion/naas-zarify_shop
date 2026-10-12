import { expect, test, type Page } from '@playwright/test';

// Any Bearer token signs in against the mock API (e2e/mock-api.js).
async function signIn(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('access_token', 'e2e-token');
    window.localStorage.setItem('refresh_token', 'e2e-refresh');
  });
}

const tabBar = (page: Page) => page.getByTestId('tab-bar');

test.describe('phone app shell', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone only');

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

  test('checkout runs through the three steps', async ({ page }) => {
    await signIn(page);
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
    await signIn(page);
    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('a[href="/profile/addresses"]')).toBeVisible();
    await expect(page.locator('a[href="/settings"]')).toBeVisible();
  });
});

test.describe('desktop storefront', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop only');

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

  test('cart page keeps its desktop layout', async ({ page }) => {
    await signIn(page);
    await page.goto('/cart');
    await expect(page.locator('table').first()).toBeVisible();
  });
});
