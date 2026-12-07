/**
 * Client-side Web Push subscription contract:
 * - `POST /api/push/subscribe` with `{ endpoint, keys: { p256dh, auth } }`
 * - `DELETE /api/push/subscribe` with `{ endpoint }`
 * - `GET /api/push/status` returning `{ subscriptionCount }`
 * - `POST /api/push/test` sending a rate-limited test push to caller's own devices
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

export type PushServerStatusResult =
  | { ok: true; subscriptionCount: number }
  | { ok: false; code: 'unauthenticated' | 'server_error'; errorMessage: string };

export type PushTestSendResult =
  | { ok: true; message: string; sent: number; expired: number }
  | {
      ok: false;
      code:
        | 'unauthenticated'
        | 'no_subscription'
        | 'rate_limited'
        | 'expired'
        | 'misconfigured'
        | 'server_error';
      errorMessage: string;
      retryAfterSeconds?: number;
    };

export interface PushSubscriptionService {
  isServiceWorkerReady?(): Promise<boolean>;
  getCurrentSubscription(): Promise<PushSubscriptionPayload | null>;
  getServerStatus?(): Promise<PushServerStatusResult>;
  sendTestNotification?(): Promise<PushTestSendResult>;
  subscribe(): Promise<PushSyncResult>;
  unsubscribe(): Promise<PushSyncResult>;
  /** Re-registers an existing browser subscription for the currently signed-in user on the same device. */
  resyncForCurrentUser(): Promise<PushSyncResult>;
}

export interface BrowserPushAdapter {
  isSupported(): boolean;
  getPermission(): NotificationPermission | 'unsupported';
  isServiceWorkerReady?(): Promise<boolean>;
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

const SAFE_BROWSER_ERROR_LABELS: Record<string, string> = {
  NotAllowedError:
    'Trình duyệt từ chối cấp quyền hoặc chưa cho phép đăng ký thông báo.',
  AbortError:
    'Trình duyệt hủy quá trình đăng ký push (kiểm tra kết nối mạng, khóa VAPID hoặc mở lại ứng dụng).',
  InvalidStateError:
    'Trạng thái đăng ký push trên trình duyệt không khớp. Hãy thử tắt rồi bật lại hoặc cài lại ứng dụng.',
  InvalidAccessError:
    'Khóa VAPID không hợp lệ hoặc ứng dụng đang giữ bản cũ. Hãy cài lại ứng dụng.',
  NotSupportedError:
    'Thiết bị hoặc trình duyệt hiện không hỗ trợ tạo đăng ký thông báo đẩy.',
  SecurityError:
    'Ngữ cảnh bảo mật không hợp lệ (cần HTTPS; trên iOS cần mở từ biểu tượng Màn hình chính).',
  TimeoutError:
    'Service worker chưa sẵn sàng (hết thời gian chờ). Hãy tải lại trang hoặc cài lại ứng dụng.',
};

export function sanitizePushErrorDetail(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const rawName =
    'name' in error && typeof error.name === 'string' ? error.name.trim() : '';
  const safeName = /^[A-Za-z][A-Za-z0-9_]{1,40}$/.test(rawName) ? rawName : '';
  if (safeName && SAFE_BROWSER_ERROR_LABELS[safeName]) {
    return `${SAFE_BROWSER_ERROR_LABELS[safeName]} (${safeName})`;
  }
  const rawMsg =
    'message' in error && typeof error.message === 'string'
      ? error.message.trim()
      : '';
  if (!rawMsg) return safeName ? `Mã lỗi trình duyệt: ${safeName}.` : null;
  const scrubbed = rawMsg
    .replace(/https?:\/\/\S+/gi, '[đã che URL]')
    .replace(/[A-Za-z0-9+/_-]{24,}=*/g, '[đã che]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  if (!scrubbed) return safeName ? `Mã lỗi trình duyệt: ${safeName}.` : null;
  return safeName ? `${safeName}: ${scrubbed}` : scrubbed;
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

function waitForServiceWorkerReady(timeoutMs: number): Promise<ServiceWorkerRegistration> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error('Service worker ready timed out');
      err.name = 'TimeoutError';
      reject(err);
    }, timeoutMs);
    navigator.serviceWorker.ready
      .then((reg) => {
        clearTimeout(timer);
        resolve(reg);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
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
    async isServiceWorkerReady() {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        return false;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.active) return true;
        const readyReg = await waitForServiceWorkerReady(1200);
        return Boolean(readyReg?.active);
      } catch {
        return false;
      }
    },
    async getExistingSubscription() {
      if (!this.isSupported()) return null;
      const registration = await waitForServiceWorkerReady(3000);
      return registration.pushManager.getSubscription();
    },
    async subscribeBrowser(applicationServerKey: Uint8Array) {
      const registration = await waitForServiceWorkerReady(4000);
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
      : `${fallback} (HTTP ${res.status})`;
  } catch {
    return `${fallback} (HTTP ${res.status})`;
  }
}

export interface CreatePushServiceOptions {
  fetchImpl?: typeof fetch;
  adapter?: BrowserPushAdapter;
  vapidPublicKey?: string;
}

