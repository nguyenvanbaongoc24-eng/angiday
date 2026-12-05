import { buildPushPayload, type VapidKeys } from '@block65/webcrypto-web-push';
import type { PushPayload, PushSubscription } from './types';

export interface SendPushResponse {
  status: number;
  retryAfterMs?: number;
}

export function allowedEndpoint(endpoint: string): boolean {
  if (endpoint.length > 2048) return false;
  try {
    const url = new URL(endpoint), host = url.hostname;
    const isSubdomainOf = (suffix: string) =>
      host.length > suffix.length && !host.startsWith('.') && host.endsWith(suffix);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash &&
      (host === 'fcm.googleapis.com'
        || host === 'updates.push.services.mozilla.com'
        || isSubdomainOf('.push.apple.com')
        || isSubdomainOf('.notify.windows.com'));
  } catch { return false; }
}

export function parseRetryAfterMs(header: string | null, nowMs = Date.now()): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - nowMs);
  }
  return undefined;
}

export async function sendWebPush(
  subscription: PushSubscription,
  payload: PushPayload,
  vapid: VapidKeys,
  fetcher: typeof fetch = fetch,
): Promise<SendPushResponse> {
  if (!allowedEndpoint(subscription.endpoint) || typeof vapid.subject !== 'string' || !/^(mailto:|https:\/\/)/.test(vapid.subject)) {
    throw new Error('Invalid push configuration');
  }
  const request = await buildPushPayload(
    { data: JSON.stringify(payload), options: { ttl: 300 } },
    { endpoint: subscription.endpoint, expirationTime: null, keys: subscription.keys },
    vapid,
  );
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetcher(subscription.endpoint, {
      ...request,
      method: 'POST',
      redirect: 'manual',
      signal: controller.signal,
    });
    const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'));
    return retryAfterMs !== undefined ? { status: res.status, retryAfterMs } : { status: res.status };
  } finally {
    clearTimeout(timer);
  }
}
