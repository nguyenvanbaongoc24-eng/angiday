'use client';

import {
  Bell,
  Check,
  Filter,
  MapPin,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { DESIGN_TOKENS, type ThemeMode } from '../../theme/tokens';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Chip,
  EmptyState,
  SegmentedControl,
  Slider,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  ThemeToggle,
  TimeInput,
  Toast,
  useToast,
} from '../ui';
import { LockscreenShowcase } from './lockscreen-showcase';
import { PwaShowcase } from './pwa-showcase';

type MealValue = 'sang' | 'trua' | 'toi';
type WeatherValue = 'nong' | 'mua' | 'mat';

const MEAL_OPTIONS = [
  { value: 'sang', label: 'Sáng' },
  { value: 'trua', label: 'Trưa' },
  { value: 'toi', label: 'Tối' },
] as const;

const WEATHER_OPTIONS = [
  { value: 'nong', label: 'Nắng 35°' },
  { value: 'mua', label: 'Mưa 24°' },
  { value: 'mat', label: 'Dịu 28°' },
] as const;

const AVOID_ITEMS = [
  { id: 'noitang', label: 'Nội tạng' },
  { id: 'haisan', label: 'Hải sản & cá' },
  { id: 'cay', label: 'Đồ cay' },
  { id: 'thitbo', label: 'Thịt bò' },
  { id: 'vit', label: 'Thịt vịt' },
] as const;

const TOKEN_SWATCHES = [
  { key: 'bg', label: 'Nền chính' },
  { key: 'surface', label: 'Bề mặt' },
  { key: 'surface2', label: 'Bề mặt phụ' },
  { key: 'accent', label: 'Cyan nhấn' },
  { key: 'violet', label: 'Tím phụ' },
  { key: 'good', label: 'Thành công' },
  { key: 'warn', label: 'Cảnh báo' },
  { key: 'bad', label: 'Lỗi' },
] as const;

