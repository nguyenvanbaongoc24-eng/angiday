'use client';

import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Globe,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ThemeToggle,
  Toast,
  useToast,
} from '../ui';
import {
  sanitizeNextPath,
  type AuthService,
  type AuthSession,
} from './auth-contract';
import { localAuthService } from './auth-service';

export interface AuthScreenProps {
  service?: AuthService;
}

export function AuthScreen({ service = localAuthService }: AuthScreenProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const redirectedFromProtected = Boolean(searchParams.get('next'));

  const [session, setSession] = React.useState<AuthSession | null>(null);
  const [email, setEmail] = React.useState('');
  const [pendingEmail, setPendingEmail] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const toast = useToast();
  const emailId = React.useId();

  React.useEffect(() => {
    setSession(service.getSession());
  }, [service]);

  const handleMagicLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const res = await service.requestMagicLink(email);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.errorMessage ?? 'Không thể gửi liên kết đăng nhập.');
      return;
    }

    setPendingEmail(res.pendingMagicLinkEmail ?? email.trim());
    toast.show('Đã gửi liên kết đăng nhập tới hộp thư của bạn.', 'success');
  };

  const handleCompleteMagicLink = async () => {
    if (!pendingEmail || submitting) return;
    setSubmitting(true);
    setError(null);

    const res = await service.completeMagicLinkDemo(pendingEmail);
    setSubmitting(false);

    if (res.ok && res.session) {
      setSession(res.session);
      setPendingEmail(null);
      toast.show('Đăng nhập thành công.', 'success');
      if (redirectedFromProtected) {
        router.push(nextPath);
      }
    } else {
      setError(res.errorMessage ?? 'Xác thực liên kết thất bại.');
    }
  };

  const handleGoogleSignIn = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const res = await service.signInWithGoogle();
    setSubmitting(false);

    if (res.ok && res.session) {
      setSession(res.session);
      setPendingEmail(null);
      toast.show('Đã đăng nhập bằng Google.', 'success');
      if (redirectedFromProtected) {
        router.push(nextPath);
      }
    } else {
      setError(res.errorMessage ?? 'Đăng nhập Google thất bại.');
    }
  };

  const handleSignOut = async () => {
    await service.signOut();
    setSession(null);
    setPendingEmail(null);
    toast.show('Đã đăng xuất khỏi Angiday.', 'info');
  };

  return (
    <div className="min-h-screen px-4 py-6 pb-14 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Trang chủ
          </Link>
          <ThemeToggle />
        </header>

        <section aria-labelledby="auth-heading" className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-accent">
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tài khoản Angiday</span>
          </div>
          <h1
            id="auth-heading"
            className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl"
          >
            {session ? 'Bạn đã đăng nhập' : 'Đăng nhập hoặc đăng ký'}
          </h1>
          <p className="text-sm text-muted">
            {session
              ? 'Cài đặt giờ ăn, món kiêng và lịch sử của bạn đã sẵn sàng đồng bộ.'
              : 'Chỉ cần email (magic link) hoặc tài khoản Google — không cần nhớ mật khẩu.'}
          </p>
        </section>

        {redirectedFromProtected && !session ? (
          <div
            role="status"
            className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-xs text-fg"
          >
            Vui lòng đăng nhập để tiếp tục truy cập{' '}
            <span className="font-mono font-semibold">{nextPath}</span>.
          </div>
        ) : null}

        <main>
          <Card>
            {session ? (
              <>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base text-good">
                    <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                    Phiên đăng nhập đang hoạt động
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div
                    data-testid="signed-in-summary"
                    className="space-y-1 rounded-xl border border-line bg-surface-2/60 p-4 text-sm"
                  >
                    <p className="font-semibold text-fg">{session.user.email}</p>
                    <p className="text-xs text-muted">
                      Phương thức:{' '}
                      {session.user.provider === 'google'
                        ? 'Google'
                        : 'Liên kết qua email (Magic Link)'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <Link
                      href={nextPath}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent to-accent-end px-4 py-2.5 text-[13px] font-semibold text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      Tiếp tục vào ứng dụng
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void handleSignOut()}
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Đăng xuất
                    </Button>
                  </div>
                </CardContent>
              </>
            ) : (
              <>
                <CardHeader>
                  <CardTitle className="text-base">
                    Chọn cách đăng nhập
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  {/* Google OAuth */}
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full"
                    disabled={submitting}
                    onClick={() => void handleGoogleSignIn()}
                  >
                    <Globe className="h-4 w-4 text-accent" aria-hidden="true" />
                    Tiếp tục với Google
                  </Button>

                  <div className="flex items-center gap-3 text-xs text-muted">
                    <span className="h-px flex-1 bg-line" aria-hidden="true" />
                    <span>hoặc nhận liên kết qua email</span>
                    <span className="h-px flex-1 bg-line" aria-hidden="true" />
                  </div>

                  {/* Magic Link form */}
                  {pendingEmail ? (
                    <div
                      data-testid="magic-link-sent"
                      className="space-y-3 rounded-xl border border-accent/35 bg-accent/10 p-4 text-sm"
                    >
                      <p className="font-semibold text-fg">
                        Đã gửi liên kết đăng nhập tới {pendingEmail}
                      </p>
                      <p className="text-xs leading-relaxed text-muted">
                        Mở email và nhấn vào liên kết để hoàn tất đăng nhập. Trong chế độ xem trước chưa nối Supabase Auth (C2.1), bạn có thể xác nhận nhanh bên dưới.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => void handleCompleteMagicLink()}
                        >
                          Xác nhận đăng nhập (chế độ thử nghiệm)
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setPendingEmail(null)}
                        >
                          Đổi email khác
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => void handleMagicLinkSubmit(e)}
                      className="space-y-3"
                      noValidate
                    >
                      <div className="space-y-1.5">
                        <label
                          htmlFor={emailId}
                          className="block text-xs font-semibold text-fg"
                        >
                          Địa chỉ email
                        </label>
                        <input
                          id={emailId}
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="ban@email.com"
                          className="min-h-[42px] w-full rounded-xl border border-line bg-bg-2 px-3 py-2 text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        />
                      </div>

                      {error ? (
                        <p role="alert" className="text-xs text-bad">
                          {error}
                        </p>
                      ) : null}

                      <Button
                        type="submit"
                        variant="primary"
                        className="w-full"
                        disabled={submitting}
                      >
                        <Mail className="h-4 w-4" aria-hidden="true" />
                        {submitting
                          ? 'Đang gửi liên kết…'
                          : 'Gửi liên kết đăng nhập'}
                      </Button>
                    </form>
                  )}

                  <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-2/60 p-3 text-xs text-muted">
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                      aria-hidden="true"
                    />
                    <p>
                      Khi tiếp tục, bạn đồng ý với{' '}
                      <Link href="/terms" className="underline hover:text-fg">
                        Điều khoản sử dụng
                      </Link>{' '}
                      và{' '}
                      <Link href="/privacy" className="underline hover:text-fg">
                        Chính sách quyền riêng tư
                      </Link>
                      .
                    </p>
                  </div>
                </CardContent>
              </>
            )}
          </Card>
        </main>
      </div>

      <Toast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={toast.dismiss}
      />
    </div>
  );
}
