import { ArrowLeft, Shield } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, ThemeToggle } from '../../components/ui';

export const metadata: Metadata = {
  title: 'Chính sách quyền riêng tư – Angiday',
  description:
    'Thông tin về dữ liệu Angiday thu thập, bảo vệ dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP và cách xóa tài khoản.',
};

export default function PrivacyPage() {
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

        <section aria-labelledby="privacy-title" className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-accent">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quyền riêng tư</span>
          </div>
          <h1
            id="privacy-title"
            className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl"
          >
            Chính sách quyền riêng tư
          </h1>
          <p className="text-xs font-medium text-warn">
            [TODO(legal)] Bản nháp giữ chỗ — chủ sản phẩm sẽ cập nhật nội dung pháp lý chính thức trước khi phát hành công khai.
          </p>
        </section>

        <main className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                1. Dữ liệu tối thiểu Angiday lưu trữ
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted">
              <p>
                Angiday chỉ lưu dữ liệu tối thiểu để gợi ý món ăn đúng giờ: email đăng nhập, cài đặt giờ ăn/món kiêng, điểm neo vị trí (tọa độ làm tròn 3 chữ số thập phân) và lịch sử món đã chọn.
              </p>
              <p>
                Angiday không theo dõi vị trí GPS thời gian thực của bạn. Khi bạn nhập địa chỉ điểm neo (Nhà/Công ty) và bấm tra cứu, chuỗi địa chỉ bạn gõ sẽ được gửi tới dịch vụ tra cứu địa chỉ bên thứ ba <strong>OpenStreetMap Nominatim</strong> để lấy tọa độ gần đúng; Angiday chỉ lưu tọa độ đã làm tròn 3 chữ số thập phân.
              </p>
              <p className="text-xs text-warn">
                [TODO(legal)] Bổ sung danh mục chi tiết dữ liệu cá nhân, bên thứ ba xử lý (bao gồm OpenStreetMap Nominatim) và thời hạn lưu trữ chính thức.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                2. Tuân thủ Nghị định 13/2023/NĐ-CP &amp; rút lại đồng ý
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted">
              <p>
                Việc lưu tọa độ điểm neo chỉ thực hiện khi bạn chủ động đồng ý. Bạn có thể rút lại sự đồng ý bất cứ lúc nào trong trang{' '}
                <Link href="/settings" className="font-semibold text-accent underline">
                  Cài đặt
                </Link>{' '}
                để xóa ngay tọa độ đã lưu.
              </p>
              <p className="text-xs text-warn">
                [TODO(legal)] Bổ sung đầy đủ quyền và nghĩa vụ của chủ thể dữ liệu, đầu mối liên hệ bảo vệ dữ liệu cá nhân theo Nghị định 13/2023/NĐ-CP.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                3. Quyền xóa tài khoản và toàn bộ dữ liệu
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted">
              <p>
                Bạn có thể yêu cầu xóa vĩnh viễn tài khoản cùng toàn bộ cài đặt, điểm neo và lịch sử bữa ăn bất cứ lúc nào tại mục{' '}
                <Link
                  href="/settings#delete-account"
                  className="font-semibold text-accent underline"
                >
                  Xóa tài khoản trong Cài đặt
                </Link>
                .
              </p>
            </CardContent>
          </Card>

          <footer className="flex flex-wrap gap-4 pt-2 text-xs text-muted">
            <Link href="/terms" className="hover:text-fg underline">
              Điều khoản sử dụng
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