export function DesignShowcase() {
  const [mode, setMode] = React.useState<ThemeMode>('dark');
  const [meal, setMeal] = React.useState<MealValue>('trua');
  const [weather, setWeather] = React.useState<WeatherValue>('mua');
  const [avoids, setAvoids] = React.useState<string[]>(['noitang']);
  const [blur, setBlur] = React.useState<number>(18);
  const [minRating, setMinRating] = React.useState<number>(4.0);
  const [breakfast, setBreakfast] = React.useState<string>('07:30');
  const [lunch, setLunch] = React.useState<string>('12:00');
  const [dinner, setDinner] = React.useState<string>('19:00');
  const toast = useToast();

  const toggleAvoid = (id: string) => {
    setAvoids((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const activeTokens = DESIGN_TOKENS[mode];

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 pt-5 pb-16 sm:px-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-violet text-accent-ink"
            aria-hidden="true"
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold leading-tight text-fg">
              Angiday Design System
            </h1>
            <p className="mt-0.5 text-xs text-muted">
              Hệ thống giao diện cốt lõi · Chỉ hiển thị ở môi trường phát triển
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Chip tone="warn">Dev only</Chip>
          <ThemeToggle mode={mode} onModeChange={setMode} />
        </div>
      </header>

      <main className="space-y-8">
        {/* Tokens & Typography */}
        <section aria-labelledby="sec-tokens" className="space-y-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              Nền tảng
            </p>
            <h2
              id="sec-tokens"
              className="font-display text-lg font-semibold text-fg"
            >
              Bảng màu &amp; Chữ viết ({mode === 'dark' ? 'Tối' : 'Sáng'})
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {TOKEN_SWATCHES.map((item) => (
              <div
                key={item.key}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3"
              >
                <span
                  className="h-9 w-9 shrink-0 rounded-lg border border-line"
                  style={{ backgroundColor: activeTokens[item.key] }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-fg">
                    {item.label}
                  </div>
                  <div className="truncate font-mono text-[11px] text-muted">
                    {activeTokens[item.key]}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <Card variant="glass">
            <CardContent className="space-y-2 pt-5">
              <p className="font-display text-xl font-bold text-fg">
                Space Grotesk — Hôm nay ăn gì? Để Angiday chọn giúp bạn.
              </p>
              <p className="text-sm text-muted">
                Inter — Gợi ý đúng giờ theo thời tiết, ngày âm lịch và thói quen
                ăn uống. Hỗ trợ đầy đủ dấu tiếng Việt và độ tương phản chuẩn WCAG
                AA.
              </p>
            </CardContent>
          </Card>
        </section>

        {/* Buttons & Chips */}
        <section
          aria-labelledby="sec-actions"
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
        >
          <Card>
            <CardHeader>
              <CardTitle id="sec-actions">Button</CardTitle>
              <CardDescription>
                Biến thể nút hành động chính, phụ, viền, ghost và xóa.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2.5">
              <Button
                variant="primary"
                onClick={() =>
                  toast.show('Đã chọn món "Bún riêu cua" cho bữa trưa.', 'success')
                }
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                Tôi chọn món này
              </Button>
              <Button
                variant="secondary"
                onClick={() => toast.show('Đã đổi sang món khác.', 'info')}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Đổi món khác
              </Button>
              <Button variant="outline">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                Chỉ đường
              </Button>
              <Button variant="ghost">Bỏ qua</Button>
              <Button
                variant="destructive"
                onClick={() =>
                  toast.show('Hành động xóa cần xác nhận thêm.', 'warn')
                }
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Xóa tài khoản
              </Button>
              <Button variant="primary" disabled>
                Đang vô hiệu hóa
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Chip</CardTitle>
              <CardDescription>
                Thẻ chọn món kiêng (bật/tắt) và nhãn trạng thái.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {AVOID_ITEMS.map((item) => (
                  <Chip
                    key={item.id}
                    selected={avoids.includes(item.id)}
                    onToggle={() => toggleAvoid(item.id)}
                  >
                    {item.label}
                  </Chip>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                <Chip tone="default">Mặc định</Chip>
                <Chip tone="accent">Đang chọn</Chip>
                <Chip tone="good">Đạt chuẩn</Chip>
                <Chip tone="warn">Quán minh họa</Chip>
                <Chip tone="bad">Đã loại</Chip>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* SegmentedControl & Tabs */}
        <section
          aria-labelledby="sec-nav"
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
        >
          <Card>
            <CardHeader>
              <CardTitle id="sec-nav">SegmentedControl</CardTitle>
              <CardDescription>
                Bộ chọn nhanh cho bữa ăn và thời tiết mô phỏng.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                  Bữa ăn
                </span>
                <SegmentedControl
                  ariaLabel="Chọn bữa ăn"
                  options={MEAL_OPTIONS}
                  value={meal}
                  onChange={setMeal}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                  Thời tiết
                </span>
                <SegmentedControl
                  ariaLabel="Chọn thời tiết"
                  options={WEATHER_OPTIONS}
                  value={weather}
                  onChange={setWeather}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <Tabs defaultValue="pick">
              <TabsList aria-label="Nhóm điều khiển mẫu">
                <TabsTrigger value="pick">Gợi ý</TabsTrigger>
                <TabsTrigger value="theme">Giao diện</TabsTrigger>
                <TabsTrigger value="settings">Cài đặt</TabsTrigger>
              </TabsList>
              <TabsContent value="pick">
                <p className="text-sm text-fg">
                  Hiển thị món đề xuất, lý do chọn món và bảng xếp hạng ứng viên.
                </p>
              </TabsContent>
              <TabsContent value="theme">
                <p className="text-sm text-fg">
                  Chọn 1 trong 5 theme (Aurora Cyan, Neon Tím, Kính sáng, Hoàng
                  hôn, Mono) và tinh chỉnh độ mờ kính.
                </p>
              </TabsContent>
              <TabsContent value="settings">
                <p className="text-sm text-fg">
                  Thiết lập giờ ăn, chu kỳ tránh lặp món và danh sách món kiêng.
                </p>
              </TabsContent>
            </Tabs>
          </Card>
        </section>

        {/* Slider & TimeInput */}
        <section
          aria-labelledby="sec-inputs"
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
        >
          <Card>
            <CardHeader>
              <CardTitle id="sec-inputs" className="flex items-center gap-2">
                <SlidersHorizontal
                  className="h-4 w-4 text-accent"
                  aria-hidden="true"
                />
                Slider
              </CardTitle>
              <CardDescription>
                Điều chỉnh thông số trực quan, hỗ trợ bàn phím (mũi tên).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <Slider
                label="Độ mờ kính"
                value={blur}
                min={0}
                max={40}
                step={1}
                valueDisplay={`${blur} px`}
                onValueChange={setBlur}
              />
              <Slider
                label="Chỉ gợi ý quán từ"
                value={minRating}
                min={3.5}
                max={4.8}
                step={0.1}
                valueDisplay={`${minRating.toFixed(1)} sao`}
                onValueChange={setMinRating}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>TimeInput</CardTitle>
              <CardDescription>
                Nhập giờ ăn mặc định cho sáng, trưa và tối.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <TimeInput
                  label="Sáng"
                  value={breakfast}
                  onChange={setBreakfast}
                />
                <TimeInput label="Trưa" value={lunch} onChange={setLunch} />
                <TimeInput label="Tối" value={dinner} onChange={setDinner} />
              </div>
              <TimeInput
                label="Ví dụ trạng thái lỗi"
                value=""
                onChange={() => undefined}
                error="Vui lòng chọn giờ ăn hợp lệ."
              />
            </CardContent>
          </Card>
        </section>

        {/* Card, Toast & EmptyState */}
        <section
          aria-labelledby="sec-feedback"
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
        >
          <Card variant="glass">
            <CardHeader>
              <CardTitle id="sec-feedback" className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
                Toast &amp; Card Glass
              </CardTitle>
              <CardDescription>
                Thông báo nhanh nổi ở đáy màn hình, tự ẩn và tôn trọng
                prefers-reduced-motion.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  toast.show('Đã cập nhật bối cảnh thời tiết.', 'info')
                }
              >
                Toast thông tin
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  toast.show(
                    'Đã ghi "Cơm tấm sườn bì chả". Không lặp trong 7 ngày tới.',
                    'success',
                  )
                }
              >
                Toast thành công
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  toast.show(
                    'Không lấy được thời tiết, dùng mặc định Dịu mát.',
                    'warn',
                  )
                }
              >
                Toast cảnh báo
              </Button>
            </CardContent>
            <CardFooter className="justify-between text-xs text-muted">
              <span>Bề mặt glassmorphism nhẹ</span>
              <span>WCAG AA</span>
            </CardFooter>
          </Card>

          <EmptyState
            icon={<Filter className="h-5 w-5" />}
            title="Không còn món phù hợp"
            description="Bộ lọc hiện tại đã loại toàn bộ ứng viên. Hãy giảm ngưỡng sao hoặc bỏ bớt món kiêng để nhận gợi ý mới."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setAvoids([]);
                  setMinRating(4.0);
                  toast.show('Đã đặt lại bộ lọc mặc định.', 'info');
                }}
              >
                Đặt lại bộ lọc
              </Button>
            }
          />
        </section>

        <LockscreenShowcase />
        <PwaShowcase />
      </main>

      <Toast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={toast.dismiss}
      />
    </div>
  );
}
