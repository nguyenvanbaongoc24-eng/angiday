import { localSettingsRepository } from '../settings/settings-repository';

export interface DeleteAccountResult {
  ok: boolean;
  mode: 'api' | 'stub';
  errorMessage?: string;
}

export interface AccountService {
  deleteAccount(): Promise<DeleteAccountResult>;
}

/**
 * Calls the C2.1 account deletion endpoint (`DELETE /api/account`).
 *
 * TODO(C2.1): Once C2.1 merges into `main`, `DELETE /api/account` will return 200/204
 * and remove all user rows from Supabase. Until then, a 404 response falls back to
 * clearing local storage so the UX flow can be verified end-to-end.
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
          localSettingsRepository.clear();
          return { ok: true, mode: 'api' };
        }

        if (res.status === 404) {
          // C2.1 endpoint not yet deployed in this build — clear local data as stub.
          localSettingsRepository.clear();
          return { ok: true, mode: 'stub' };
        }

        return {
          ok: false,
          mode: 'api',
          errorMessage: `Máy chủ trả về mã ${res.status}. Vui lòng thử lại sau.`,
        };
      } catch {
        return {
          ok: false,
          mode: 'api',
          errorMessage: 'Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.',
        };
      }
    },
  };
}

export const defaultAccountService = createAccountService();
