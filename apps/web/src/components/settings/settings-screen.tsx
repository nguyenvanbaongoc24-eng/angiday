'use client';

import {
  ArrowLeft,
  BellOff,
  Palette,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import {
  DEFAULT_LOCKSCREEN_PREFS,
  type LockscreenPreferences,
} from '../../theme/lockscreen';
import type { AvoidTag } from '../home/engine-contract';
import { AVOID_KEYS, AVOID_LABELS } from '../home/mock-dishes';
import { ThemePicker, ThemeTuner } from '../lockscreen';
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
import { MealAnchorPicker } from './meal-anchor-picker';
import {
  DEFAULT_SETTINGS_BUNDLE,
  LOCATION_CONSENT_PLACEHOLDER,
  SettingsApiError,
  type AnchorRecord,
  type LeadMinutes,
  type MealAnchorMappings,
  type SettingsBundle,
  type SettingsRepository,
} from './settings-contract';
import {
  hasReadyMealAnchors,
  resolveDefaultMealAnchors,
  settingsRepository,
} from './settings-repository';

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
  repository = settingsRepository,
  footerSlot,
}: SettingsScreenProps) {
  const [bundle, setBundle] = React.useState<SettingsBundle>(
    DEFAULT_SETTINGS_BUNDLE,
  );
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const toast = useToast();

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    repository
      .loadAsync()
      .then((loaded) => {
        if (active) setBundle(loaded);
      })
      .catch(() => {
        // Keep defaults if loading fails.
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repository]);

  const { settings, anchors, mealAnchors } = bundle;
  const activeThemePrefs: LockscreenPreferences =
    settings.themePrefs ?? DEFAULT_LOCKSCREEN_PREFS;
  const quietModeEnabled = Boolean(settings.quietMode);
  const homeAnchor =
    anchors.find((a) => a.key === 'home') ?? DEFAULT_SETTINGS_BUNDLE.anchors[0]!;
  const workAnchor =
    anchors.find((a) => a.key === 'work') ?? DEFAULT_SETTINGS_BUNDLE.anchors[1]!;
  const hasAnchorWithCoords =
    settings.locationConsentGranted &&
    anchors.some((a) => a.lat !== null && a.lng !== null);
  const mealAnchorsReady = hasReadyMealAnchors(bundle);

  const updateThemePrefs = (patch: Partial<LockscreenPreferences>) => {
    setSaveError(null);
    setBundle((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        themePrefs: {
          ...(prev.settings.themePrefs ?? DEFAULT_LOCKSCREEN_PREFS),
          ...patch,
        },
      },
    }));
  };

  const toggleQuietMode = () => {
    setSaveError(null);
    setBundle((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        quietMode: !prev.settings.quietMode,
      },
    }));
  };

  const updateAnchor = (next: AnchorRecord) => {
    setSaveError(null);
    setBundle((prev) => {
      const nextAnchors = prev.anchors.map((a) =>
        a.key === next.key ? next : a,
      );
      return {
        ...prev,
        anchors: nextAnchors,
        mealAnchors: resolveDefaultMealAnchors({
          settings: prev.settings,
          anchors: nextAnchors,
          mealAnchors: prev.mealAnchors,
        }),
      };
    });
  };

  const updateMealAnchors = (next: MealAnchorMappings) => {
    setSaveError(null);
    setBundle((prev) => ({
      ...prev,
      mealAnchors: next,
    }));
  };

  const toggleAvoid = (tag: AvoidTag) => {
    setSaveError(null);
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
    setSaveError(null);
    setBundle((prev) => ({
      settings: {
        ...prev.settings,
        locationConsentGranted: checked,
        locationConsentUpdatedAt: new Date().toISOString(),
      },
      anchors: checked
        ? prev.anchors
        : prev.anchors.map((a) => ({ ...a, lat: null, lng: null })),
      mealAnchors: prev.mealAnchors,
    }));
    if (!checked) {
      toast.show('Đã rút lại đồng ý vị trí và xóa tọa độ điểm neo.', 'info');
    }
  };

  const formatSaveError = (err: unknown): string => {
    if (err instanceof SettingsApiError) {
      if (err.status === 409 && err.code === 'settings_conflict') {
        return 'Cần bật đồng ý lưu tọa độ vị trí và chọn điểm neo hợp lệ trước khi lưu tọa độ hoặc ánh xạ bữa ăn (lỗi 409).';
      }
      if (err.status === 409 && err.code === 'anchor_missing') {
        return (
          err.message ||
          'Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ.'
        );
      }
      if (err.status === 400) {
        return err.message || 'Dữ liệu cài đặt chưa hợp lệ. Vui lòng kiểm tra lại.';
      }
      return err.message;
    }
    return 'Không thể lưu cài đặt lúc này. Vui lòng thử lại.';
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const resolvedBundle: SettingsBundle = {
        ...bundle,
        mealAnchors: resolveDefaultMealAnchors(bundle),
      };
      const saved = await repository.saveAsync(resolvedBundle);
      setBundle(saved);
      toast.show('Đã lưu cài đặt cá nhân.', 'success');
    } catch (err) {
      const msg = formatSaveError(err);
      setSaveError(msg);
      toast.show(msg, 'warn');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen px-4 py-6 pb-14">
      <div className="mx-auto flex w-full max-w-[430px] flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Trang chủ
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/onboarding"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Thiết lập 4 bước
            </Link>
            <Link
              href="/install"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
          {loading ? (
            <div
              role="status"
              aria-busy="true"
              aria-live="polite"
              data-testid="settings-loading-skeleton"
              className="flex flex-col gap-5"
            >
              <span className="sr-only">Đang tải cài đặt cá nhân…</span>
              {[1, 2, 3].map((block) => (
                <Card key={block} className="overflow-hidden">
                  <CardContent className="space-y-3 py-5">
                    <div className="h-5 w-44 animate-pulse rounded-lg bg-surface-2 motion-reduce:animate-none" />
                    <div className="h-11 w-full animate-pulse rounded-xl bg-surface-2 motion-reduce:animate-none" />
                    <div className="h-11 w-2/3 animate-pulse rounded-xl bg-surface-2 motion-reduce:animate-none" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <>
              {!mealAnchorsReady ? (
                <Card
                  role="status"
                  data-testid="settings-missing-anchor-reminder"
                  className="border-warn/40 bg-warn/10"
                >
                  <CardContent className="space-y-2.5 py-4 sm:py-4 text-xs leading-relaxed text-fg">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                      <ShieldAlert
                        className="h-4 w-4 shrink-0 text-warn"
                        aria-hidden="true"
                      />
                      {hasAnchorWithCoords
                        ? 'Chưa chọn đủ điểm neo cho 3 bữa ăn'
                        : 'Chưa có điểm neo có tọa độ'}
                    </p>
                    <p className="text-muted">
                      {hasAnchorWithCoords
                        ? 'Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ. Hãy chọn điểm neo đã có tọa độ cho cả Sáng, Trưa và Tối bên dưới rồi bấm Lưu cài đặt.'
                        : 'Không có điểm neo sẽ không nhận được gợi ý quán gần bạn và thông báo theo giờ. Hãy bật đồng ý vị trí và chọn ít nhất một địa chỉ (Nhà hoặc Công ty) rồi bấm Lưu cài đặt.'}
                    </p>
                    <div>
                      <a
                        href="#anchor-settings"
                        className="inline-flex min-h-[44px] items-center rounded-xl border border-warn/50 bg-surface px-3.5 py-2 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {hasAnchorWithCoords
                          ? 'Chọn điểm neo cho 3 bữa'
                          : 'Thêm điểm neo ngay'}
                      </a>
                    </div>
                  </CardContent>
                </Card>
              ) : null}

              {/* Meal times */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Giờ ăn &amp; nhắc trước</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3">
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
          <Card id="anchor-settings">
            <CardHeader>
              <CardTitle className="text-base">
                Điểm neo vị trí &amp; quyền riêng tư
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-2xl border border-warn/40 bg-warn/10 p-4">
                <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                  <span className="-m-2.5 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center">
                    <input
                      type="checkbox"
                      checked={settings.locationConsentGranted}
                      onChange={(e) => handleToggleConsent(e.target.checked)}
                      className="relative h-5 w-5 shrink-0 accent-accent before:absolute before:-inset-3 before:content-['']"
                    />
                  </span>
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
                title="Điểm neo: Nhà"
                subtitle="Đặt địa chỉ hoặc khu vực quanh nơi ở của bạn."
                consentGranted={settings.locationConsentGranted}
                onChange={updateAnchor}
              />

              <AnchorPicker
                anchor={workAnchor}
                title="Điểm neo: Công ty"
                subtitle="Đặt địa chỉ hoặc khu vực quanh nơi làm việc / học tập."
                consentGranted={settings.locationConsentGranted}
                onChange={updateAnchor}
              />

              <MealAnchorPicker
                anchors={anchors}
                mappings={mealAnchors}
                consentGranted={settings.locationConsentGranted}
                onChange={updateMealAnchors}
              />

              <p className="text-[11px] text-muted">
                Dữ liệu tra cứu địa chỉ từ Nominatim · © OpenStreetMap contributors.
              </p>
            </CardContent>
          </Card>

          {/* Quiet mode */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BellOff className="h-4 w-4 text-accent" aria-hidden="true" />
                Chế độ yên lặng
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <p
                    id="quiet-mode-label"
                    className="text-sm font-semibold text-fg"
                  >
                    Tạm dừng thông báo đẩy trước bữa ăn
                  </p>
                  <p
                    id="quiet-mode-desc"
                    className="text-xs leading-relaxed text-muted"
                  >
                    Khi bật, Angiday không gửi thông báo gợi ý tự động. Bạn vẫn
                    có thể mở ứng dụng để xem gợi ý bất cứ lúc nào.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={quietModeEnabled}
                  aria-labelledby="quiet-mode-label"
                  aria-describedby="quiet-mode-desc"
                  data-testid="quiet-mode-toggle"
                  onClick={toggleQuietMode}
                  className={`relative inline-flex h-11 w-16 shrink-0 cursor-pointer items-center rounded-full border p-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                    quietModeEnabled
                      ? 'border-accent bg-accent/25'
                      : 'border-line bg-bg-2'
                  }`}
                >
                  <span className="sr-only">
                    {quietModeEnabled ? 'Đang bật chế độ yên lặng' : 'Đang tắt chế độ yên lặng'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`inline-block h-7 w-7 rounded-full transition-transform ${
                      quietModeEnabled
                        ? 'translate-x-7 bg-accent'
                        : 'translate-x-0 bg-muted'
                    }`}
                  />
                </button>
              </div>
            </CardContent>
          </Card>

          {/* Lockscreen theme preferences */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Palette className="h-4 w-4 text-accent" aria-hidden="true" />
                Giao diện thông báo xem trước
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <ThemePicker
                value={activeThemePrefs.themeId}
                onChange={(themeId) => updateThemePrefs({ themeId })}
              />
              <div className="border-t border-line pt-5">
                <ThemeTuner
                  value={activeThemePrefs}
                  onChange={updateThemePrefs}
                />
              </div>
            </CardContent>
          </Card>

          {saveError ? (
            <div
              role="alert"
              data-testid="settings-save-error"
              className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-xs font-medium text-bad"
            >
              {saveError}
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              disabled={saving}
              onClick={handleSave}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Đang lưu…' : 'Lưu cài đặt'}
            </Button>
          </div>
            </>
          )}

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
