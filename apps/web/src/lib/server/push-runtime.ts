import * as webpush from 'web-push';
import {
  createPushHandlers,
  createPushStatusHandler,
  createPushTestHandler,
  createSlidingWindowLimiter,
  type Subscription,
} from './push';
import { createUserClient, getAppOrigin } from './server-client';

const TEST_PUSH_LIMIT = 3;
const TEST_PUSH_WINDOW_MS = 10 * 60 * 1000;
const testPushLimiter = createSlidingWindowLimiter(TEST_PUSH_LIMIT, TEST_PUSH_WINDOW_MS);

function getVapidConfig(): { subject: string; publicKey: string; privateKey: string } | null {
  const subject = (process.env.VAPID_SUBJECT ?? '').trim();
  const publicKey = (
    process.env.VAPID_PUBLIC_KEY ??
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ??
    ''
  ).trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY ?? '').trim();
  if (!subject || !publicKey || !privateKey) return null;
  if (!subject.startsWith('mailto:') && !subject.startsWith('https://')) return null;
  return { subject, publicKey, privateKey };
}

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

export async function pushStatusRoute() {
  try {
    const client = await createUserClient();
    const handler = createPushStatusHandler({
      async user() {
        const { data, error } = await client.auth.getUser();
        return error || !data.user ? null : data.user.id;
      },
      async count(userId) {
        const { count, error } = await client
          .from('push_subscriptions')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId);
        if (error) throw new Error('Count failed');
        return count ?? 0;
      },
    });
    return await handler();
  } catch {
    return Response.json(
      { error: 'Dịch vụ thông báo chưa sẵn sàng.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function pushTestRoute(request: Request) {
  try {
    const client = await createUserClient();
    const vapid = getVapidConfig();
    const handler = createPushTestHandler({
      origin: getAppOrigin(),
      async user() {
        const { data, error } = await client.auth.getUser();
        return error || !data.user ? null : data.user.id;
      },
      isConfigured: () => vapid !== null,
      checkRateLimit: (userId) => testPushLimiter.check(userId),
      async listSubscriptions(userId): Promise<Subscription[]> {
        const { data, error } = await client
          .from('push_subscriptions')
          .select('endpoint, p256dh, auth')
          .eq('user_id', userId)
          .limit(10);
        if (error) throw new Error('List failed');
        return (data ?? []).map((row) => ({
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
        }));
      },
      async remove(userId, endpoint) {
        const { error } = await client
          .from('push_subscriptions')
          .delete()
          .eq('user_id', userId)
          .eq('endpoint', endpoint);
        if (error) throw new Error('Delete failed');
      },
      async send(subscription, payload) {
        if (!vapid) throw new Error('VAPID not configured');
        await webpush.sendNotification(subscription, payload, {
          vapidDetails: vapid,
          TTL: 60,
          timeout: 10_000,
          contentEncoding: 'aes128gcm',
        });
      },
    });
    return await handler(request);
  } catch {
    return Response.json(
      { error: 'Dịch vụ thông báo chưa sẵn sàng.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