export function createPushSubscriptionService(
  options: CreatePushServiceOptions = {},
): Required<PushSubscriptionService> {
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
          'Không thể lưu đăng ký thông báo lên máy chủ.',
        ),
      };
    } catch (err) {
      const detail = sanitizePushErrorDetail(err);
      return {
        ok: false,
        code: 'server_error',
        errorMessage: detail
          ? `Không thể kết nối máy chủ để đăng ký thông báo đẩy (${detail}).`
          : 'Không thể kết nối máy chủ để đăng ký thông báo đẩy.',
      };
    }
  }

  return {
    async isServiceWorkerReady(): Promise<boolean> {
      if (typeof adapter.isServiceWorkerReady === 'function') {
        try {
          return await adapter.isServiceWorkerReady();
        } catch {
          return false;
        }
      }
      return adapter.isSupported();
    },

    async getCurrentSubscription(): Promise<PushSubscriptionPayload | null> {
      try {
        const sub = await adapter.getExistingSubscription();
        return serializePushSubscription(sub);
      } catch {
        return null;
      }
    },

    async getServerStatus(): Promise<PushServerStatusResult> {
      try {
        const res = await fetchImpl('/api/push/status', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        if (res.status === 401) {
          return {
            ok: false,
            code: 'unauthenticated',
            errorMessage: 'Vui lòng đăng nhập để kiểm tra trạng thái đăng ký trên máy chủ.',
          };
        }
        if (!res.ok) {
          return {
            ok: false,
            code: 'server_error',
            errorMessage: await readErrorMessage(
              res,
              'Không thể kiểm tra trạng thái đăng ký trên máy chủ.',
            ),
          };
        }
        const data = (await res.json()) as { subscriptionCount?: unknown };
        const count =
          typeof data.subscriptionCount === 'number' &&
          Number.isFinite(data.subscriptionCount) &&
          data.subscriptionCount > 0
            ? Math.floor(data.subscriptionCount)
            : 0;
        return { ok: true, subscriptionCount: count };
      } catch (err) {
        const detail = sanitizePushErrorDetail(err);
        return {
          ok: false,
          code: 'server_error',
          errorMessage: detail
            ? `Không thể kết nối máy chủ (${detail}).`
            : 'Không thể kết nối máy chủ để kiểm tra trạng thái thông báo.',
        };
      }
    },

    async sendTestNotification(): Promise<PushTestSendResult> {
      try {
        const res = await fetchImpl('/api/push/test', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: '{}',
        });
        let data: Record<string, unknown> = {};
        try {
          const parsed = await res.json();
          if (parsed && typeof parsed === 'object') {
            data = parsed as Record<string, unknown>;
          }
        } catch {
          data = {};
        }

        if (res.ok) {
          return {
            ok: true,
            message:
              typeof data.message === 'string' && data.message.length > 0
                ? data.message
                : 'Đã gửi thông báo thử tới thiết bị của bạn.',
            sent: typeof data.sent === 'number' ? data.sent : 1,
            expired: typeof data.expired === 'number' ? data.expired : 0,
          };
        }

        const serverMsg =
          typeof data.error === 'string' && data.error.length > 0
            ? data.error
            : `Không thể gửi thông báo thử lúc này (HTTP ${res.status}).`;

        if (res.status === 401) {
          return {
            ok: false,
            code: 'unauthenticated',
            errorMessage: serverMsg,
          };
        }
        if (res.status === 404) {
          return {
            ok: false,
            code: 'no_subscription',
            errorMessage: serverMsg,
          };
        }
        if (res.status === 410) {
          return {
            ok: false,
            code: 'expired',
            errorMessage: serverMsg,
          };
        }
        if (res.status === 429) {
          const retryAfterSeconds =
            typeof data.retryAfterSeconds === 'number'
              ? data.retryAfterSeconds
              : undefined;
          return {
            ok: false,
            code: 'rate_limited',
            errorMessage: serverMsg,
            retryAfterSeconds,
          };
        }
        if (res.status === 503 && data.status === 'misconfigured') {
          return {
            ok: false,
            code: 'misconfigured',
            errorMessage: serverMsg,
          };
        }
        return {
          ok: false,
          code: 'server_error',
          errorMessage: serverMsg,
        };
      } catch (err) {
        const detail = sanitizePushErrorDetail(err);
        return {
          ok: false,
          code: 'server_error',
          errorMessage: detail
            ? `Không thể kết nối máy chủ để gửi thông báo thử (${detail}).`
            : 'Không thể kết nối máy chủ để gửi thông báo thử.',
        };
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
      } catch (err) {
        const detail = sanitizePushErrorDetail(err);
        return {
          ok: false,
          code: 'server_error',
          errorMessage: detail
            ? `Không thể kiểm tra đăng ký thông báo trên trình duyệt: ${detail}`
            : 'Không thể kiểm tra đăng ký thông báo trên trình duyệt. Hãy thử lại.',
        };
      }
      if (!sub) {
        const vapidKey = getVapidKey().trim();
        if (!vapidKey) {
          return {
            ok: false,
            code: 'missing_vapid',
            errorMessage:
              'Ứng dụng không tìm thấy khóa VAPID công khai (có thể do đang giữ bản cũ). Hãy cài lại ứng dụng; nếu vẫn lỗi thì thông báo đẩy trên máy chủ hiện chưa cấu hình, liên hệ quản trị.',
          };
        }
        try {
          sub = await adapter.subscribeBrowser(urlBase64ToUint8Array(vapidKey));
        } catch (err) {
          const detail = sanitizePushErrorDetail(err);
          return {
            ok: false,
            code: 'server_error',
            errorMessage: detail
              ? `Không thể tạo đăng ký thông báo trên trình duyệt: ${detail}`
              : 'Không thể tạo đăng ký thông báo trên trình duyệt. Hãy thử lại.',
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
        } catch (err) {
          serverOk = false;
          const detail = sanitizePushErrorDetail(err);
          serverError = detail
            ? `Không thể kết nối máy chủ để hủy đăng ký thông báo (${detail}).`
            : 'Không thể kết nối máy chủ để hủy đăng ký thông báo.';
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

export const defaultPushSubscriptionService: Required<PushSubscriptionService> =
  createPushSubscriptionService();
