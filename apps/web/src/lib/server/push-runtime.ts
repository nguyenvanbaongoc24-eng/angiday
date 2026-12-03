import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { createPushHandlers } from './push';

export async function pushHandlers() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, app = process.env.NEXT_PUBLIC_APP_URL;
  if (!url || !key || !app) throw new Error('Push unavailable');
  const parsed = new URL(app);
  if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash || (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)))) throw new Error('Invalid app origin');
  const store = await cookies();
  const client = createServerClient(url, key, { cookies: { getAll: () => store.getAll(), setAll: values => { for (const { name, value, options } of values) store.set(name, value, options); } } });
  return createPushHandlers({
    origin: parsed.origin,
    async user() { const { data, error } = await client.auth.getUser(); return error || !data.user ? null : data.user.id; },
    async save(userId, subscription) { const { error } = await client.from('push_subscriptions').upsert({ user_id: userId, endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth }, { onConflict: 'endpoint' }); if (error) throw new Error('Save failed'); },
    async remove(userId, endpoint) { const { error } = await client.from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', endpoint); if (error) throw new Error('Delete failed'); },
  });
}
export async function pushRoute(request: Request, method: 'post' | 'delete') {
  try { return await (await pushHandlers())[method](request); }
  catch { return Response.json({ error: 'Dịch vụ thông báo chưa sẵn sàng.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
