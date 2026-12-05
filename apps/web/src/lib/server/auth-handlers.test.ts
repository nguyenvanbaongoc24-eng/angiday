import { describe, expect, it, vi } from 'vitest';
import { BetaGateError, createAuthHandlers, isProtectedPath, safeNext } from './auth-handlers';

function setup(user: { id: string } | null = { id: 'verified-user' }) {
  const auth = { magic: vi.fn().mockResolvedValue(undefined), google: vi.fn().mockResolvedValue('https://auth.example.invalid/authorize'), exchange: vi.fn().mockResolvedValue(undefined), user: vi.fn().mockResolvedValue(user), signOut: vi.fn().mockResolvedValue(undefined), takeMagicSlot: vi.fn().mockResolvedValue(true), recentlyAuthenticated: vi.fn().mockResolvedValue(true) };
  const remove = vi.fn().mockResolvedValue(undefined);
  return { auth, remove, handlers: createAuthHandlers({ client: async () => auth, deleteUser: remove, appOrigin: 'http://localhost:3000' }) };
}
const post = (path: string, value: unknown) => new Request(`http://localhost:3000${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });

describe('auth API', () => {
  it('starts magic-link signup and rejects malformed email', async () => {
    const { handlers, auth } = setup();
    expect((await handlers.magic(post('/api/auth/magic-link', { email: 'bad' }))).status).toBe(400);
    expect((await handlers.magic(post('/api/auth/magic-link', { email: 'fixture@example.invalid' }))).status).toBe(200);
    expect(auth.magic).toHaveBeenCalledTimes(1);
  });
  it('enforces the distributed magic-link limit and fails closed if it is unavailable', async () => {
    const { handlers, auth } = setup();
    auth.takeMagicSlot.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('unavailable'));
    expect((await handlers.magic(post('/api/auth/magic-link', { email: 'fixture@example.invalid' }))).status).toBe(429);
    expect((await handlers.magic(post('/api/auth/magic-link', { email: 'fixture@example.invalid' }))).status).toBe(503);
    expect(auth.magic).not.toHaveBeenCalled();
  });
  it('requires recent authentication before deletion and fails closed on database error', async () => {
    const { handlers, auth, remove } = setup();
    auth.recentlyAuthenticated.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('unavailable'));
    const request = () => new Request('http://localhost:3000/api/account', { method: 'DELETE' });
    const expired = await handlers.deleteAccount(request());
    expect(expired.status).toBe(403); expect((await expired.json()).code).toBe('reauth_required');
    expect((await handlers.deleteAccount(request())).status).toBe(503);
    expect(remove).not.toHaveBeenCalled();
  });
  it('starts Google OAuth with a trusted callback and exchanges a code', async () => {
    const { handlers, auth } = setup();
    expect((await handlers.google(post('/api/auth/google', {}))).status).toBe(200);
    expect(auth.google).toHaveBeenCalledWith('http://localhost:3000/api/auth/callback');
    const response = await handlers.callback(new Request('http://localhost:3000/api/auth/callback?code=fixture'));
    expect(response.status).toBe(303); expect(response.headers.get('location')).toBe('http://localhost:3000/');
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(auth.exchange).toHaveBeenCalledWith('fixture');
  });
  it('signs out only the current session', async () => {
    const { handlers, auth } = setup();
    expect((await handlers.signOut(post('/api/auth/signout', {}))).status).toBe(200);
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    const unauth = setup(null);
    expect((await unauth.handlers.signOut(post('/api/auth/signout', {}))).status).toBe(401);
    expect(unauth.auth.signOut).not.toHaveBeenCalled();
  });
  it('deletes only the verified account and rejects unauthenticated deletion', async () => {
    const { handlers, remove } = setup();
    const request = new Request('http://localhost:3000/api/account', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId: 'forged' }) });
    expect((await handlers.deleteAccount(request)).status).toBe(200);
    expect(remove).toHaveBeenCalledWith('verified-user');
    const bodyless = new Request('http://localhost:3000/api/account', { method: 'DELETE' });
    expect((await handlers.deleteAccount(bodyless)).status).toBe(200);
    const unauth = setup(null);
    expect((await unauth.handlers.deleteAccount(new Request('http://localhost:3000/api/account', { method: 'DELETE', headers: { 'content-type': 'application/json' } }))).status).toBe(401);
    expect(unauth.remove).not.toHaveBeenCalled();
  });
  it('rejects cross-origin mutation requests and prevents open redirects', async () => {
    const { handlers, auth } = setup();
    const request = new Request('http://localhost:3000/api/auth/google', { method: 'POST', headers: { origin: 'https://evil.invalid', 'content-type': 'application/json' }, body: '{}' });
    expect((await handlers.google(request)).status).toBe(403); expect(auth.google).not.toHaveBeenCalled();
    expect(safeNext('//evil.invalid')).toBe('/'); expect(safeNext('/\\evil.invalid')).toBe('/'); expect(safeNext('/settings')).toBe('/settings');
    expect(isProtectedPath('/app')).toBe(true); expect(isProtectedPath('/settings/profile')).toBe(true); expect(isProtectedPath('/s/fixture')).toBe(true); expect(isProtectedPath('/login')).toBe(false);
  });
  it('returns clear 403 Vietnamese messages and callback redirects for beta_full and beta_not_invited', async () => {
    const { handlers, auth } = setup();
    auth.magic.mockRejectedValueOnce(new BetaGateError('beta_full'));
    const fullRes = await handlers.magic(post('/api/auth/magic-link', { email: 'user@example.invalid' }));
    expect(fullRes.status).toBe(403);
    expect(await fullRes.json()).toMatchObject({ code: 'beta_full' });

    auth.magic.mockRejectedValueOnce(new BetaGateError('beta_not_invited'));
    const notInvitedRes = await handlers.magic(post('/api/auth/magic-link', { email: 'user@example.invalid' }));
    expect(notInvitedRes.status).toBe(403);
    expect(await notInvitedRes.json()).toMatchObject({ code: 'beta_not_invited' });

    const cbRes = await handlers.callback(new Request('http://localhost:3000/api/auth/callback?error_description=beta_not_invited'));
    expect(cbRes.status).toBe(303);
    expect(cbRes.headers.get('location')).toBe('http://localhost:3000/login?error=beta_not_invited');
  });
});
