import { BetaGateError, createAuthHandlers, detectBetaGateCode } from './auth-handlers';
import { createServiceClient, createUserClient, getAppOrigin } from './server-client';
export function authHandlers() {
  const appOrigin = getAppOrigin();
  return createAuthHandlers({
    appOrigin,
    async client() {
      const client = await createUserClient();
      return {
        async magic(email, callback) {
          const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: callback, shouldCreateUser: true } });
          if (error) {
            const gate = detectBetaGateCode(error.message);
            if (gate) throw new BetaGateError(gate);
            throw new Error('Auth unavailable');
          }
        },
        async google(callback) { const { data, error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback, skipBrowserRedirect: true } }); if (error || !data.url) throw new Error('Auth unavailable'); return data.url; },
        async exchange(code) {
          const { error } = await client.auth.exchangeCodeForSession(code);
          if (error) {
            const gate = detectBetaGateCode(error.message);
            if (gate) throw new BetaGateError(gate);
            throw new Error('Auth unavailable');
          }
        },
        async user() { const { data, error } = await client.auth.getUser(); return error || !data.user ? null : { id: data.user.id }; },
        async takeMagicSlot() { const { data, error } = await client.rpc('take_magic_link_slot'); if (error || typeof data !== 'boolean') throw new Error('Auth unavailable'); return data; },
        async recentlyAuthenticated() { const { data, error } = await client.rpc('current_session_recent'); if (error || typeof data !== 'boolean') throw new Error('Auth unavailable'); return data; },
        async signOut() { const { error } = await client.auth.signOut({ scope: 'local' }); if (error) throw new Error('Auth unavailable'); },
      };
    },
    async deleteUser(id) {
      const admin = createServiceClient();
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw new Error('Unable to delete account');
    },
  });
}
export async function route(handler: (handlers: ReturnType<typeof createAuthHandlers>) => Promise<Response>): Promise<Response> {
  try { return await handler(authHandlers()); }
  catch { return Response.json({ error: 'Dịch vụ đăng nhập chưa sẵn sàng.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
