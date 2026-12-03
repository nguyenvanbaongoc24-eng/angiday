import { AUTH_STORAGE_KEY } from '../auth/auth-service';
import { localSettingsRepository } from '../settings/settings-repository';

export interface DeleteAccountResult {
  ok: boolean;
  errorMessage?: string;
}

export interface AccountService {
  deleteAccount(): Promise<DeleteAccountResult>;
}

async function readErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown };
    if (typeof data.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // Non-JSON error body; fall through to default message.
  }
  return fallback;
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

        if (res.status === 401) {
          const msg = await readErrorMessage(
            res,
            'Vui lòng đăng nhập trước khi xóa tài khoản.',
          );
          return { ok: false, errorMessage: msg };
        }

        const msg = await readErrorMessage(
          res,
          `Không thể xóa tài khoản (mã ${res.status}). Vui lòng thử lại sau.`,
        );
        return { ok: false, errorMessage: msg };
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
