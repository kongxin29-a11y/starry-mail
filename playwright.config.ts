import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:4178',
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    headless: true
  },
  webServer: {
    command: 'node --experimental-strip-types e2e/server.ts',
    url: 'http://127.0.0.1:4178/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  }
});
