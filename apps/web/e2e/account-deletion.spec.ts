import { expect, test, type Page } from '@playwright/test';

// The mock API (e2e/mock-api.js) signs in any Bearer token, and its
// /profile/delete-account refuses 'wrong-pass' and 'has-orders'.
async function signIn(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem('access_token', 'e2e-token');
    window.localStorage.setItem('refresh_token', 'e2e-refresh');
  });
}

async function useEnglish(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('zarify-locale', 'en'));
}

async function typePassword(page: Page, password: string) {
  await page.getByLabel('Enter your password to confirm').fill(password);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByRole('button', { name: 'Yes, delete it' }).click();
}

test.describe('account deletion', () => {
  test.beforeEach(async ({ page }) => {
    await useEnglish(page);
  });

  test('signed out, the page explains how to delete the account', async ({ page }) => {
    await page.goto('/account/delete');

    await expect(page.getByText('Your account and your personal data will be deleted.')).toBeVisible();
    await expect(page.getByText('Sign in to delete your account.')).toBeVisible();
    await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete my account' })).toHaveCount(0);
  });

  test('settings lead to the deletion page', async ({ page }) => {
    await signIn(page);
    await page.goto('/settings');

    await page.locator('a[href="/account/delete"]').click();

    await expect(page).toHaveURL(/\/account\/delete$/);
    await expect(page.getByText('What is kept')).toBeVisible();
  });

  test('a wrong password is refused and nothing is deleted', async ({ page }) => {
    await signIn(page);
    await page.goto('/account/delete');

    await typePassword(page, 'wrong-pass');

    await expect(page.getByText('The password is incorrect.')).toBeVisible();
    await expect(page).toHaveURL(/\/account\/delete$/);
  });

  test('orders in progress are named, with a way to the manager', async ({ page }) => {
    await signIn(page);
    await page.goto('/account/delete');

    await typePassword(page, 'has-orders');

    await expect(page.getByText(/ZS-20261019-0004/)).toBeVisible();
    await expect(page.locator('a[href="/chat"]').filter({ hasText: 'Open chat' })).toBeVisible();
  });

  test('the right password deletes the account and signs out', async ({ page }) => {
    await signIn(page);
    await page.goto('/account/delete');

    await typePassword(page, 'Secret123');

    // Catalog is members-only: after logout the gate sends guests to login.
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText('Your account has been deleted.')).toBeVisible();
    expect(await page.evaluate(() => window.localStorage.getItem('access_token'))).toBeNull();
  });
});
