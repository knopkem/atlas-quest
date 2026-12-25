import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  // Vitest unit/integration tests use *.test.ts; Playwright browser specs use *.spec.ts.
  testMatch: '**/*.spec.ts',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      args: [
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--enable-unsafe-swiftshader',
      ],
    },
    screenshot: 'only-on-failure',
  },
});
