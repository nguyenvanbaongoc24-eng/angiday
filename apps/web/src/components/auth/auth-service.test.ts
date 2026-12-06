import { describe, expect, it, vi } from 'vitest';
import { isValidEmail, sanitizeNextPath } from './auth-contract';
import { createAuthService } from './auth-service';

describe('auth contract & createAuthService (A4.4 connected to C2.1)', () => {
  it('validates emails client-side before calling POST /api/auth/magic-link', async () => {
    expect(isValidEmail('ngoc@example.com')).toBe(true);
    expect(isValidEmail('invalid-email')).toBe(false);

    const fetchMock = vi.fn();
    const service = createAuthService(fetchMock);

    const bad = await service.requestMagicLink('not-an-email');
    expect(bad.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    const ok = await service.requestMagicLink('Ngoc@Example.com');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/magic-link',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(ok).toEqual({
      ok: true,
      pendingMagicLinkEmail: 'ngoc@example.com',
    });
  });

  it('calls POST /api/auth/google and returns OAuth redirect URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ url: 'https://accounts.google.com/o/oauth2/v2/auth' }),
        { status: 200 },
      ),
    );
    const service = createAuthService(fetchMock);

    const res = await service.signInWithGoogle();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/google',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(res).toEqual({
      ok: true,
      redirectUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    });
  });

  it('calls POST /api/auth/signout and surfaces server errors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Không thể đăng xuất.' }), {
          status: 503,
        }),
      );
    const service = createAuthService(fetchMock);

    expect(await service.signOut()).toEqual({ ok: true });
    expect(await service.signOut()).toEqual({
      ok: false,
      errorMessage: 'Không thể đăng xuất.',
    });
  });

  it('still calls POST /api/auth/signout when push unsubscribe hangs (e.g. blocked service worker)', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    const hangingPush = {
      getCurrentSubscription: vi.fn(),
      subscribe: vi.fn(),
      unsubscribe: vi.fn(() => new Promise<never>(() => {})),
      resyncForCurrentUser: vi.fn(),
    };
    const service = createAuthService(fetchMock, hangingPush, 20);

    expect(await service.signOut()).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/signout',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('sanitizes next redirect paths against open redirects and loops', () => {
    expect(sanitizeNextPath('/settings')).toBe('/settings');
    expect(sanitizeNextPath('/onboarding')).toBe('/onboarding');
    expect(sanitizeNextPath('https://evil.example')).toBe('/');
    expect(sanitizeNextPath('//evil.example/phish')).toBe('/');
    expect(sanitizeNextPath('/\\evil.example/phish')).toBe('/');
    expect(sanitizeNextPath('/login')).toBe('/');
    expect(sanitizeNextPath(null)).toBe('/');
  });
});
