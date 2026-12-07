import { describe, expect, it, vi } from 'vitest';
import {
  TEST_PUSH_PAYLOAD,
  createPushHandlers,
  createPushStatusHandler,
  createPushTestHandler,
  createSlidingWindowLimiter,
  sendAndPrune,
  type Subscription,
} from './push';

const origin = 'https://angiday.example';
const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/example', keys: { p256dh: 'A'.repeat(87), auth: 'B'.repeat(22) } };
function request(method: string, body: unknown) { return new Request(`${origin}/api/push/subscribe`, { method, headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
function testRequest(body: unknown = {}, headers: Record<string, string> = {}) {
  return new Request(`${origin}/api/push/test`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}
function setup(user: string | null = 'user-a') {
  const save = vi.fn(async () => {}), remove = vi.fn(async () => {});
  return { save, remove, handlers: createPushHandlers({ origin, user: async () => user, save, remove }) };
}
describe('push subscriptions', () => {
  it('requires a verified session for both methods', async () => {
    const { handlers, save, remove } = setup(null);
    expect((await handlers.post(request('POST', subscription))).status).toBe(401);
    expect((await handlers.delete(request('DELETE', { endpoint: subscription.endpoint }))).status).toBe(401);
    expect(save).not.toHaveBeenCalled(); expect(remove).not.toHaveBeenCalled();
  });
  it('uses the session identity, not a submitted user id', async () => {
    const { handlers, save, remove } = setup();
    expect((await handlers.post(request('POST', { ...subscription, user_id: 'user-b' }))).status).toBe(200);
    expect(save).toHaveBeenCalledWith('user-a', subscription);
    expect((await handlers.delete(request('DELETE', { endpoint: subscription.endpoint, user_id: 'user-b' }))).status).toBe(200);
    expect(remove).toHaveBeenCalledWith('user-a', subscription.endpoint);
  });
  it('rejects untrusted origins and unsafe endpoints', async () => {
    const { handlers } = setup();
    expect((await handlers.post(new Request(`${origin}/api/push/subscribe`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: JSON.stringify(subscription) }))).status).toBe(403);
    expect((await handlers.post(request('POST', { ...subscription, endpoint: 'https://localhost/internal' }))).status).toBe(400);
    expect((await handlers.post(request('POST', { ...subscription, endpoint: 'https://fcm.googleapis.com.evil.example/push' }))).status).toBe(400);
  });
});
describe('push delivery cleanup', () => {
  it.each([404, 410])('prunes only the expired subscription on %i', async statusCode => {
    const remove = vi.fn(async () => {});
    expect(await sendAndPrune(subscription, async () => { throw { statusCode }; }, remove)).toBe('expired');
    expect(remove).toHaveBeenCalledWith(subscription.endpoint);
  });
  it('does not prune transient failures', async () => {
    const remove = vi.fn(async () => {});
    await expect(sendAndPrune(subscription, async () => { throw { statusCode: 503 }; }, remove)).rejects.toBeDefined();
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('GET /api/push/status', () => {
  it('rejects unauthenticated requests with 401 and does not query count', async () => {
    const count = vi.fn(async () => 2);
    const get = createPushStatusHandler({ user: async () => null, count });
    const res = await get();
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(count).not.toHaveBeenCalled();
  });

  it('returns only subscriptionCount for the verified user without leaking endpoints', async () => {
    const count = vi.fn(async () => 2);
    const get = createPushStatusHandler({ user: async () => 'user-a', count });
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(count).toHaveBeenCalledWith('user-a');
    expect(await res.json()).toEqual({ subscriptionCount: 2 });
  });

  it('returns 503 without leaking internal error details on DB failure', async () => {
    const get = createPushStatusHandler({
      user: async () => 'user-a',
      count: async () => { throw new Error('secret-db-detail'); },
    });
    const res = await get();
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain('secret-db-detail');
  });
});

describe('POST /api/push/test', () => {
  function setupTest(overrides: {
    user?: string | null;
    subscriptions?: Subscription[];
    configured?: boolean;
    send?: (sub: Subscription, payload: string) => Promise<unknown>;
    now?: () => number;
  } = {}) {
    const limiter = createSlidingWindowLimiter(3, 10 * 60 * 1000, { now: overrides.now });
    const listSubscriptions = vi.fn(async () => overrides.subscriptions ?? [subscription]);
    const remove = vi.fn(async () => {});
    const send = vi.fn(overrides.send ?? (async () => ({ statusCode: 201 })));
    const post = createPushTestHandler({
      origin,
      user: async () => (overrides.user === undefined ? 'user-a' : overrides.user),
      listSubscriptions,
      remove,
      send,
      isConfigured: () => overrides.configured ?? true,
      checkRateLimit: (uid) => limiter.check(uid),
    });
    return { post, listSubscriptions, remove, send };
  }

  it('requires authentication, valid origin, and JSON content-type', async () => {
    const { post, listSubscriptions } = setupTest({ user: null });
    expect((await post(testRequest())).status).toBe(401);
    expect(listSubscriptions).not.toHaveBeenCalled();

    const authed = setupTest();
    expect((await authed.post(testRequest({}, { origin: 'https://evil.example' }))).status).toBe(403);
    expect((await authed.post(new Request(`${origin}/api/push/test`, { method: 'POST', headers: { origin, 'content-type': 'text/plain' }, body: '{}' }))).status).toBe(415);
  });

  it('ignores client-supplied user_id and custom payload, sending only to caller with fixed Vietnamese payload', async () => {
    const { post, listSubscriptions, send } = setupTest();
    const res = await post(testRequest({
      user_id: 'user-b',
      title: 'Hacked title',
      body: 'Hacked body',
      endpoint: 'https://fcm.googleapis.com/fcm/send/other-user',
    }));
    expect(res.status).toBe(200);
    expect(listSubscriptions).toHaveBeenCalledWith('user-a');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(subscription, TEST_PUSH_PAYLOAD);
    const json = await res.json();
    expect(json).toMatchObject({ ok: true, status: 'sent', sent: 1, expired: 0, failed: 0 });
    expect(JSON.stringify(json)).not.toContain(subscription.endpoint);
    expect(JSON.stringify(json)).not.toContain(subscription.keys.p256dh);
    expect(JSON.stringify(json)).not.toContain(subscription.keys.auth);
  });

  it('enforces per-user rate limit (3 per 10 minutes) without blocking other users', async () => {
    let clock = 1_000_000;
    const limiter = createSlidingWindowLimiter(3, 10 * 60 * 1000, { now: () => clock });
    const makeHandlerFor = (uid: string) =>
      createPushTestHandler({
        origin,
        user: async () => uid,
        listSubscriptions: async () => [subscription],
        remove: async () => {},
        send: async () => ({ statusCode: 201 }),
        isConfigured: () => true,
        checkRateLimit: (id) => limiter.check(id),
      });

    const userA = makeHandlerFor('user-a');
    const userB = makeHandlerFor('user-b');
    expect((await userA(testRequest())).status).toBe(200);
    expect((await userA(testRequest())).status).toBe(200);
    expect((await userA(testRequest())).status).toBe(200);

    const blocked = await userA(testRequest());
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await blocked.json()).status).toBe('rate_limited');

    // Other user is not affected.
    expect((await userB(testRequest())).status).toBe(200);

    // After 10 minutes window expires, user-a is allowed again.
    clock += 10 * 60 * 1000 + 1;
    expect((await userA(testRequest())).status).toBe(200);
  });

  it('returns 404 when the user has no registered subscriptions', async () => {
    const { post, send } = setupTest({ subscriptions: [] });
    const res = await post(testRequest());
    expect(res.status).toBe(404);
    expect(send).not.toHaveBeenCalled();
    expect((await res.json()).status).toBe('no_subscription');
  });

  it('returns 503 when server VAPID configuration is missing', async () => {
    const { post, listSubscriptions } = setupTest({ configured: false });
    const res = await post(testRequest());
    expect(res.status).toBe(503);
    expect(listSubscriptions).not.toHaveBeenCalled();
    expect((await res.json()).status).toBe('misconfigured');
  });

  it('prunes 404/410 expired subscriptions via sendAndPrune and never leaks endpoint/token', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { post, remove } = setupTest({
        send: async () => {
          throw {
            statusCode: 410,
            endpoint: subscription.endpoint,
            body: `Gone ${subscription.keys.auth}`,
          };
        },
      });
      const res = await post(testRequest());
      expect(res.status).toBe(410);
      expect(remove).toHaveBeenCalledWith('user-a', subscription.endpoint);
      const raw = await res.text();
      expect(raw).not.toContain(subscription.endpoint);
      expect(raw).not.toContain(subscription.keys.p256dh);
      expect(raw).not.toContain(subscription.keys.auth);
      expect(logSpy).not.toHaveBeenCalled();
      expect(errSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      logSpy.mockRestore();
      errSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it('returns 502 without leaking endpoint/token on transient push failure', async () => {
    const { post, remove } = setupTest({
      send: async () => {
        throw {
          statusCode: 503,
          endpoint: subscription.endpoint,
          message: `Failed ${subscription.endpoint} ${subscription.keys.p256dh}`,
        };
      },
    });
    const res = await post(testRequest());
    expect(res.status).toBe(502);
    expect(remove).not.toHaveBeenCalled();
    const raw = await res.text();
    expect(raw).not.toContain(subscription.endpoint);
    expect(raw).not.toContain(subscription.keys.p256dh);
  });
});
