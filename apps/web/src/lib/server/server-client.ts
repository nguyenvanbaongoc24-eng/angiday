import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase is not configured');
  return { url, key };
}
export function getAppOrigin(): string {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) throw new Error('App origin is not configured');
  const app = new URL(appUrl);
  if (app.username || app.password || app.pathname !== '/' || app.search || app.hash || (app.protocol !== 'https:' && !(app.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(app.hostname)))) throw new Error('Invalid app origin');
  return app.origin;
}
export async function createUserClient() {
  const { url, key } = supabaseConfig(), cookieStore = await cookies();
  return createServerClient(url, key, { cookies: { getAll: () => cookieStore.getAll(), setAll: values => { for (const { name, value, options } of values) cookieStore.set(name, value, options); } } });
}
export function createServiceClient() {
  const { url } = supabaseConfig(), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('Server key missing');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
