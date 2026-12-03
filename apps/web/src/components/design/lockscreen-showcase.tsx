'use client';

import * as React from 'react';
import {
  DEFAULT_LOCKSCREEN_PREFS,
  LOCKSCREEN_THEME_LIST,
  type LockscreenPreferences,
} from '../../theme/lockscreen';
import {
  LockscreenPreview,
  NotificationCard,
  ThemePicker,
  ThemeTuner,
  type NotificationSuggestion,
} from '../lockscreen';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Chip } from '../ui';

// Demo-only placeholder suggestions (mock coordinates, not real venues).
const DEMO_SUGGESTIONS: readonly NotificationSuggestion[] = [
  {
    dishName: 'Bún riêu cua',
    illustration: {
      kind: 'bowl',
      palette: ['#f43f5e', '#9f1239', '#f8fafc', '#f08a6b', '#65a30d'],
    },
    isHot: true,
    mealLabel: 'Bữa trưa',
    mealTime: '12:00',
    restaurantName: 'Bún Riêu Cô Liên',
    rating: 4.4,
    reviewCount: 540,
    distanceText: '600 m',
    anchorName: 'Công ty',
    shortReason: 'Trời mưa 24°C · món nóng ấm bụng',
    googleMapsUrl:
      'https://www.google.com/maps/dir/?api=1&destination=10.779,106.702&travelmode=walking',
    appleMapsUrl: 'https://maps.apple.com/?daddr=10.779,106.702&dirflg=w',
  },
  {
    dishName: 'Cơm tấm sườn bì chả',
    illustration: {
      kind: 'plate',
      palette: ['#fb7185', '#be123c', '#f8fafc', '#fdf6e3', '#92400e'],
    },
    isHot: false,
    mealLabel: 'Bữa trưa',
    mealTime: '12:00',
    restaurantName: 'Cơm Tấm Ba Ghiền',
    rating: 4.6,
    reviewCount: 1530,
    distanceText: '350 m',
    anchorName: 'Công ty',
    shortReason: 'Trời dịu 28°C · hợp thời tiết',
    googleMapsUrl:
      'https://www.google.com/maps/dir/?api=1&destination=10.777,106.701&travelmode=walking',
    appleMapsUrl: 'https://maps.apple.com/?daddr=10.777,106.701&dirflg=w',
  },
  {
    dishName: 'Cơm chay thập cẩm',
    illustration: {
      kind: 'plate',
      palette: ['#86efac', '#166534', '#f8fafc', '#fef9c3', '#15803d'],
    },
    isHot: false,
    mealLabel: 'Bữa tối',
    mealTime: '19:00',
    restaurantName: 'Chay Tịnh Tâm',
    rating: 4.7,
    reviewCount: 231,
    distanceText: '700 m',
    anchorName: 'Nhà',
    shortReason: 'Mùng 1 âm · món chay thanh tịnh',
    googleMapsUrl:
      'https://www.google.com/maps/dir/?api=1&destination=10.781,106.703&travelmode=walking',
    appleMapsUrl: 'https://maps.apple.com/?daddr=10.781,106.703&dirflg=w',
  },
];

export function LockscreenShowcase() {
  const [prefs, setPrefs] = React.useState<LockscreenPreferences>(
    DEFAULT_LOCKSCREEN_PREFS,
  );
  const [sampleIndex, setSampleIndex] = React.useState<number>(0);
  const [showEmpty, setShowEmpty] = React.useState<boolean>(false);

  const activeSuggestion = showEmpty ? null : DEMO_SUGGESTIONS[sampleIndex] ?? null;

  const handleShuffle = () => {
    setShowEmpty(false);
    setSampleIndex((i) => (i + 1) % DEMO_SUGGESTIONS.length);
  };

  return (
    <section
      id="lockscreen-section"
      aria-labelledby="sec-lockscreen"
      className="space-y-6 border-t border-line pt-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            A1.2 · Lockscreen Preview &amp; Theme Editor
          </p>
          <h2
            id="sec-lockscreen"
            className="font-display text-lg font-semibold text-fg"
          >
            Xem trước màn hình khóa &amp; 5 theme
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="warn">Dữ liệu quán minh họa</Chip>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowEmpty((prev) => !prev)}
          >
            {showEmpty ? 'Hiện gợi ý mẫu' : 'Xem trạng thái rỗng'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <LockscreenPreview
          preferences={prefs}
          suggestion={activeSuggestion}
          onShuffle={handleShuffle}
        />

        <Card>
          <CardHeader>
            <CardTitle>Tùy chỉnh giao diện xem trước</CardTitle>
            <CardDescription>
              Lựa chọn theme được lưu tạm trong local state cho đến khi API cài
              đặt (C2.2) hoàn tất.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2.5">
              <h3 className="text-[13px] font-semibold text-fg">
                Theme khung thông báo (5 mẫu)
              </h3>
              <ThemePicker
                value={prefs.themeId}
                onChange={(themeId) =>
                  setPrefs((prev) => ({ ...prev, themeId }))
                }
              />
            </div>

            <div className="border-t border-line pt-5">
              <ThemeTuner
                value={{
                  layout: prefs.layout,
                  blurPx: prefs.blurPx,
                  radiusPx: prefs.radiusPx,
                }}
                onChange={(patch) =>
                  setPrefs((prev) => ({ ...prev, ...patch }))
                }
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Gallery of all 5 themes for quick review */}
      <div className="space-y-3 pt-2">
        <h3 className="font-display text-base font-semibold text-fg">
          Đối chiếu cả 5 theme thẻ thông báo
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {LOCKSCREEN_THEME_LIST.map((theme) => (
            <div
              key={theme.id}
              style={{ background: theme.wallpaper }}
              className="flex flex-col gap-2.5 rounded-2xl border border-line p-4"
            >
              <span
                className="text-xs font-semibold"
                style={{ color: theme.clockFg }}
              >
                {theme.name}
              </span>
              <NotificationCard
                suggestion={DEMO_SUGGESTIONS[0] ?? null}
                theme={theme}
                layout={prefs.layout}
                blurPx={prefs.blurPx}
                radiusPx={prefs.radiusPx}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
