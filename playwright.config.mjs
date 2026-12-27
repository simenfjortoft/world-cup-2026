import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test/e2e',
  testMatch: '*.spec.mjs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,                                 // a flaky guardrail gets ignored: fix it instead of retrying
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: 'http://127.0.0.1:8153/', viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', locale: 'en-GB', timezoneId: 'Europe/Oslo', screenshot: 'only-on-failure' },
  webServer: { command: 'node tools/serve.mjs 8153', url: 'http://127.0.0.1:8153/', reuseExistingServer: !process.env.CI },
});
