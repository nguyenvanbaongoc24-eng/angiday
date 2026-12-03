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
}

export function AuthHeaderControl({
  service = localAuthService,
}: AuthHeaderControlProps) {
  const [session, setSession] = React.useState<AuthSession | null>(null);

  React.useEffect(() => {
    const sync = () => setSession(service.getSession());
    sync();
    window.addEventListener('angiday-auth-change', sync);
    return () => window.removeEventListener('angiday-auth-change', sync);
  }, [service]);

  if (!session) {
    return (
      <Link
        href="/login"
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <LogIn className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        Đăng nhập
      </Link>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      <Link
        href="/login"
        className="inline-flex min-h-[38px] max-w-[180px] items-center gap-1.5 rounded-xl border border-good/40 bg-good/10 px-3 py-1.5 text-xs font-semibold text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        title={session.user.email}
      >
        <UserCheck className="h-3.5 w-3.5 shrink-0 text-good" aria-hidden="true" />
        <span className="truncate">{session.user.email}</span>
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label="Đăng xuất"
        onClick={() => void service.signOut()}
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}
