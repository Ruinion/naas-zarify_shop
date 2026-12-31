import { defineConfig, devices } from '@playwright/test';

/**
 * Smoke suite for the storefront's mobile app shell (docs/plans/
 * 2026-10-11-mobile-web-app-shell.md §6, phase 5). Runs against a production
 * build that was made with NEXT_PUBLIC_API_URL=http://127.0.0.1:3999 and the
 * mock API in e2e/mock-api.js — no database, no real backend.
 *
 * Locally, with `next dev` and the mock already running, set E2E_NO_SERVER=1
 * to skip the managed servers.
 *
 * The build also sets NEXT_PUBLIC_YANDEX_METRIKA_ID (any number) so the cookie
 * banner exists. Every test starts with analytics declined, so the banner
 * never covers a button; e2e/seo-analytics.spec.ts clears that to test it.
 */
const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3002';
const MOCK_URL = 'http://127.0.0.1:3999';
const ANALYTICS_DECLINED = {
  cookies: [],
  origins: [
    { origin: new URL(BASE_URL).origin, localStorage: [{ name: 'zarify-analytics-consent', value: 'denied' }] },
  ],
};

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: BASE_URL,
    storageState: ANALYTICS_DECLINED,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // A 412 px Android phone: the shell (tab bar, stack headers, sheets).
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    // The desktop storefront must be untouched by the shell.
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : [
        {
          command: 'node e2e/mock-api.js',
          url: `${MOCK_URL}/categories`,
          reuseExistingServer: !process.env.CI,
          timeout: 30_000,
        },
        {
          command: 'npx next start -p 3002 -H 127.0.0.1',
          url: BASE_URL,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      ],
});
