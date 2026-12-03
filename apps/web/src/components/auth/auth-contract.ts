/**
 * Typed authentication contract wired to C2.1 API endpoints:
 * - POST /api/auth/magic-link
 * - POST /api/auth/google
 * - POST /api/auth/signout
 */

export type AuthProvider = 'magic-link' | 'google';

export interface AuthUser {
  id: string;
  email: string;
  provider: AuthProvider;
}

export interface AuthSession {
  user: AuthUser;
  signedInAt: string;
}

export interface AuthActionResult {
  ok: boolean;
  session?: AuthSession;
  pendingMagicLinkEmail?: string;
  redirectUrl?: string;
  errorMessage?: string;
}

export interface AuthService {
  getSession(): AuthSession | null;
  requestMagicLink(email: string): Promise<AuthActionResult>;
  signInWithGoogle(): Promise<AuthActionResult>;
  signOut(): Promise<{ ok: boolean; errorMessage?: string }>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/**
 * Ensures post-login redirect paths stay strictly relative to this app
 * to prevent open-redirect vulnerabilities.
 */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) return '/';
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n\t]/.test(trimmed)
  ) {
    return '/';
  }
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return '/';
    if (parsed.pathname === '/login') return '/';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}
