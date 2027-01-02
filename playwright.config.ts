import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4178',
    headless: true,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  },
  projects: [
    {
      name: 'desktop-1280',
      testMatch: /desktop-1280\.spec\.ts/,
      use: {
        viewport: { width: 1280, height: 800 },
        isMobile: false,
        hasTouch: false
      }
    }
  ],
  webServer: {
    command: 'node --experimental-strip-types e2e/server.ts',
    url: 'http://127.0.0.1:4178/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  }
});
