import { defineConfig } from '@playwright/test';

const isProdCi = process.env.PLAYWRIGHT_PROD_CI === '1';

export default defineConfig({
  testDir: './e2e',
  // In production CI (`next start`), skip dev-only `/design` specs (which 404 in prod)
  // and any future specs explicitly marked for live Supabase (`*.live-supabase.spec.ts`).
  testIgnore: isProdCi
    ? [
        '**/design-system.spec.ts',
        '**/lockscreen-preview.spec.ts',
        '**/*.live-supabase.spec.ts',
      ]
    : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3000',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
