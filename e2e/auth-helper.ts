import type { BrowserContext } from '@playwright/test';

export interface MockSessionOptions {
  accessToken?: string;
  userId?: string;
  email?: string;
}

export async function setMockSupabaseSession(
  context: BrowserContext,
  options: MockSessionOptions = {},
) {
  const accessToken = options.accessToken ?? 'e2e-valid-token';
  const userId = options.userId ?? '00000000-0000-4000-8000-000000000001';
  const email = options.email ?? 'ngoc@angiday.vn';

  const payload = JSON.stringify({
    access_token: accessToken,
    refresh_token: 'e2e-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: 2_000_000_000,
    user: {
      id: userId,
      email,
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
