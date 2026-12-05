/**
 * Client-side Web Push subscription contract matching C2.3 (`docs/API.md` on `c/C2.3-web-push`):
 * - `POST /api/push/subscribe` with `{ endpoint, keys: { p256dh, auth } }`
 * - `DELETE /api/push/subscribe` with `{ endpoint }`
 *
 * Security: Never log `endpoint`, `p256dh`, or `auth`.
 */

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export type PushErrorCode =
  | 'unauthenticated'
  | 'unsupported'
  | 'missing_vapid'
  | 'server_error';

export type PushSyncResult =
  | { ok: true; subscribed: boolean }
  | { ok: false; code: PushErrorCode; errorMessage: string };

export interface PushSubscriptionService {
  getCurrentSubscription(): Promise<PushSubscriptionPayload | null>;
  subscribe(): Promise<PushSyncResult>;
  unsubscribe(): Promise<PushSyncResult>;
  /** Re-registers an existing browser subscription for the currently signed-in user on the same device. */
  resyncForCurrentUser(): Promise<PushSyncResult>;
}

export interface BrowserPushAdapter {
  isSupported(): boolean;
  getPermission(): NotificationPermission | 'unsupported';
  getExistingSubscription(): Promise<PushSubscriptionLike | null>;
  subscribeBrowser(applicationServerKey: Uint8Array): Promise<PushSubscriptionLike>;
}

export interface PushSubscriptionLike {
  endpoint: string;
  toJSON(): {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
  };
  unsubscribe(): Promise<boolean>;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

export function serializePushSubscription(
  sub: PushSubscriptionLike | null,
): PushSubscriptionPayload | null {
  if (!sub) return null;
  const json = sub.toJSON();
  const endpoint = json.endpoint ?? sub.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, keys: { p256dh, auth } };
}

function createDefaultBrowserAdapter(): BrowserPushAdapter {
  return {
    isSupported() {
      return (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        'serviceWorker' in navigator &&
        'PushManager' in window
      );
    },
    getPermission() {
      if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'unsupported';
      }
      return window.Notification.permission;
    },
    async getExistingSubscription() {
      if (!this.isSupported()) return null;
      const registration = await navigator.serviceWorker.ready;
      return registration.pushManager.getSubscription();
    },
    async subscribeBrowser(applicationServerKey: Uint8Array) {
      const registration = await navigator.serviceWorker.ready;
      const keyBuffer = applicationServerKey.buffer.slice(
        applicationServerKey.byteOffset,
        applicationServerKey.byteOffset + applicationServerKey.byteLength,
      ) as ArrayBuffer;
      return registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBuffer,
      });
    },
  };
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown };
    return typeof data.error === 'string' && data.error.length > 0
      ? data.error
      : fallback;
  } catch {
    return fallback;
  }
}

export interface CreatePushServiceOptions {
  fetchImpl?: typeof fetch;
  adapter?: BrowserPushAdapter;
  vapidPublicKey?: string;
}

