import {
  isValidEmail,
  type AuthActionResult,
  type AuthProvider,
  type AuthService,
  type AuthSession,
} from './auth-contract';

export const AUTH_STORAGE_KEY = 'angiday.auth_session.v1';

function buildSession(email: string, provider: AuthProvider): AuthSession {
  const normalized = email.trim().toLowerCase();
  return {
    user: {
      id: `demo-${provider}`,
      email: normalized,
      provider,
    },
    signedInAt: new Date().toISOString(),
  };
}

function writeSession(session: AuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session === null) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }
    window.dispatchEvent(new Event('angiday-auth-change'));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

/**
 * Local stub implementation of `AuthService`.
 * Never logs emails or tokens.
 *
 * TODO(C2.1): Replace with Supabase Auth client once C2.1 merges into `main`.
 */
export const localAuthService: AuthService = {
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
        errorMessage: 'Email chưa hợp lệ. Hãy kiểm tra lại định dạng (ví dụ: ten@email.com).',
      };
    }

    return {
      ok: true,
      pendingMagicLinkEmail: trimmed.toLowerCase(),
    };
  },

  async completeMagicLinkDemo(email: string): Promise<AuthActionResult> {
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      return {
        ok: false,
        errorMessage: 'Email chưa hợp lệ.',
      };
    }
    const session = buildSession(trimmed, 'magic-link');
    writeSession(session);
    return { ok: true, session };
  },

  async signInWithGoogle(): Promise<AuthActionResult> {
    const session = buildSession('nguoidung.google@angiday.local', 'google');
    writeSession(session);
    return { ok: true, session };
  },

  async signOut(): Promise<void> {
    writeSession(null);
  },
};
