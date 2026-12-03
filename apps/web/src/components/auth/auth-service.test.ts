import { describe, expect, it } from 'vitest';
import { isValidEmail, sanitizeNextPath } from './auth-contract';
import { localAuthService } from './auth-service';

describe('auth contract & localAuthService (A2.3)', () => {
  it('validates emails and rejects malformed addresses', async () => {
    expect(isValidEmail('ngoc@example.com')).toBe(true);
    expect(isValidEmail('invalid-email')).toBe(false);

    const bad = await localAuthService.requestMagicLink('not-an-email');
    expect(bad.ok).toBe(false);
    expect(bad.errorMessage).toContain('Email');

    const ok = await localAuthService.requestMagicLink('Ngoc@Example.com');
    expect(ok).toEqual({ ok: true, pendingMagicLinkEmail: 'ngoc@example.com' });
  });

  it('sanitizes next redirect paths against open redirects', () => {
    expect(sanitizeNextPath('/settings')).toBe('/settings');
    expect(sanitizeNextPath('/onboarding')).toBe('/onboarding');
    expect(sanitizeNextPath('https://evil.example')).toBe('/');
    expect(sanitizeNextPath('//evil.example/phish')).toBe('/');
    expect(sanitizeNextPath('/\\evil.example/phish')).toBe('/');
    expect(sanitizeNextPath('/login')).toBe('/');
    expect(sanitizeNextPath(null)).toBe('/');
  });

  it('completes magic-link and google stub sign-in flows', async () => {
    const ml = await localAuthService.completeMagicLinkDemo('ban@angiday.vn');
    expect(ml.ok).toBe(true);
    expect(ml.session?.user.provider).toBe('magic-link');

    const g = await localAuthService.signInWithGoogle();
    expect(g.ok).toBe(true);
    expect(g.session?.user.provider).toBe('google');
  });
});
