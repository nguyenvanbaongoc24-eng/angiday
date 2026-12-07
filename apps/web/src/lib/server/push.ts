export interface Subscription { endpoint: string; keys: { p256dh: string; auth: string } }
interface Dependencies {
  origin: string;
  user(): Promise<string | null>;
  save(userId: string, subscription: Subscription): Promise<void>;
  remove(userId: string, endpoint: string): Promise<void>;
}
export interface PushStatusDependencies {
  user(): Promise<string | null>;
  count(userId: string): Promise<number>;
}
export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };
export interface PushTestDependencies {
  origin: string;
  user(): Promise<string | null>;
  listSubscriptions(userId: string): Promise<Subscription[]>;
  remove(userId: string, endpoint: string): Promise<void>;
  send(subscription: Subscription, payload: string): Promise<unknown>;
  isConfigured(): boolean;
  checkRateLimit(userId: string): RateLimitDecision;
}

export const TEST_PUSH_PAYLOAD = JSON.stringify({
  title: 'Angiday – Thông báo thử',
  body: 'Thiết bị của bạn đã sẵn sàng nhận gợi ý món ăn trước bữa.',
  icon: '/icons/icon-192.png',
  data: {},
});

const MAX_TEST_DEVICES_PER_USER = 10;

export function createSlidingWindowLimiter(
  limit: number,
  windowMs: number,
  options: { maxKeys?: number; now?: () => number } = {},
) {
  const maxKeys = options.maxKeys ?? 5000;
  const now = options.now ?? (() => Date.now());
  const hits = new Map<string, number[]>();

  return {
    check(key: string): RateLimitDecision {
      const ts = now();
      const cutoff = ts - windowMs;
      const existing = hits.get(key)?.filter((t) => t > cutoff) ?? [];
      if (existing.length >= limit) {
        hits.set(key, existing);
        const oldest = existing[0] ?? ts;
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - ts) / 1000));
        return { allowed: false, retryAfterSeconds };
      }
      if (!hits.has(key) && hits.size >= maxKeys) {
        for (const [k, times] of hits) {
          const fresh = times.filter((t) => t > cutoff);
          if (fresh.length === 0) hits.delete(k);
          else hits.set(k, fresh);
          if (hits.size < maxKeys) break;
        }
        if (hits.size >= maxKeys) {
          const firstKey = hits.keys().next().value;
          if (firstKey !== undefined) hits.delete(firstKey);
        }
      }
      existing.push(ts);
      hits.set(key, existing);
      return { allowed: true };
    },
  };
}

function safeEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value), host = url.hostname;
    const isSubdomainOf = (suffix: string) =>
      host.length > suffix.length && !host.startsWith('.') && host.endsWith(suffix);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash &&
      (host === 'fcm.googleapis.com'
        || host === 'updates.push.services.mozilla.com'
        || isSubdomainOf('.push.apple.com')
        || isSubdomainOf('.notify.windows.com'));
  } catch { return false; }
}
function jsonResponse(body: Record<string, unknown>, status = 200, extraHeaders?: Record<string, string>) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...extraHeaders } });
}
function response(error?: string, status = 200) {
  return jsonResponse(error ? { error } : { ok: true }, status);
}
export function createPushHandlers(deps: Dependencies) {
  async function handle(request: Request, method: 'post' | 'delete') {
    if (request.headers.get('origin') && request.headers.get('origin') !== deps.origin) return response('Nguồn yêu cầu không hợp lệ.', 403);
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return response('Yêu cầu phải dùng JSON.', 415);
    try {
      const user = await deps.user();
      if (!user) return response('Vui lòng đăng nhập.', 401);
      let body: unknown;
      try { body = await request.json(); } catch { return response('Dữ liệu không hợp lệ.', 400); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return response('Dữ liệu không hợp lệ.', 400);
      const data = body as Record<string, unknown>;
      if (!safeEndpoint(data.endpoint)) return response('Dữ liệu không hợp lệ.', 400);
      if (method === 'delete') await deps.remove(user, data.endpoint);
      else {
        if (!data.keys || typeof data.keys !== 'object' || Array.isArray(data.keys)) return response('Dữ liệu không hợp lệ.', 400);
        const keys = data.keys as Record<string, unknown>;
        if (typeof keys.p256dh !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(keys.p256dh) || typeof keys.auth !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(keys.auth)) return response('Dữ liệu không hợp lệ.', 400);
        await deps.save(user, { endpoint: data.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
      }
      return response();
    } catch { return response('Dịch vụ thông báo chưa sẵn sàng.', 503); }
  }
  return { post: (request: Request) => handle(request, 'post'), delete: (request: Request) => handle(request, 'delete') };
}
export function createPushStatusHandler(deps: PushStatusDependencies) {
  return async function get() {
    try {
      const user = await deps.user();
      if (!user) return response('Vui lòng đăng nhập.', 401);
      const rawCount = await deps.count(user);
      const subscriptionCount = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 0;
      return jsonResponse({ subscriptionCount }, 200);
    } catch {
      return response('Dịch vụ thông báo chưa sẵn sàng.', 503);
    }
  };
}
export function createPushTestHandler(deps: PushTestDependencies) {
  return async function post(request: Request) {
    if (request.headers.get('origin') && request.headers.get('origin') !== deps.origin) {
      return response('Nguồn yêu cầu không hợp lệ.', 403);
    }
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return response('Yêu cầu phải dùng JSON.', 415);
    }
    try {
      const userId = await deps.user();
      if (!userId) return response('Vui lòng đăng nhập.', 401);

      if (!deps.isConfigured()) {
        return jsonResponse({
          ok: false,
          status: 'misconfigured',
          error: 'Máy chủ chưa cấu hình đủ khóa VAPID để gửi thông báo thử. Liên hệ quản trị.',
        }, 503);
      }

      const rate = deps.checkRateLimit(userId);
      if (!rate.allowed) {
        return jsonResponse(
          {
            ok: false,
            status: 'rate_limited',
            retryAfterSeconds: rate.retryAfterSeconds,
            error: 'Bạn vừa gửi quá nhiều thông báo thử. Hãy đợi vài phút rồi thử lại.',
          },
          429,
          { 'Retry-After': String(rate.retryAfterSeconds) },
        );
      }

      // Always ignore any client-supplied body/userId/payload; only query caller's own subscriptions.
      const subscriptions = (await deps.listSubscriptions(userId)).slice(0, MAX_TEST_DEVICES_PER_USER);
      if (subscriptions.length === 0) {
        return jsonResponse({
          ok: false,
          status: 'no_subscription',
          sent: 0,
          expired: 0,
          failed: 0,
          error: 'Chưa có thiết bị nào đăng ký thông báo cho tài khoản này. Hãy bấm bật thông báo trước.',
        }, 404);
      }

      let sent = 0;
      let expired = 0;
      let failed = 0;
      for (const subscription of subscriptions) {
        try {
          const outcome = await sendAndPrune(
            subscription,
            (sub) => deps.send(sub, TEST_PUSH_PAYLOAD),
            (endpoint) => deps.remove(userId, endpoint),
          );
          if (outcome === 'sent') sent += 1;
          else expired += 1;
        } catch {
          failed += 1;
        }
      }

      if (sent > 0) {
        return jsonResponse({
          ok: true,
          status: 'sent',
          sent,
          expired,
          failed,
          message:
            expired > 0
              ? 'Đã gửi thông báo thử và tự động dọn đăng ký cũ đã hết hạn.'
              : 'Đã gửi thông báo thử tới thiết bị của bạn.',
        }, 200);
      }

      if (expired > 0 && failed === 0) {
        return jsonResponse({
          ok: false,
          status: 'expired',
          sent: 0,
          expired,
          failed: 0,
          error: 'Đăng ký thông báo trên thiết bị đã hết hạn và đã được dọn dẹp. Hãy bật lại thông báo.',
        }, 410);
      }

      return jsonResponse({
        ok: false,
        status: 'failed',
        sent: 0,
        expired,
        failed,
        error: 'Không thể gửi thông báo thử tới máy chủ đẩy lúc này. Vui lòng thử lại sau.',
      }, 502);
    } catch {
      return response('Dịch vụ thông báo chưa sẵn sàng.', 503);
    }
  };
}
export async function sendAndPrune(subscription: Subscription, send: (subscription: Subscription) => Promise<unknown>, remove: (endpoint: string) => Promise<void>): Promise<'sent' | 'expired'> {
  if (!safeEndpoint(subscription.endpoint)) throw new Error('Invalid push endpoint');
  try { await send(subscription); return 'sent'; }
  catch (error) {
    const status = typeof error === 'object' && error !== null && 'statusCode' in error ? error.statusCode : undefined;
    if (status !== 404 && status !== 410) throw new Error('Push delivery failed');
    await remove(subscription.endpoint); return 'expired';
  }
}
