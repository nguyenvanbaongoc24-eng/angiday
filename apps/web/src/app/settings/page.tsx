import type { Metadata } from 'next';
import Link from 'next/link';
import * as React from 'react';
import { ProtectedRouteGuard } from '../../components/auth';
import { DeleteAccountCard } from '../../components/legal';
import { SettingsScreen } from '../../components/settings';

export const metadata: Metadata = {
  title: 'Cài đặt – Angiday',
  description:
    'Chỉnh giờ ăn, món kiêng, chu kỳ tránh lặp, ngưỡng sao quán, điểm neo vị trí và quản lý tài khoản.',
};

export default function SettingsPage() {
  return (
    <React.Suspense fallback={null}>
      <ProtectedRouteGuard>
        <SettingsScreen
          footerSlot={
            <div className="space-y-4 pt-2">
              <DeleteAccountCard />
              <footer className="flex flex-wrap items-center gap-2 px-1 text-xs text-muted">
                <Link
                  href="/privacy"
                  className="inline-flex min-h-[44px] items-center rounded-lg px-2 underline hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Chính sách quyền riêng tư
                </Link>
                <Link
                  href="/terms"
                  className="inline-flex min-h-[44px] items-center rounded-lg px-2 underline hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Điều khoản sử dụng
                </Link>
              </footer>
            </div>
          }
        />
      </ProtectedRouteGuard>
    </React.Suspense>
  );
}
