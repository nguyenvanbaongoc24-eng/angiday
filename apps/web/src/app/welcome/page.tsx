import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  Calendar,
  CloudSun,
  Compass,
  Lock,
  LogIn,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ThemeToggle,
} from '../../components/ui';

export const metadata: Metadata = {
  title: 'Giới thiệu Angiday – Gợi ý món ăn theo thời tiết & lịch âm',
  description:
    'Angiday gợi ý đúng 1 món ăn hợp thời tiết, buổi ăn, ngày rằm/mùng 1 và thói quen của bạn tại TP.HCM. Riêng tư, miễn phí, không quảng cáo.',
};

const HOW_IT_WORKS = [
  {
    icon: CloudSun,
    badge: 'Thời tiết & buổi ăn',
    title: 'Hợp nắng mưa, đúng Sáng · Trưa · Tối',
    description:
      'Tự động ưu tiên món nước ấm nóng khi trời mưa mát và món thanh nhẹ, giải nhiệt vào ngày nắng nóng — không cần lướt danh sách hàng trăm quán.',
  },
  {
    icon: Calendar,
    badge: 'Lịch âm & chống lặp',
    title: 'Hiểu ngày rằm, mùng 1 & khẩu vị riêng',
    description:
      'Hỗ trợ gợi ý món chay vào ngày rằm/mùng 1 âm lịch, tự tránh lặp món vừa ăn gần đây và cho phép loại trừ món kiêng kị hoặc đổi món trong 1 chạm.',
  },
  {
    icon: Bell,
    badge: 'Thông báo hệ điều hành',
    title: 'Nhắc đúng giờ bằng Web Push tiêu chuẩn',
    description:
      'Khi bạn chủ động bật quyền thông báo, Angiday gửi thông báo tiêu chuẩn của hệ điều hành trước bữa ăn và hiển thị trên màn hình khóa theo cài đặt thiết bị (không bật cửa sổ đè màn hình).',
  },
] as const;

const PRIVACY_PILLARS = [
  {
    icon: Lock,
    title: 'Trang giới thiệu không thu thập dữ liệu',
    description:
      'Không biểu mẫu thu email tiếp thị, không mã theo dõi quảng cáo và không yêu cầu quyền vị trí GPS thời gian thực.',
  },
  {
    icon: Compass,
    title: 'Chỉ lưu khu vực thô (~110 m)',
    description:
      'Khi bạn thiết lập khu vực ăn uống trong tài khoản, tọa độ neo được làm tròn 3 chữ số thập phân để giữ tính riêng tư.',
  },
  {
    icon: Trash2,
    title: 'Toàn quyền xóa tài khoản bất kỳ lúc nào',
    description:
      'Bạn có thể tắt thông báo, xóa lịch sử hoặc xóa vĩnh viễn toàn bộ tài khoản ngay trong mục Cài đặt.',
  },
] as const;

