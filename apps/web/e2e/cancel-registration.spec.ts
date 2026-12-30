import { expect, test, type Page } from '@playwright/test';

// A buyer who is not approved cannot sign in, so the refused login is where
// they cancel the registration. The mock API (e2e/mock-api.js) picks the state
// of the account by its email.
async function tryToSignIn(page: Page, email: string, password = 'Secret123') {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('form').getByRole('button', { name: 'Sign In' }).click();
}

test.describe('cancelling a registration', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('zarify-locale', 'en'));
  });

  test('a waiting buyer cancels with the credentials they signed in with', async ({ page }) => {
    await tryToSignIn(page, 'pending@example.com');
    await page.getByRole('button', { name: 'Cancel registration' }).click();
    // Changing the field afterwards must not change whose account goes.
    await page.locator('input[type="email"]').fill('someone-else@example.com');

    const request = page.waitForRequest('**/auth/cancel-registration');
    await page.getByRole('button', { name: 'Yes, delete' }).click();

    expect((await request).postDataJSON()).toEqual({ email: 'pending@example.com', password: 'Secret123' });
    await expect(page.getByText('Registration cancelled. Your data has been deleted.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel registration' })).toHaveCount(0);
    await expect(page.locator('input[type="password"]')).toHaveValue('');
  });

  test('changing their mind sends nothing', async ({ page }) => {
    let sent = 0;
    page.on('request', (r) => {
      if (r.url().endsWith('/auth/cancel-registration')) sent += 1;
    });
    await tryToSignIn(page, 'pending@example.com');

    await page.getByRole('button', { name: 'Cancel registration' }).click();
    await page.getByRole('button', { name: 'No, keep it' }).click();

    await expect(page.getByRole('button', { name: 'Cancel registration' })).toBeVisible();
    expect(sent).toBe(0);
  });

  test('a rejected buyer can delete their data', async ({ page }) => {
    await tryToSignIn(page, 'rejected@example.com');

    await page.getByRole('button', { name: 'Delete my data' }).click();
    await page.getByRole('button', { name: 'Yes, delete' }).click();

    await expect(page.getByText('Registration cancelled. Your data has been deleted.')).toBeVisible();
  });

  test('a buyer asked for new photos can send them or cancel', async ({ page }) => {
    await tryToSignIn(page, 'resubmit@example.com');

    await expect(page.locator('a[href^="/resubmit"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel registration' })).toBeVisible();
  });

  test('an account approved in the meantime is not deleted, and says where to do it', async ({ page }) => {
    await tryToSignIn(page, 'approved-meanwhile@example.com');

    await page.getByRole('button', { name: 'Cancel registration' }).click();
    await page.getByRole('button', { name: 'Yes, delete' }).click();

    await expect(page.getByText(/already approved/)).toBeVisible();
  });

  // The page used to reload on a wrong password, and the message was gone.
  test('a wrong password says so, keeps the email and offers nothing', async ({ page }) => {
    await tryToSignIn(page, 'pending@example.com', 'wrong-pass');

    await expect(page.locator('form').getByText(/Invalid/)).toBeVisible();
    await expect(page.locator('input[type="email"]')).toHaveValue('pending@example.com');
    await expect(page.getByRole('button', { name: 'Cancel registration' })).toHaveCount(0);
  });
});
