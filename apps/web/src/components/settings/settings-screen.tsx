'use client';

import {
  ArrowLeft,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import type { AvoidTag } from '../home/engine-contract';
import { AVOID_KEYS, AVOID_LABELS } from '../home/mock-dishes';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Chip,
  SegmentedControl,
  Slider,
  ThemeToggle,
  TimeInput,
  Toast,
  useToast,
  type SegmentedOption,
} from '../ui';
import { AnchorPicker } from './anchor-picker';
import {
  DEFAULT_SETTINGS_BUNDLE,
  LOCATION_CONSENT_PLACEHOLDER,
  type AnchorRecord,
  type LeadMinutes,
  type SettingsBundle,
  type SettingsRepository,
} from './settings-contract';
import { localSettingsRepository } from './settings-repository';

const LEAD_OPTIONS: SegmentedOption<'15' | '30' | '45'>[] = [
  { value: '15', label: '15 phút' },
  { value: '30', label: '30 phút' },
  { value: '45', label: '45 phút' },
];

const WINDOW_OPTIONS: SegmentedOption<'7' | '30'>[] = [
  { value: '7', label: 'Theo tuần (7 ngày)' },
  { value: '30', label: 'Theo tháng (30 ngày)' },
];

export interface SettingsScreenProps {
  repository?: SettingsRepository;
  /** Optional slot for additional sections (e.g. A3.2 DeleteAccountSection). */
  footerSlot?: React.ReactNode;
}

