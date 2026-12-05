export interface Subscription { endpoint: string; keys: { p256dh: string; auth: string } }
interface Dependencies {
  origin: string;
  user(): Promise<string | null>;
  save(userId: string, subscription: Subscription): Promise<void>;
  remove(userId: string, endpoint: string): Promise<void>;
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
function response(error?: string, status = 200) { return Response.json(error ? { error } : { ok: true }, { status, headers: { 'Cache-Control': 'no-store' } }); }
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
export async function sendAndPrune(subscription: Subscription, send: (subscription: Subscription) => Promise<unknown>, remove: (endpoint: string) => Promise<void>): Promise<'sent' | 'expired'> {
  if (!safeEndpoint(subscription.endpoint)) throw new Error('Invalid push endpoint');
  try { await send(subscription); return 'sent'; }
  catch (error) {
    const status = typeof error === 'object' && error !== null && 'statusCode' in error ? error.statusCode : undefined;
    if (status !== 404 && status !== 410) throw new Error('Push delivery failed');
    await remove(subscription.endpoint); return 'expired';
  }
}
