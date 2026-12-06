import {
  defaultPushSubscriptionService,
  type PushSubscriptionService,
} from '../pwa/push-subscription-service';
import {
  isValidEmail,
  type AuthActionResult,
  type AuthService,
  type AuthSession,
} from './auth-contract';

export const AUTH_STORAGE_KEY = 'angiday.auth_session.v1';

async function readJsonBody(
  res: Response,
): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await res.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    window.dispatchEvent(new Event('angiday-auth-change'));
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Creates an `AuthService` wired to the live C2.1 API routes.
 * Never logs emails or tokens.
 */
export function createAuthService(
  fetchImpl: typeof fetch = fetch,
  pushService: PushSubscriptionService = defaultPushSubscriptionService,
  pushUnsubscribeTimeoutMs = 1500,
): AuthService {
  return {
    getSession(): AuthSession | null {
      if (typeof window === 'undefined') return null;
      try {
        const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<AuthSession>;
        if (!parsed.user?.email || !parsed.user.provider) return null;
        return parsed as AuthSession;
      } catch {
        return null;
      }
    },

    async requestMagicLink(email: string): Promise<AuthActionResult> {
      const trimmed = email.trim();
      if (!isValidEmail(trimmed)) {
        return {
          ok: false,
          errorMessage:
            'Email chưa hợp lệ. Hãy kiểm tra lại định dạng (ví dụ: ten@email.com).',
        };
      }

      try {
        const res = await fetchImpl('/api/auth/magic-link', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ email: trimmed.toLowerCase() }),
        });

        const data = await readJsonBody(res);
        if (res.ok) {
          return {
            ok: true,
            pendingMagicLinkEmail: trimmed.toLowerCase(),
          };
        }

        const serverError =
          typeof data?.error === 'string'
            ? data.error
            : 'Không thể gửi liên kết đăng nhập. Hãy thử lại.';
        return { ok: false, errorMessage: serverError };
      } catch {
        return {
          ok: false,
          errorMessage: 'Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.',
        };
      }
    },

    async signInWithGoogle(): Promise<AuthActionResult> {
      try {
        const res = await fetchImpl('/api/auth/google', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({}),
        });

        const data = await readJsonBody(res);
        if (res.ok && typeof data?.url === 'string' && data.url.length > 0) {
          return { ok: true, redirectUrl: data.url };
        }

        const serverError =
          typeof data?.error === 'string'
            ? data.error
            : 'Không thể đăng nhập Google lúc này. Hãy thử lại.';
        return { ok: false, errorMessage: serverError };
      } catch {
        return {
          ok: false,
          errorMessage: 'Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.',
        };
      }
    },

    async signOut(): Promise<{ ok: boolean; errorMessage?: string }> {
      // Unsubscribe Web Push while the session is still valid so the server removes
      // this device from the signing-out user's push_subscriptions (A4.3).
      // Guard with a bounded timeout so private browsing or blocked service workers
      // cannot hang sign-out forever waiting on `navigator.serviceWorker.ready`.
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          pushService.unsubscribe(),
          new Promise<void>((resolve) => {
            timer = setTimeout(resolve, pushUnsubscribeTimeoutMs);
          }),
        ]);
      } catch {
        // Non-blocking: still proceed with signing out.
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }

      try {
        const res = await fetchImpl('/api/auth/signout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({}),
        });

        if (res.ok) {
          clearStoredSession();
          return { ok: true };
        }

        const data = await readJsonBody(res);
        return {
          ok: false,
          errorMessage:
            typeof data?.error === 'string'
              ? data.error
              : 'Không thể đăng xuất. Hãy thử lại.',
        };
      } catch {
        return {
          ok: false,
          errorMessage: 'Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.',
        };
      }
    },
  };
}

export const localAuthService = createAuthService();