export function SettingsScreen({
  repository = localSettingsRepository,
  footerSlot,
}: SettingsScreenProps) {
  const [bundle, setBundle] = React.useState<SettingsBundle>(
    DEFAULT_SETTINGS_BUNDLE,
  );
  const toast = useToast();

  React.useEffect(() => {
    let active = true;
    repository
      .loadAsync()
      .then((loaded) => {
        if (active) setBundle(loaded);
      })
      .catch(() => {
        // Keep defaults if loading fails.
      });
    return () => {
      active = false;
    };
  }, [repository]);

  const { settings, anchors } = bundle;
  const homeAnchor =
    anchors.find((a) => a.key === 'home') ?? DEFAULT_SETTINGS_BUNDLE.anchors[0]!;
  const workAnchor =
    anchors.find((a) => a.key === 'work') ?? DEFAULT_SETTINGS_BUNDLE.anchors[1]!;

  const updateAnchor = (next: AnchorRecord) => {
    setBundle((prev) => ({
      ...prev,
      anchors: prev.anchors.map((a) => (a.key === next.key ? next : a)),
    }));
  };

  const toggleAvoid = (tag: AvoidTag) => {
    setBundle((prev) => {
      const exists = prev.settings.avoid.includes(tag);
      return {
        ...prev,
        settings: {
          ...prev.settings,
          avoid: exists
            ? prev.settings.avoid.filter((t) => t !== tag)
            : [...prev.settings.avoid, tag],
        },
      };
    });
  };

  const handleToggleConsent = (checked: boolean) => {
    setBundle((prev) => ({
      settings: {
        ...prev.settings,
        locationConsentGranted: checked,
        locationConsentUpdatedAt: new Date().toISOString(),
      },
      anchors: checked
        ? prev.anchors
        : prev.anchors.map((a) => ({ ...a, lat: null, lng: null })),
    }));
    if (!checked) {
      toast.show('Đã rút lại đồng ý vị trí và xóa tọa độ điểm neo.', 'info');
    }
  };

  const handleSave = async () => {
    try {
      const saved = await repository.saveAsync(bundle);
      setBundle(saved);
      toast.show('Đã lưu cài đặt cá nhân.', 'success');
    } catch {
      toast.show('Không thể lưu cài đặt lúc này. Vui lòng thử lại.', 'warn');
    }
  };

  return (
    <div className="min-h-screen px-4 py-6 pb-14 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Trang chủ
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/onboarding"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Thiết lập 4 bước
            </Link>
            <Link
              href="/install"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Smartphone
                className="h-3.5 w-3.5 text-accent"
                aria-hidden="true"
              />
              Cài ứng dụng
            </Link>
            <ThemeToggle />
          </div>
        </header>

        <section aria-labelledby="settings-title" className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-accent">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cài đặt cá nhân</span>
          </div>
          <h1
            id="settings-title"
            className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl"
          >
            Giờ ăn, món kiêng &amp; điểm neo
          </h1>
          <p className="text-sm text-muted">
            Mọi thay đổi sau khi lưu sẽ áp dụng ngay cho gợi ý ở Trang chủ.
          </p>
        </section>

        <main className="flex flex-col gap-5">
          {/* Meal times */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Giờ ăn &amp; nhắc trước</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <TimeInput
                  label="Sáng"
                  value={settings.mealTimes.sang}
                  onChange={(value) =>
                    setBundle((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        mealTimes: {
                          ...prev.settings.mealTimes,
                          sang: value,
                        },
                      },
                    }))
                  }
                />
                <TimeInput
                  label="Trưa"
                  value={settings.mealTimes.trua}
                  onChange={(value) =>
                    setBundle((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        mealTimes: {
                          ...prev.settings.mealTimes,
                          trua: value,
                        },
                      },
                    }))
                  }
                />
                <TimeInput
                  label="Tối"
                  value={settings.mealTimes.toi}
                  onChange={(value) =>
                    setBundle((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        mealTimes: {
                          ...prev.settings.mealTimes,
                          toi: value,
                        },
                      },
                    }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
                  Nhắc trước giờ ăn
                </span>
                <SegmentedControl
                  ariaLabel="Thời gian nhắc trước giờ ăn"
                  options={LEAD_OPTIONS}
                  value={String(settings.leadMinutes) as '15' | '30' | '45'}
                  onChange={(v) =>
                    setBundle((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        leadMinutes: Number(v) as LeadMinutes,
                      },
                    }))
                  }
                />
              </div>
            </CardContent>
          </Card>

          {/* Repeat window, avoids, quality */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Tránh lặp món, món kiêng &amp; chất lượng quán
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
                  Chu kỳ tránh lặp
                </span>
                <SegmentedControl
                  ariaLabel="Chu kỳ tránh lặp món"
                  options={WINDOW_OPTIONS}
                  value={String(settings.repeatWindowDays) as '7' | '30'}
                  onChange={(v) =>
                    setBundle((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        repeatWindowDays: v === '30' ? 30 : 7,
                      },
                    }))
                  }
                />
              </div>

              <div className="space-y-2 border-t border-line pt-4">
                <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
                  Món cần kiêng
                </span>
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="Món cần kiêng"
                >
                  {AVOID_KEYS.map((tag) => (
                    <Chip
                      key={tag}
                      selected={settings.avoid.includes(tag)}
                      onToggle={() => toggleAvoid(tag)}
                    >
                      {AVOID_LABELS[tag]}
                    </Chip>
                  ))}
                </div>
              </div>

              <div className="border-t border-line pt-4">
                <Slider
                  label="Chỉ gợi ý quán từ"
                  valueDisplay={`${settings.minRating.toFixed(1)} ★`}
                  value={settings.minRating}
                  min={3.5}
                  max={4.8}
                  step={0.1}
                  onValueChange={(minRating) =>
                    setBundle((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, minRating },
                    }))
                  }
                />
              </div>
            </CardContent>
          </Card>

          {/* Anchors & Location Consent */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Điểm neo vị trí &amp; quyền riêng tư
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-2xl border border-warn/40 bg-warn/10 p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={settings.locationConsentGranted}
                    onChange={(e) => handleToggleConsent(e.target.checked)}
                    className="mt-1 h-4 w-4 shrink-0 accent-accent"
                  />
                  <span className="space-y-1 text-xs leading-relaxed text-fg">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <ShieldAlert
                        className="h-3.5 w-3.5 text-warn"
                        aria-hidden="true"
                      />
                      Đồng ý lưu tọa độ điểm neo (Nghị định 13/2023/NĐ-CP)
                    </span>
                    <span className="block text-muted">
                      {LOCATION_CONSENT_PLACEHOLDER}
                    </span>
                  </span>
                </label>
              </div>

              <AnchorPicker
                anchor={homeAnchor}
                title="Nhà (sáng, tối)"
                subtitle="Điểm neo cho bữa sáng và bữa tối."
                consentGranted={settings.locationConsentGranted}
                onChange={updateAnchor}
              />

              <AnchorPicker
                anchor={workAnchor}
                title="Công ty (trưa)"
                subtitle="Điểm neo cho bữa trưa."
                consentGranted={settings.locationConsentGranted}
                onChange={updateAnchor}
              />

              <p className="text-[11px] text-muted">
                Dữ liệu tra cứu địa chỉ từ Nominatim · © OpenStreetMap contributors.
              </p>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="button" variant="primary" onClick={handleSave}>
              <Save className="h-4 w-4" aria-hidden="true" />
              Lưu cài đặt
            </Button>
          </div>

          {footerSlot}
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
