import type { BrowserContext } from '@playwright/test';

export async function setMockSupabaseSession(context: BrowserContext) {
  const payload = JSON.stringify({
    access_token: 'e2e-valid-token',
    refresh_token: 'e2e-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: 2_000_000_000,
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'ngoc@angiday.vn',
    },
  });
  const encoded = `base64-${Buffer.from(payload, 'utf8').toString('base64url')}`;
  await context.addCookies([
    {
      name: 'sb-127-auth-token',
      value: encoded,
      domain: 'localhost',
      path: '/',
    },
  ]);
}
