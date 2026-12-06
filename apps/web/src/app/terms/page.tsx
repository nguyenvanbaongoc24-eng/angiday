import { ArrowLeft, FileText } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, ThemeToggle } from '../../components/ui';

export const metadata: Metadata = {
  title: 'Điều khoản sử dụng – Angiday',
  description: 'Điều khoản sử dụng ứng dụng web Angiday.',
};

export default function TermsPage() {
  return (
    <div className="min-h-screen px-4 py-6 pb-14 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[430px] flex-col gap-5">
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

        <section aria-labelledby="terms-title" className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-accent">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Điều khoản</span>
          </div>
          <h1
            id="terms-title"
            className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl"
          >
            Điều khoản sử dụng
          </h1>
          <p className="text-xs font-medium text-warn">
            [TODO(legal)] Bản nháp giữ chỗ — chủ sản phẩm sẽ cập nhật điều khoản pháp lý chính thức trước khi phát hành công khai.
          </p>
        </section>

        <main className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                1. Phạm vi dịch vụ &amp; dữ liệu gợi ý
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted">
              <p>
                Angiday cung cấp gợi ý món ăn và quán ăn tham khảo dựa trên thiết lập cá nhân, thời tiết khu vực và ngày âm lịch. Liên kết chỉ đường mở trực tiếp Google Maps hoặc Apple Maps.
              </p>
              <p className="text-xs text-warn">
                [TODO(legal)] Bổ sung điều khoản miễn trừ trách nhiệm về giờ mở cửa, giá cả và chất lượng thực tế của quán ăn.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                2. Giới hạn thông báo hệ điều hành
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted">
              <p>
                Thông báo Web Push tuân theo giao diện và cơ chế phân phối của iOS/Android và trình duyệt. Các theme màn hình khóa trong Angiday chỉ áp dụng cho màn hình xem trước bên trong ứng dụng.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                3. Chấm dứt sử dụng &amp; liên hệ
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted">
              <p>
                Bạn có thể ngừng sử dụng và xóa tài khoản bất cứ lúc nào tại trang{' '}
                <Link
                  href="/settings#delete-account"
                  className="font-semibold text-accent underline"
                >
                  Cài đặt
                </Link>
                .
              </p>
              <p className="text-xs text-warn">
                [TODO(legal)] Bổ sung thông tin liên hệ đơn vị vận hành và luật áp dụng.
              </p>
            </CardContent>
          </Card>

          <footer className="flex flex-wrap gap-4 pt-2 text-xs text-muted">
            <Link href="/privacy" className="hover:text-fg underline">
              Chính sách quyền riêng tư
            </Link>
            <Link href="/settings" className="hover:text-fg underline">
              Cài đặt &amp; Xóa tài khoản
            </Link>
          </footer>
        </main>
      </div>
    </div>
  );
}
