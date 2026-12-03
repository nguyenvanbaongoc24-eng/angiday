import { describe, expect, it, vi } from 'vitest';
import { createAuthService } from '../auth/auth-service';
import {
  createPushSubscriptionService,
  urlBase64ToUint8Array,
  type BrowserPushAdapter,
  type PushSubscriptionLike,
} from './push-subscription-service';

const SAMPLE_ENDPOINT = 'https://fcm.googleapis.com/fcm/send/sample-token';
const SAMPLE_VAPID =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const SAMPLE_P256DH = 'A'.repeat(87);
const SAMPLE_AUTH = 'a'.repeat(22);

function makeMockSub(
  endpoint = SAMPLE_ENDPOINT,
  unsubscribeImpl = vi.fn(async () => true),
): PushSubscriptionLike {
  return {
    endpoint,
    toJSON: () => ({
      endpoint,
      keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH },
    }),
    unsubscribe: unsubscribeImpl,
  };
}

function makeAdapter(overrides: Partial<BrowserPushAdapter> = {}): BrowserPushAdapter {
  return {
    isSupported: () => true,
    getPermission: () => 'granted',
    getExistingSubscription: vi.fn(async () => null),
    subscribeBrowser: vi.fn(async () => makeMockSub()),
    ...overrides,
  };
}

describe('A4.3 PushSubscriptionService & sign-out detachment', () => {
  it('converts URL-safe base64 VAPID key to Uint8Array', () => {
    const bytes = urlBase64ToUint8Array(SAMPLE_VAPID);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(32);
  });

  it('subscribes via browser PushManager and POSTs {endpoint, keys} to /api/push/subscribe', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 201 }));
    const adapter = makeAdapter();
    const service = createPushSubscriptionService({
      fetchImpl: fetchMock,
      adapter,
      vapidPublicKey: SAMPLE_VAPID,
    });

    const result = await service.subscribe();
    expect(result).toEqual({ ok: true, subscribed: true });
    expect(adapter.subscribeBrowser).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/push/subscribe',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        body: JSON.stringify({
          endpoint: SAMPLE_ENDPOINT,
          keys: { p256dh: SAMPLE_P256DH, auth: SAMPLE_AUTH },
        }),
      }),
    );
  });

  it('returns missing_vapid when no browser subscription exists and VAPID key is empty', async () => {
    const service = createPushSubscriptionService({
      fetchImpl: vi.fn(),
      adapter: makeAdapter(),
      vapidPublicKey: '',
    });

    const result = await service.subscribe();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('missing_vapid');
    }
  });

  it('returns unauthenticated when server responds 401', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: 'Vui lòng đăng nhập.' }), {
          status: 401,
        }),
    );
    const service = createPushSubscriptionService({
      fetchImpl: fetchMock,
      adapter: makeAdapter({
        getExistingSubscription: vi.fn(async () => makeMockSub()),
      }),
      vapidPublicKey: SAMPLE_VAPID,
    });

    const result = await service.subscribe();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('unauthenticated');
    }
  });

  it('unsubscribes by calling DELETE /api/push/subscribe then browser sub.unsubscribe()', async () => {
    const order: string[] = [];
    const browserUnsub = vi.fn(async () => {
      order.push('browser.unsubscribe');
      return true;
    });
    const fetchMock = vi.fn(async () => {
      order.push('DELETE /api/push/subscribe');
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const service = createPushSubscriptionService({
      fetchImpl: fetchMock,
      adapter: makeAdapter({
        getExistingSubscription: vi.fn(async () =>
          makeMockSub(SAMPLE_ENDPOINT, browserUnsub),
        ),
      }),
    });

    const result = await service.unsubscribe();
    expect(result).toEqual({ ok: true, subscribed: false });
    expect(order).toEqual(['DELETE /api/push/subscribe', 'browser.unsubscribe']);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/push/subscribe',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ endpoint: SAMPLE_ENDPOINT }),
      }),
    );
  });

  it('re-subscribes existing device subscription when switching users (resyncForCurrentUser)', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const service = createPushSubscriptionService({
      fetchImpl: fetchMock,
      adapter: makeAdapter({
        getPermission: () => 'granted',
        getExistingSubscription: vi.fn(async () => makeMockSub()),
      }),
    });

    const result = await service.resyncForCurrentUser();
    expect(result).toEqual({ ok: true, subscribed: true });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/push/subscribe',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('detaches push subscription BEFORE calling POST /api/auth/signout during signOut()', async () => {
    const order: string[] = [];
    const mockPushService = {
      getCurrentSubscription: vi.fn(async () => null),
      subscribe: vi.fn(async () => ({ ok: true as const, subscribed: true })),
      unsubscribe: vi.fn(async () => {
        order.push('push.unsubscribe');
        return { ok: true as const, subscribed: false };
      }),
      resyncForCurrentUser: vi.fn(async () => ({
        ok: true as const,
        subscribed: false,
      })),
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      order.push(`POST ${String(input)}`);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const auth = createAuthService(fetchMock, mockPushService);
    const res = await auth.signOut();
    expect(res.ok).toBe(true);
    expect(order).toEqual(['push.unsubscribe', 'POST /api/auth/signout']);
  });

  it('reuses existing browser subscription without creating a duplicate', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const adapter = makeAdapter({
      getExistingSubscription: vi.fn(async () => makeMockSub()),
    });
    const service = createPushSubscriptionService({
      fetchImpl: fetchMock,
      adapter,
      vapidPublicKey: SAMPLE_VAPID,
    });

    const result = await service.subscribe();
    expect(result).toEqual({ ok: true, subscribed: true });
    expect(adapter.subscribeBrowser).not.toHaveBeenCalled();
  });

  it('reports error instead of full opt-out when browser sub.unsubscribe() returns false', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const service = createPushSubscriptionService({
      fetchImpl: fetchMock,
      adapter: makeAdapter({
        getExistingSubscription: vi.fn(async () =>
          makeMockSub(SAMPLE_ENDPOINT, vi.fn(async () => false)),
        ),
      }),
    });

    const result = await service.unsubscribe();
    expect(result.ok).toBe(false);
  });
});
