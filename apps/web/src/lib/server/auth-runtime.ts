import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { createAuthHandlers } from './auth-handlers';

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!url || !key || !appUrl) throw new Error('Auth not configured');
  const app = new URL(appUrl);
  if (app.username || app.password || app.pathname !== '/' || app.search || app.hash || (app.protocol !== 'https:' && !(app.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(app.hostname)))) throw new Error('Invalid app origin');
  return { url, key, appOrigin: app.origin };
}
export function authHandlers() {
  const { url, key, appOrigin } = config();
  return createAuthHandlers({
    appOrigin,
    async client() {
      const cookieStore = await cookies();
      const client = createServerClient(url, key, { cookies: { getAll: () => cookieStore.getAll(), setAll: values => { for (const { name, value, options } of values) cookieStore.set(name, value, options); } } });
      return {
        async magic(email, callback) { const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: callback, shouldCreateUser: true } }); if (error) throw new Error('Auth unavailable'); },
        async google(callback) { const { data, error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback, skipBrowserRedirect: true } }); if (error || !data.url) throw new Error('Auth unavailable'); return data.url; },
        async exchange(code) { const { error } = await client.auth.exchangeCodeForSession(code); if (error) throw new Error('Auth unavailable'); },
        async user() { const { data, error } = await client.auth.getUser(); return error || !data.user ? null : { id: data.user.id }; },
        async signOut() { const { error } = await client.auth.signOut({ scope: 'local' }); if (error) throw new Error('Auth unavailable'); },
      };
    },
    async deleteUser(id) {
      const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!secret) throw new Error('Server key missing');
      const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw new Error('Unable to delete account');
    },
  });
}
export async function route(handler: (handlers: ReturnType<typeof createAuthHandlers>) => Promise<Response>): Promise<Response> {
  try { return await handler(authHandlers()); }
  catch { return Response.json({ error: 'Dịch vụ đăng nhập chưa sẵn sàng.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
