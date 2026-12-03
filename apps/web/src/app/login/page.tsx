import type { Metadata } from 'next';
import * as React from 'react';
import { AuthScreen } from '../../components/auth';

export const metadata: Metadata = {
  title: 'Đăng nhập – Angiday',
  description:
    'Đăng nhập hoặc đăng ký Angiday bằng liên kết qua email (magic link) hoặc tài khoản Google.',
};

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-6 text-sm text-muted">
          Đang tải trang đăng nhập…
        </div>
      }
    >
      <AuthScreen />
    </React.Suspense>
  );
}
