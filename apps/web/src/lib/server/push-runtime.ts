import { createPushHandlers } from './push';
import { createUserClient, getAppOrigin } from './server-client';

export async function pushHandlers() {
  const client = await createUserClient();
  return createPushHandlers({
    origin: getAppOrigin(),
    async user() { const { data, error } = await client.auth.getUser(); return error || !data.user ? null : data.user.id; },
    async save(_userId, subscription) {
      const { error } = await client.rpc('upsert_push_subscription', {
        p_endpoint: subscription.endpoint,
        p_p256dh: subscription.keys.p256dh,
        p_auth: subscription.keys.auth,
      });
      if (error) throw new Error('Save failed');
    },
    async remove(userId, endpoint) { const { error } = await client.from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', endpoint); if (error) throw new Error('Delete failed'); },
  });
}
export async function pushRoute(request: Request, method: 'post' | 'delete') {
  try { return await (await pushHandlers())[method](request); }
  catch { return Response.json({ error: 'Dịch vụ thông báo chưa sẵn sàng.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
