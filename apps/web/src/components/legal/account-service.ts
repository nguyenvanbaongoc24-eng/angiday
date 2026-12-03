import { AUTH_STORAGE_KEY } from '../auth/auth-service';
import { localSettingsRepository } from '../settings/settings-repository';

export interface DeleteAccountResult {
  ok: boolean;
  reauthRequired?: boolean;
  errorMessage?: string;
}

export interface AccountService {
  deleteAccount(): Promise<DeleteAccountResult>;
}

async function readErrorPayload(
  res: Response,
): Promise<{ error?: string; code?: string }> {
  try {
    const data = (await res.json()) as { error?: unknown; code?: unknown };
    return {
      error:
        typeof data.error === 'string' && data.error.trim().length > 0
          ? data.error
          : undefined,
      code:
        typeof data.code === 'string' && data.code.trim().length > 0
          ? data.code
          : undefined,
    };
  } catch {
    return {};
  }
}

function clearLocalUserState(): void {
  localSettingsRepository.clear();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      window.dispatchEvent(new Event('angiday-auth-change'));
    } catch {
      // Ignore storage restrictions.
    }
  }
}

/**
 * Calls the live C2.1 account deletion endpoint (`DELETE /api/account`).
 * Handles `403` with `code: 'reauth_required'` when the session is older than 15 minutes.
 */
export function createAccountService(
  fetchImpl: typeof fetch = fetch,
): AccountService {
  return {
    async deleteAccount(): Promise<DeleteAccountResult> {
      try {
        const res = await fetchImpl('/api/account', {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });

        if (res.ok) {
          clearLocalUserState();
          return { ok: true };
        }

        const payload = await readErrorPayload(res);

        if (res.status === 403 && payload.code === 'reauth_required') {
          return {
            ok: false,
            reauthRequired: true,
            errorMessage:
              payload.error ??
              'Phiên đăng nhập đã quá 15 phút. Vui lòng đăng nhập lại trước khi xóa tài khoản.',
          };
        }

        if (res.status === 401) {
          return {
            ok: false,
            errorMessage:
              payload.error ?? 'Vui lòng đăng nhập trước khi xóa tài khoản.',
          };
        }

        return {
          ok: false,
          errorMessage:
            payload.error ??
            `Không thể xóa tài khoản (mã ${res.status}). Vui lòng thử lại sau.`,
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

export const defaultAccountService = createAccountService();
