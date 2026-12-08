'use client';

import { LogIn, LogOut, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { Button } from '../ui';
import type { AuthService, AuthSession } from './auth-contract';
import { localAuthService } from './auth-service';

export interface ProtectedRouteGuardProps {
  children: React.ReactNode;
  service?: AuthService;
  /**
   * When true, unauthenticated users are redirected to `/login?next=...`.
   * Defaults to checking `?requireAuth=1` until C2.1 server middleware lands.
   */
  enforce?: boolean;
}

export function ProtectedRouteGuard({
  children,
  service = localAuthService,
  enforce = false,
}: ProtectedRouteGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const mustEnforce = enforce || searchParams.get('requireAuth') === '1';
  const [allowed, setAllowed] = React.useState(!mustEnforce);

  React.useEffect(() => {
    if (!mustEnforce) {
      setAllowed(true);
      return;
    }

    const checkSession = () => {
      const session = service.getSession();
      if (!session) {
        const target = pathname || '/';
        router.replace(`/login?next=${encodeURIComponent(target)}`);
        setAllowed(false);
      } else {
        setAllowed(true);
      }
    };

    checkSession();
    window.addEventListener('angiday-auth-change', checkSession);
    window.addEventListener('storage', checkSession);
    return () => {
      window.removeEventListener('angiday-auth-change', checkSession);
      window.removeEventListener('storage', checkSession);
    };
  }, [mustEnforce, pathname, router, service]);

  if (!allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-sm text-muted">
        Đang chuyển tới trang đăng nhập…
      </div>
    );
  }

  return <>{children}</>;
}

export interface AuthHeaderControlProps {
  service?: AuthService;
  /** Live auth status derived from SSR session cookies / live API state. */
  isAuthenticated?: boolean;
  /** Called after POST /api/auth/signout succeeds. */
  onSignedOut?: () => void;
  /** Called if POST /api/auth/signout fails. */
  onSignOutError?: (message: string) => void;
}

export function AuthHeaderControl({
  service = localAuthService,
  isAuthenticated = false,
  onSignedOut,
  onSignOutError,
}: AuthHeaderControlProps) {
  const router = useRouter();
  const [session, setSession] = React.useState<AuthSession | null>(null);
  const [signingOut, setSigningOut] = React.useState(false);

  React.useEffect(() => {
    const sync = () => setSession(service.getSession());
    sync();
    window.addEventListener('angiday-auth-change', sync);
    return () => window.removeEventListener('angiday-auth-change', sync);
  }, [service]);

  const signedIn = Boolean(isAuthenticated || session);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const result = await service.signOut();
      if (result.ok) {
        setSession(null);
        onSignedOut?.();
        router.refresh();
      } else {
        onSignOutError?.(
          result.errorMessage ?? 'Không thể đăng xuất. Hãy thử lại.',
        );
      }
    } finally {
      setSigningOut(false);
    }
  };

  if (!signedIn) {
    return (
      <Link
        href="/login"
        data-testid="header-login-link"
        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-surface-2 px-2 py-2 text-[11px] font-semibold whitespace-nowrap text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <LogIn className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
        Đăng nhập
      </Link>
    );
  }

  return (
    <>
      <Link
        href="/settings"
        prefetch={false}
        data-testid="header-account-link"
        className="inline-flex min-h-[44px] max-w-[82px] items-center gap-1 rounded-xl border border-good/40 bg-good/10 px-2 py-2 text-[11px] font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        title={session?.user.email ?? 'Tài khoản'}
      >
        <UserCheck className="h-3.5 w-3.5 shrink-0 text-good" aria-hidden="true" />
        <span className="truncate">{session?.user.email ?? 'Tài khoản'}</span>
      </Link>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        data-testid="header-signout-button"
        disabled={signingOut}
        className="min-h-[44px] gap-1 px-2 text-[11px] whitespace-nowrap"
        onClick={() => {
          void handleSignOut();
        }}
      >
        <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {signingOut ? 'Đang thoát…' : 'Đăng xuất'}
      </Button>
    </>
  );
}
