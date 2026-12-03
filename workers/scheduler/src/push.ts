import { buildPushPayload, type VapidKeys } from '@block65/webcrypto-web-push';
import type { PushPayload, PushSubscription } from './runner';

function allowedEndpoint(endpoint: string): boolean {
  if (endpoint.length > 2048) return false;
  try {
    const url = new URL(endpoint), host = url.hostname;
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash &&
      (host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com' || host.endsWith('.push.apple.com'));
  } catch { return false; }
}
export async function sendWebPush(subscription: PushSubscription, payload: PushPayload, vapid: VapidKeys, fetcher: typeof fetch = fetch): Promise<number> {
  if (!allowedEndpoint(subscription.endpoint) || typeof vapid.subject !== 'string' || !/^(mailto:|https:\/\/)/.test(vapid.subject)) throw new Error('Invalid push configuration');
  const request = await buildPushPayload({ data: JSON.stringify(payload), options: { ttl: 300 } }, { endpoint: subscription.endpoint, expirationTime: null, keys: subscription.keys }, vapid);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try { return (await fetcher(subscription.endpoint, { ...request, method: 'POST', redirect: 'manual', signal: controller.signal })).status; }
  finally { clearTimeout(timer); }
}