export default function WelcomePage() {
  return (
    <div className="min-h-screen px-4 py-6">
      <div className="mx-auto flex w-full max-w-[430px] flex-col gap-8">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-1 py-1 font-display text-lg font-bold tracking-tight text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent"
              aria-hidden="true"
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <span>Angiday</span>
          </Link>

          <nav
            aria-label="Điều hướng nhanh"
            className="flex flex-wrap items-center gap-2"
          >
            <Link
              href="/install"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Smartphone
                className="h-3.5 w-3.5 text-accent"
                aria-hidden="true"
              />
              Cài PWA
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-br from-accent to-accent-end px-3.5 py-2 text-xs font-semibold text-accent-ink transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Đăng nhập
            </Link>
            <ThemeToggle />
          </nav>
        </header>

        <main className="flex flex-col gap-10">
          {/* Hero */}
          <section
            aria-labelledby="welcome-hero-heading"
            className="rounded-3xl border border-line bg-surface p-6 shadow-sm"
          >
            <div className="max-w-2xl space-y-5">
              <span className="inline-flex items-center rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-accent">
                Gợi ý món ăn TP.HCM · Miễn phí · Không quảng cáo
              </span>

              <h1
                id="welcome-hero-heading"
                className="font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl"
              >
                Không còn đau đầu câu hỏi “hôm nay ăn gì?”
              </h1>

              <p className="text-base leading-relaxed text-muted">
                Angiday chọn giúp bạn đúng 1 món ăn hợp thời tiết, đúng buổi,
                hiểu ngày rằm/mùng 1 và thói quen cá nhân — kèm chỉ đường nhanh
                khi quán đã xác minh vị trí.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent to-accent-end px-5 py-2.5 text-sm font-semibold text-accent-ink transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Đăng nhập / Tạo tài khoản
                </Link>
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 px-5 py-2.5 text-sm font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Xem gợi ý ngay
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>

          {/* How it works */}
          <section aria-labelledby="how-it-works-heading" className="space-y-4">
            <div className="space-y-1">
              <h2
                id="how-it-works-heading"
                className="font-display text-xl font-bold tracking-tight text-fg sm:text-2xl"
              >
                Cách Angiday gợi ý món ăn
              </h2>
              <p className="text-sm text-muted">
                Quy tắc minh bạch, ưu tiên trải nghiệm gọn nhẹ và trung thực với
                người dùng.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.title} className="h-full">
                    <CardHeader className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent"
                          aria-hidden="true"
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="inline-flex items-center rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-muted">
                          {item.badge}
                        </span>
                      </div>
                      <CardTitle as="h3" className="text-base">
                        {item.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm leading-relaxed text-muted">
                        {item.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* Privacy */}
          <section aria-labelledby="privacy-heading" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Quyền riêng tư</span>
                </div>
                <h2
                  id="privacy-heading"
                  className="font-display text-xl font-bold tracking-tight text-fg sm:text-2xl"
                >
                  Chỉ lưu những gì cần thiết cho bữa ăn của bạn
                </h2>
              </div>
              <Link
                href="/privacy"
                className="inline-flex min-h-[44px] items-center text-xs font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Đọc Chính sách quyền riêng tư →
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {PRIVACY_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <Card key={pillar.title} className="h-full">
                    <CardHeader className="space-y-2">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-2 text-accent"
                        aria-hidden="true"
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <CardTitle as="h3" className="text-sm font-semibold">
                        {pillar.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-xs leading-relaxed text-muted">
                        {pillar.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* PWA Install CTA */}
          <section aria-labelledby="pwa-cta-heading">
            <Card>
              <CardHeader className="flex-col gap-3">
                <div className="space-y-1">
                  <CardTitle id="pwa-cta-heading" as="h2" className="text-lg">
                    Cài Angiday lên Màn hình chính điện thoại
                  </CardTitle>
                  <CardDescription>
                    Hỗ trợ Android (Chrome) và iOS (Safari → Thêm vào Màn hình
                    chính) để mở nhanh 1 chạm và nhận nhắc bữa ăn qua thông báo
                    hệ điều hành.
                  </CardDescription>
                </div>
                <Link
                  href="/install"
                  className="mt-1 inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 px-4 py-2 text-sm font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <Smartphone
                    className="h-4 w-4 text-accent"
                    aria-hidden="true"
                  />
                  Xem hướng dẫn cài PWA
                </Link>
              </CardHeader>
            </Card>
          </section>
        </main>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-xs text-muted">
          <p>Angiday · Gợi ý món ăn TP.HCM</p>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-lg px-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Trang chủ
            </Link>
            <Link
              href="/install"
              className="inline-flex min-h-[44px] items-center rounded-lg px-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Cài PWA
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-[44px] items-center rounded-lg px-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Quyền riêng tư
            </Link>
            <Link
              href="/terms"
              className="inline-flex min-h-[44px] items-center rounded-lg px-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Điều khoản
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