export function createPushSubscriptionService(
  options: CreatePushServiceOptions = {},
): PushSubscriptionService {
  const fetchImpl = options.fetchImpl ?? fetch;
  const adapter = options.adapter ?? createDefaultBrowserAdapter();
  const getVapidKey = () =>
    options.vapidPublicKey ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';

  async function postToServer(
    payload: PushSubscriptionPayload,
  ): Promise<PushSyncResult> {
    try {
      const res = await fetchImpl('/api/push/subscribe', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) return { ok: true, subscribed: true };
      if (res.status === 401) {
        return {
          ok: false,
          code: 'unauthenticated',
          errorMessage: 'Vui lòng đăng nhập để đăng ký nhận thông báo đẩy.',
        };
      }
      return {
        ok: false,
        code: 'server_error',
        errorMessage: await readErrorMessage(
          res,
          'Không thể đăng ký thông báo đẩy lúc này. Vui lòng thử lại.',
        ),
      };
    } catch {
      return {
        ok: false,
        code: 'server_error',
        errorMessage: 'Không thể kết nối máy chủ để đăng ký thông báo đẩy.',
      };
    }
  }

  return {
    async getCurrentSubscription(): Promise<PushSubscriptionPayload | null> {
      try {
        const sub = await adapter.getExistingSubscription();
        return serializePushSubscription(sub);
      } catch {
        return null;
      }
    },

    async subscribe(): Promise<PushSyncResult> {
      if (!adapter.isSupported()) {
        return {
          ok: false,
          code: 'unsupported',
          errorMessage: 'Trình duyệt hiện chưa hỗ trợ Web Push.',
        };
      }

      let sub: PushSubscriptionLike | null = null;
      try {
        sub = await adapter.getExistingSubscription();
      } catch {
        return {
          ok: false,
          code: 'server_error',
          errorMessage:
            'Không thể kiểm tra đăng ký thông báo trên trình duyệt. Hãy thử lại.',
        };
      }
      if (!sub) {
        const vapidKey = getVapidKey().trim();
        if (!vapidKey) {
          return {
            ok: false,
            code: 'missing_vapid',
            errorMessage:
              'Máy chủ chưa cấu hình khóa VAPID công khai cho thông báo đẩy.',
          };
        }
        try {
          sub = await adapter.subscribeBrowser(urlBase64ToUint8Array(vapidKey));
        } catch {
          return {
            ok: false,
            code: 'server_error',
            errorMessage:
              'Không thể tạo đăng ký thông báo trên trình duyệt. Hãy thử lại.',
          };
        }
      }

      const payload = serializePushSubscription(sub);
      if (!payload) {
        return {
          ok: false,
          code: 'unsupported',
          errorMessage: 'Trình duyệt không trả đủ khóa mã hóa Web Push.',
        };
      }

      return postToServer(payload);
    },

    async unsubscribe(): Promise<PushSyncResult> {
      if (!adapter.isSupported()) {
        return { ok: true, subscribed: false };
      }

      let sub: PushSubscriptionLike | null = null;
      try {
        sub = await adapter.getExistingSubscription();
      } catch {
        return { ok: true, subscribed: false };
      }
      if (!sub) {
        return { ok: true, subscribed: false };
      }

      const endpoint = sub.toJSON().endpoint ?? sub.endpoint;
      let serverOk = true;
      let serverError = '';
      if (endpoint) {
        try {
          const res = await fetchImpl('/api/push/subscribe', {
            method: 'DELETE',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({ endpoint }),
          });
          if (!res.ok && res.status !== 401 && res.status !== 404) {
            serverOk = false;
            serverError = await readErrorMessage(
              res,
              'Không thể hủy đăng ký trên máy chủ.',
            );
          }
        } catch {
          serverOk = false;
          serverError = 'Không thể kết nối máy chủ để hủy đăng ký thông báo.';
        }
      }

      let browserOk = false;
      try {
        browserOk = await sub.unsubscribe();
      } catch {
        browserOk = false;
      }

      if (!serverOk) {
        return { ok: false, code: 'server_error', errorMessage: serverError };
      }
      if (!browserOk) {
        return {
          ok: false,
          code: 'server_error',
          errorMessage:
            'Đã xóa trên máy chủ nhưng trình duyệt chưa hủy hoàn tất đăng ký thông báo. Hãy thử lại.',
        };
      }
      return { ok: true, subscribed: false };
    },

    async resyncForCurrentUser(): Promise<PushSyncResult> {
      if (!adapter.isSupported() || adapter.getPermission() !== 'granted') {
        return { ok: true, subscribed: false };
      }
      const existing = await this.getCurrentSubscription();
      if (!existing) {
        return { ok: true, subscribed: false };
      }
      return postToServer(existing);
    },
  };
}

export const defaultPushSubscriptionService: PushSubscriptionService =
  createPushSubscriptionService();
