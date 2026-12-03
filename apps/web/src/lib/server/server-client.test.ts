import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAll: vi.fn(() => []), set: vi.fn(),
  createServerClient: vi.fn(() => ({ name: 'user' })),
  createClient: vi.fn(() => ({ name: 'service' })),
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: mocks.getAll, set: mocks.set }) }));
vi.mock('@supabase/ssr', () => ({ createServerClient: mocks.createServerClient }));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
import { createUserClient, createServiceClient, getAppOrigin } from './server-client';

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe('shared server clients', () => {
  it('builds SSR and server-only clients with isolated cookie handling', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321'); vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'fixture'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'fixture');
    expect(await createUserClient()).toEqual({ name: 'user' });
    expect(createServiceClient()).toEqual({ name: 'service' });
    expect(mocks.createServerClient).toHaveBeenCalledTimes(1);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
  });
  it('requires trusted app origin and server configuration', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.invalid'); expect(getAppOrigin()).toBe('https://app.example.invalid');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://example.invalid'); expect(() => getAppOrigin()).toThrow();
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', ''); expect(() => createServiceClient()).toThrow();
  });
});
