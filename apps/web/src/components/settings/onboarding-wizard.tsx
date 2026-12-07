'use client';

import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  MapPin,
  Repeat,
  ShieldAlert,
  UtensilsCrossed,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import type { AvoidTag } from '../home/engine-contract';
import { AVOID_KEYS, AVOID_LABELS } from '../home/mock-dishes';
import {
  Button,
  Card,
  CardContent,
  CardFooter,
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
  formatAnchorCoordSummary,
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

const STEP_META = [
  { id: 1, shortLabel: 'Kiêng', title: 'Món cần kiêng', icon: UtensilsCrossed },
  { id: 2, shortLabel: 'Giờ ăn', title: 'Giờ ăn & nhắc trước', icon: Clock3 },
  { id: 3, shortLabel: 'Vị trí', title: 'Điểm neo & vị trí', icon: MapPin },
  { id: 4, shortLabel: 'Xong', title: 'Chu kỳ tránh lặp', icon: Repeat },
] as const;

export interface OnboardingWizardProps {
  repository?: SettingsRepository;
}

export function OnboardingWizard({
  repository = settingsRepository,
}: OnboardingWizardProps) {
  const router = useRouter();
  const [step, setStep] = React.useState<number>(1);
  const [bundle, setBundle] = React.useState<SettingsBundle>(
    DEFAULT_SETTINGS_BUNDLE,
  );
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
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

  const { settings, anchors, mealAnchors } = bundle;
  const homeAnchor =
    anchors.find((a) => a.key === 'home') ?? DEFAULT_SETTINGS_BUNDLE.anchors[0]!;
  const workAnchor =
    anchors.find((a) => a.key === 'work') ?? DEFAULT_SETTINGS_BUNDLE.anchors[1]!;
  const hasAnchorWithCoords =
    settings.locationConsentGranted &&
    anchors.some((a) => a.lat !== null && a.lng !== null);
  const mealAnchorsReady = hasReadyMealAnchors(bundle);
  const anchorCoordSummary = formatAnchorCoordSummary(
    anchors,
    settings.locationConsentGranted,
  );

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
  };

  const handleComplete = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const resolvedBundle: SettingsBundle = {
        ...bundle,
        settings: {
          ...bundle.settings,
          onboardingCompleted: true,
        },
        mealAnchors: resolveDefaultMealAnchors(bundle),
      };
      const saved = await repository.saveAsync(resolvedBundle);
      setBundle(saved);
      toast.show('Đã lưu thiết lập ban đầu. Đang chuyển về trang chủ…', 'success');
      router.push('/');
    } catch (err) {
      let msg = 'Không thể lưu thiết lập lúc này. Vui lòng thử lại.';
      if (err instanceof SettingsApiError) {
        if (err.status === 409 && err.code === 'settings_conflict') {
          msg =
            'Cần bật đồng ý lưu tọa độ vị trí và chọn điểm neo hợp lệ trước khi hoàn tất (lỗi 409).';
        } else if (err.status === 409 && err.code === 'anchor_missing') {
          msg =
            err.message ||
            'Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ. Vui lòng kiểm tra lại Bước 3.';
        } else {
          msg = err.message || msg;
        }
      }
      setSaveError(msg);
      toast.show(msg, 'warn');
    } finally {
      setSaving(false);
    }
  };

  const CurrentIcon = STEP_META[step - 1]?.icon ?? UtensilsCrossed;

  return (
    <div className="min-h-screen px-4 py-6">
      <div className="mx-auto flex w-full max-w-[430px] flex-col gap-5">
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

        <section aria-labelledby="onboarding-title" className="space-y-3">
          <p className="text-xs font-semibold tracking-[0.14em] text-accent uppercase">
            Thiết lập nhanh · Bước {step}/4
          </p>
          <h1
            id="onboarding-title"
            className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl"
          >
            Cá nhân hóa gợi ý bữa ăn
          </h1>
          <ol
            aria-label="Tiến độ thiết lập"
            className="grid grid-cols-4 gap-2"
          >
            {STEP_META.map((item) => {
              const active = item.id === step;
              const done = item.id < step;
              return (
                <li
                  key={item.id}
                  aria-current={active ? 'step' : undefined}
                  className="space-y-1.5"
                >
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      done || active ? 'bg-accent' : 'bg-line'
                    }`}
                  />
                  <span
                    className={`block text-xs font-medium ${
                      active ? 'text-fg' : 'text-muted'
                    }`}
                  >
                    {item.id}. {item.shortLabel}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <main>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <CurrentIcon
                  className="h-5 w-5 text-accent"
                  aria-hidden="true"
                />
                {STEP_META[step - 1]?.title}
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-5">
              {step === 1 ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted">
                    Chọn các nhóm món bạn không ăn. Angiday sẽ loại cứng khỏi mọi gợi ý và bạn luôn có thể đổi lại sau.
                  </p>
                  <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label="Danh sách món cần kiêng"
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
              ) : null}

              {step === 2 ? (
                <div className="space-y-5">
                  <p className="text-sm text-muted">
                    Đặt khung giờ ăn thường ngày (múi giờ Việt Nam) và thời điểm muốn nhận thông báo trước bữa.
                  </p>
                  <div className="grid grid-cols-1 gap-3">
                    <TimeInput
                      label="Bữa sáng"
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
                      label="Bữa trưa"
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
                      label="Bữa tối"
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
                      ariaLabel="Chọn thời gian nhắc trước giờ ăn"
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
                </div>
              ) : null}

              {step === 3 ? (
                <div className="space-y-4">
                  <p className="text-sm text-muted">
                    Ứng dụng web không đọc GPS khi chạy nền. Hãy đặt điểm neo cho Nhà và Công ty để tính khoảng cách quán gần nhất.
                  </p>

                  {/* Nghị định 13/2023/NĐ-CP location consent */}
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
                          Đồng ý xử lý dữ liệu vị trí điểm neo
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

                  {!hasAnchorWithCoords ? (
                    <div
                      role="status"
                      data-testid="onboarding-no-anchor-warning"
                      className="rounded-xl border border-warn/40 bg-warn/10 p-3.5 text-xs leading-relaxed text-fg"
                    >
                      <p className="font-semibold text-fg">
                        Chưa có điểm neo có tọa độ
                      </p>
                      <p className="mt-1 text-muted">
                        Không có điểm neo sẽ không nhận được gợi ý quán gần bạn và thông báo theo giờ. Bạn có thể bật đồng ý vị trí và chọn ít nhất một địa chỉ ở trên, hoặc bổ sung sau trong trang Cài đặt.
                      </p>
                    </div>
                  ) : null}

                  <p className="text-[11px] text-muted">
                    Dữ liệu tra cứu địa chỉ từ Nominatim · © OpenStreetMap contributors. Tọa độ chỉ lưu ở mức làm tròn 3 chữ số thập phân.
                  </p>
                </div>
              ) : null}

              {step === 4 ? (
                <div className="space-y-5">
                  <p className="text-sm text-muted">
                    Chọn chu kỳ không lặp lại món đã ăn và ngưỡng chất lượng quán tối thiểu.
                  </p>

                  <div className="space-y-2">
                    <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
                      Chu kỳ tránh lặp
                    </span>
                    <SegmentedControl
                      ariaLabel="Chọn chu kỳ tránh lặp món"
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

                  <div className="rounded-xl border border-line bg-surface-2/60 p-3.5 text-xs text-muted">
                    <p className="font-semibold text-fg">Tóm tắt thiết lập</p>
                    <ul className="mt-1.5 space-y-1">
                      <li>
                        Món kiêng:{' '}
                        {settings.avoid.length > 0
                          ? settings.avoid.map((t) => AVOID_LABELS[t]).join(', ')
                          : 'Không có'}
                      </li>
                      <li>
                        Giờ ăn: Sáng {settings.mealTimes.sang} · Trưa{' '}
                        {settings.mealTimes.trua} · Tối {settings.mealTimes.toi}{' '}
                        (nhắc trước {settings.leadMinutes} phút)
                      </li>
                      <li>Điểm neo: {anchorCoordSummary}</li>
                    </ul>
                  </div>
                  {!hasAnchorWithCoords ? (
                    <div
                      role="status"
                      data-testid="onboarding-step4-no-anchor-warning"
                      className="rounded-xl border border-warn/40 bg-warn/10 p-3.5 text-xs leading-relaxed text-fg"
                    >
                      <p className="font-semibold text-fg">
                        Bạn đang bỏ qua điểm neo vị trí
                      </p>
                      <p className="mt-1 text-muted">
                        Không có điểm neo sẽ không nhận được gợi ý quán gần bạn và thông báo theo giờ. Bạn có thể quay lại Bước 3 để chọn địa chỉ hoặc thêm sau trong trang Cài đặt.
                      </p>
                    </div>
                  ) : !mealAnchorsReady ? (
                    <div
                      role="status"
                      data-testid="onboarding-step4-meal-anchors-warning"
                      className="rounded-xl border border-warn/40 bg-warn/10 p-3.5 text-xs leading-relaxed text-fg"
                    >
                      <p className="font-semibold text-fg">
                        Chưa chọn đủ điểm neo cho 3 bữa ăn
                      </p>
                      <p className="mt-1 text-muted">
                        Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ. Hãy quay lại Bước 3 để chọn điểm neo đã có tọa độ cho cả Sáng, Trưa và Tối.
                      </p>
                    </div>
                  ) : null}
                  {saveError ? (
                    <div
                      role="alert"
                      data-testid="onboarding-save-error"
                      className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-xs font-medium text-bad"
                    >
                      {saveError}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </CardContent>

            <CardFooter className="justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Quay lại
              </Button>

              {step < 4 ? (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setStep((s) => Math.min(4, s + 1))}
                >
                  Tiếp tục
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  disabled={saving}
                  onClick={handleComplete}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {saving ? 'Đang lưu…' : 'Hoàn tất thiết lập'}
                </Button>
              )}
            </CardFooter>
          </Card>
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
