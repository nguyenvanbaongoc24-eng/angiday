import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { ArrowLeft, Smartphone } from 'lucide-react';
import { InstallGuide, NotificationPermissionCard } from '../../components/pwa';
import { ThemeToggle } from '../../components/ui';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cài đặt ứng dụng – Angiday',
  description:
    'Hướng dẫn thêm Angiday vào Màn hình chính trên iOS/Android và bật thông báo gợi ý bữa ăn đúng giờ.',
};

export default async function InstallPage() {
  const cookieStore = await cookies();
  const isAuthenticated = cookieStore
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Trang chủ
          </Link>
          <ThemeToggle />
        </header>

        <section aria-labelledby="install-heading" className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-accent">
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ứng dụng web (PWA)</span>
          </div>
          <h1
            id="install-heading"
            className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl"
          >
            Cài Angiday &amp; bật nhắc bữa ăn
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Thêm Angiday vào Màn hình chính để mở nhanh trong một chạm và nhận gợi ý món ăn trước mỗi bữa theo giờ bạn chọn.
          </p>
        </section>

        <main className="flex flex-col gap-5">
          <InstallGuide />
          <NotificationPermissionCard isAuthenticated={isAuthenticated} />
        </main>
      </div>
    </div>
  );
}
