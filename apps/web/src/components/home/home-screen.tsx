'use client';

import {
  Check,
  ExternalLink,
  Filter,
  MapPin,
  MapPinOff,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Star,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import {
  DEFAULT_LOCKSCREEN_PREFS,
  type LockscreenPreferences,
} from '../../theme/lockscreen';
import { AuthHeaderControl } from '../auth';
import {
  LockscreenPreview,
  ThemePicker,
  ThemeTuner,
  type NotificationSuggestion,
} from '../lockscreen';
import type { UserSettingsRecord } from '../settings/settings-contract';
import {
  clearLegacyLocalSettings,
  settingsRepository,
} from '../settings/settings-repository';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  SegmentedControl,
  Slider,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  ThemeToggle,
  Toast,
  useToast,
  type SegmentedOption,
} from '../ui';
import { CandidateRanking } from './candidate-ranking';
import {
  buildMapDirections,
  type AvoidTag,
  type Context,
  type Lunar,
  type Meal,
  type SuggestionEngine,
  type UiDish,
  type Weather,
} from './engine-contract';
import {
  AVOID_KEYS,
  AVOID_LABELS,
  INITIAL_HISTORY,
  SEED_DISHES,
} from './mock-dishes';
import {
  DEFAULT_MIN_REVIEWS,
  MEAL_META,
  formatDistance,
  realSuggestionEngine,
} from './real-engine';

const MEAL_OPTIONS: SegmentedOption<Meal>[] = [
  { value: 'sang', label: 'Sáng' },
  { value: 'trua', label: 'Trưa' },
  { value: 'toi', label: 'Tối' },
];

const WEATHER_OPTIONS: SegmentedOption<Weather>[] = [
  { value: 'nong', label: 'Nắng 35°' },
  { value: 'mua', label: 'Mưa 24°' },
  { value: 'mat', label: 'Dịu 28°' },
];

const LUNAR_OPTIONS: SegmentedOption<Lunar>[] = [
  { value: 'thuong', label: 'Ngày thường' },
  { value: 'mung1', label: 'Mùng 1' },
  { value: 'ram', label: 'Rằm' },
];

const WINDOW_OPTIONS: SegmentedOption<'7' | '30'>[] = [
  { value: '7', label: 'Theo tuần (7 ngày)' },
  { value: '30', label: 'Theo tháng (30 ngày)' },
];

const MEAL_TIMES: Record<Meal, { mealTime: string; notifyTime: string }> = {
  sang: { mealTime: '07:30', notifyTime: '07:00' },
  trua: { mealTime: '12:00', notifyTime: '11:30' },
  toi: { mealTime: '19:00', notifyTime: '18:30' },
};

const DEFAULT_AVOIDS: AvoidTag[] = ['noitang'];
const DEFAULT_MIN_RATING = 4.0;
const DEFAULT_REPEAT_WINDOW: 7 | 30 = 7;

export interface HomeScreenProps {
  /** Injectable suggestion engine wired to `@angiday/engine` by default. */
  engine?: SuggestionEngine;
  /** Injectable dishes catalog; defaults to `SEED_DISHES`. */
  dishes?: UiDish[];
  /** Whether the visitor has an active session cookie (avoids unauthenticated 401 calls). */
  isAuthenticated?: boolean;
}

export function HomeScreen({
  engine = realSuggestionEngine,
  dishes = SEED_DISHES,
  isAuthenticated = false,
}: HomeScreenProps) {
  const [meal, setMeal] = React.useState<Meal>('trua');
  const [weather, setWeather] = React.useState<Weather>('mua');
  const [lunar, setLunar] = React.useState<Lunar>('thuong');
  const [seed, setSeed] = React.useState<number>(3);
  const [avoid, setAvoid] = React.useState<AvoidTag[]>(DEFAULT_AVOIDS);
  const [repeatWindowDays, setRepeatWindowDays] = React.useState<7 | 30>(
    DEFAULT_REPEAT_WINDOW,
  );
  const [minRating, setMinRating] = React.useState<number>(DEFAULT_MIN_RATING);
  const [anchors, setAnchors] = React.useState<{ home: string; work: string }>({
    home: 'Nhà',
    work: 'Công ty',
  });
  const [history, setHistory] =
    React.useState<{ id: string; ago: number }[]>(INITIAL_HISTORY);
  const [negativeCounts, setNegativeCounts] = React.useState<
    Record<string, number>
  >({});
  const [lockscreenPrefs, setLockscreenPrefs] =
    React.useState<LockscreenPreferences>(DEFAULT_LOCKSCREEN_PREFS);
  const loadedSettingsRef = React.useRef<UserSettingsRecord | undefined>(
    undefined,
  );
  const themeDebounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const toast = useToast();

  React.useEffect(() => {
    clearLegacyLocalSettings();
    if (!isAuthenticated) return;
    let active = true;
    settingsRepository
      .loadAsync()
      .then((saved) => {
        if (!active) return;
        loadedSettingsRef.current = saved.settings;
        setAvoid(saved.settings.avoid);
        setRepeatWindowDays(saved.settings.repeatWindowDays);
        setMinRating(saved.settings.minRating);
        if (saved.settings.themePrefs) {
          setLockscreenPrefs(saved.settings.themePrefs);
        }
        const home = saved.anchors.find((a) => a.key === 'home')?.label;
        const work = saved.anchors.find((a) => a.key === 'work')?.label;
        setAnchors({
          home: home || 'Nhà',
          work: work || 'Công ty',
        });
      })
      .catch(() => {
        // Keep defaults if remote settings are unavailable.
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  React.useEffect(() => {
    return () => {
      if (themeDebounceRef.current) {
        clearTimeout(themeDebounceRef.current);
      }
    };
  }, []);

  const persistLockscreenPrefs = React.useCallback(
    (next: LockscreenPreferences) => {
      setLockscreenPrefs(next);
      if (!isAuthenticated) return;
      if (themeDebounceRef.current) {
        clearTimeout(themeDebounceRef.current);
      }
      themeDebounceRef.current = setTimeout(() => {
        settingsRepository
          .saveThemePrefsAsync(next, loadedSettingsRef.current)
          .then(() => {
            if (loadedSettingsRef.current) {
              loadedSettingsRef.current = {
                ...loadedSettingsRef.current,
                themePrefs: next,
              };
            }
          })
          .catch(() => {
            // Non-fatal: keep local UI state updated even if save fails.
          });
      }, 400);
    },
    [isAuthenticated],
  );

  const dishById = React.useMemo(
    () => new Map(dishes.map((d) => [d.id, d])),
    [dishes],
  );

  const blockedRestaurants = React.useMemo(
    () =>
      Object.entries(negativeCounts)
        .filter(([, count]) => count >= 2)
        .map(([name]) => name),
    [negativeCounts],
  );

  const ctx = React.useMemo<Context>(
    () => ({
      dishes,
      meal,
      weather,
      lunar,
      settings: {
        avoid,
        window: repeatWindowDays,
        minRating,
        minReviews: DEFAULT_MIN_REVIEWS,
        blockedRestaurants,
      },
      history,
      anchors,
    }),
    [
      dishes,
      meal,
      weather,
      lunar,
      avoid,
      repeatWindowDays,
      minRating,
      blockedRestaurants,
      history,
      anchors,
    ],
  );

  const pickResult = React.useMemo(
    () => engine.pick(ctx, seed),
    [engine, ctx, seed],
  );

  const selected = pickResult.sel;
  const selectedUiDish = selected ? dishById.get(selected.d.id) ?? null : null;
  const directions = selectedUiDish
    ? buildMapDirections(selectedUiDish.restaurant)
    : null;

  const reasons = React.useMemo(
    () => (selected ? engine.reasonsFor(selected, ctx) : []),
    [engine, selected, ctx],
  );

  const mealInfo = MEAL_META[meal];
  const anchorName = anchors[mealInfo.anchor];
  const schedule = MEAL_TIMES[meal];

  const notificationSuggestion = React.useMemo<NotificationSuggestion | null>(
    () => {
      if (!selected || !selectedUiDish) return null;
      const { restaurant } = selectedUiDish;
      return {
        dishName: selectedUiDish.name,
        illustration: selectedUiDish.illustration,
        isHot: selectedUiDish.temp === 'nong',
        mealLabel: mealInfo.label,
        mealTime: schedule.mealTime,
        restaurantName: restaurant.name,
        rating: restaurant.rating,
        reviewCount: restaurant.reviewCount ?? 0,
        distanceText: formatDistance(restaurant.distanceM),
        anchorName,
        shortReason: engine.shortReasonFor(selected, ctx),
        googleMapsUrl: directions?.googleMapsUrl ?? null,
        appleMapsUrl: directions?.appleMapsUrl ?? null,
      };
    },
    [
      selected,
      selectedUiDish,
      mealInfo.label,
      schedule.mealTime,
      anchorName,
      engine,
      ctx,
      directions,
    ],
  );

  const handleShuffle = React.useCallback(() => {
    const next = engine.shuffle(ctx, selected?.d.id ?? null, seed);
    setSeed(next.seed);
  }, [engine, ctx, selected, seed]);

  const handleEatSelected = React.useCallback(() => {
    if (!selected) return;
    const dish = selected.d;
    setHistory((prev) => [
      { id: dish.id, ago: 0 },
      ...prev.filter((item) => item.id !== dish.id),
    ]);
    toast.show(
      `Đã ghi "${dish.name}". Món này sẽ không lặp lại trong ${repeatWindowDays} ngày tới.`,
      'success',
    );
  }, [selected, repeatWindowDays, toast]);

  const handleToggleAvoid = (tag: AvoidTag) => {
    setAvoid((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleFeedback = (positive: boolean) => {
    if (!selectedUiDish) return;
    const restaurantName = selectedUiDish.restaurant.name;
    if (positive) {
      toast.show(`Cảm ơn bạn đã đánh giá hài lòng quán "${restaurantName}".`, 'success');
      return;
    }
    const nextCount = (negativeCounts[restaurantName] ?? 0) + 1;
    setNegativeCounts((prev) => ({ ...prev, [restaurantName]: nextCount }));
    if (nextCount >= 2) {
      toast.show(
        `Đã ẩn quán "${restaurantName}" khỏi gợi ý của bạn (2 lần không hài lòng).`,
        'warn',
      );
    } else {
      toast.show(
        `Đã ghi nhận góp ý về quán "${restaurantName}". Thêm 1 lần không hài lòng nữa quán sẽ bị ẩn.`,
        'info',
      );
    }
  };

  const handleResetFilters = () => {
    setAvoid(DEFAULT_AVOIDS);
    setRepeatWindowDays(DEFAULT_REPEAT_WINDOW);
    setMinRating(DEFAULT_MIN_RATING);
    setHistory(INITIAL_HISTORY);
    setNegativeCounts({});
    toast.show('Đã đặt lại bộ lọc mặc định.', 'info');
  };

  return (
    <div className="min-h-screen px-4 py-5 pb-12 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <svg
              width="40"
              height="40"
              viewBox="0 0 40 40"
              aria-hidden="true"
              className="shrink-0"
            >
              <defs>
                <linearGradient
                  id="angiday-logo-grad"
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                >
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="100%" stopColor="#8b5cf6" />
                </linearGradient>
              </defs>
              <rect
                width="40"
                height="40"
                rx="12"
                fill="url(#angiday-logo-grad)"
              />
              <path
                d="M10 21h20c0 6-4.5 9-10 9s-10-3-10-9z"
                fill="#ffffff"
              />
              <path
                d="M15 16c0-2 2-2 2-4M20 16c0-2 2-2 2-4M25 16c0-2 2-2 2-4"
                stroke="#ffffff"
                strokeWidth="1.8"
                strokeLinecap="round"
                fill="none"
                opacity="0.85"
              />
            </svg>
            <div>
              <h1 className="font-display text-2xl leading-none font-bold text-fg">
                Angiday
              </h1>
              <p className="mt-1 text-xs text-muted">
                Hôm nay ăn gì? Để Angiday chọn giúp bạn.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-warn/45 bg-warn/10 px-3 py-1 text-xs font-medium text-warn">
              Dữ liệu quán minh họa
            </span>
            <Link
              href="/settings"
              prefetch={false}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-accent"
                aria-hidden="true"
              />
              Cài đặt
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
            <AuthHeaderControl />
            <ThemeToggle />
          </div>
        </header>

        {/* Main workspace: sticky phone preview + interactive suggestion panel */}
        <main className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[360px_minmax(0,1fr)]">
          <section
            className="lg:sticky lg:top-6"
            aria-label="Xem trước thông báo gợi ý món ăn"
          >
            <LockscreenPreview
              preferences={lockscreenPrefs}
              suggestion={notificationSuggestion}
              clockTime={schedule.notifyTime}
              onShuffle={selected ? handleShuffle : undefined}
            />
          </section>

          <Card className="overflow-hidden">
            <Tabs defaultValue="pick">
              <TabsList aria-label="Nhóm điều khiển Angiday">
                <TabsTrigger value="pick">Gợi ý</TabsTrigger>
                <TabsTrigger value="theme">Giao diện</TabsTrigger>
                <TabsTrigger value="filters">Bộ lọc</TabsTrigger>
              </TabsList>

              {/* Tab 1: Suggestion, Reasons, Candidate Ranking */}
              <TabsContent value="pick" className="space-y-6">
                <section aria-labelledby="context-heading" className="space-y-3">
                  <h2
                    id="context-heading"
                    className="font-display text-sm font-semibold text-fg"
                  >
                    Bối cảnh bữa ăn
                  </h2>
                  <div className="flex flex-wrap gap-x-5 gap-y-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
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
                      <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
                        Thời tiết
                      </span>
                      <SegmentedControl
                        ariaLabel="Chọn thời tiết"
                        options={WEATHER_OPTIONS}
                        value={weather}
                        onChange={setWeather}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">
                        Ngày âm lịch
                      </span>
                      <SegmentedControl
                        ariaLabel="Chọn ngày âm lịch"
                        options={LUNAR_OPTIONS}
                        value={lunar}
                        onChange={setLunar}
                      />
                    </div>
                  </div>
                </section>

                {/* Current suggestion & reasons */}
                <section
                  aria-labelledby="suggestion-heading"
                  className="space-y-4 border-t border-line pt-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2
                      id="suggestion-heading"
                      className="font-display text-sm font-semibold text-fg"
                    >
                      Vì sao chọn món này
                    </h2>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleShuffle}
                        disabled={!selected}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Đổi món khác
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={handleEatSelected}
                        disabled={!selected}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Tôi chọn món này
                      </Button>
                    </div>
                  </div>

                  {selected && selectedUiDish && notificationSuggestion ? (
                    <div className="space-y-4">
                      {/* Highlighted current suggestion summary */}
                      <div
                        data-testid="current-suggestion"
                        className="rounded-2xl border border-accent/35 bg-surface-2/70 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs font-semibold tracking-wide text-accent uppercase">
                              {mealInfo.label} · {schedule.mealTime}
                            </p>
                            <h3 className="font-display text-xl font-bold text-fg">
                              {selectedUiDish.name}
                            </h3>
                            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                              <span className="font-semibold text-fg">
                                {selectedUiDish.restaurant.name}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Star
                                  className="h-3.5 w-3.5 text-warn"
                                  aria-hidden="true"
                                />
                                {selectedUiDish.restaurant.rating.toFixed(1)} (
                                {(
                                  selectedUiDish.restaurant.reviewCount ?? 0
                                ).toLocaleString('vi-VN')}
                                )
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin
                                  className="h-3.5 w-3.5 text-accent"
                                  aria-hidden="true"
                                />
                                {notificationSuggestion.distanceText} từ{' '}
                                {anchorName}
                              </span>
                            </p>
                          </div>

                          {directions ? (
                            <div className="flex flex-wrap gap-2">
                              <a
                                href={directions.googleMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-br from-accent to-accent-end px-3 py-1.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                              >
                                Google Maps
                                <ExternalLink
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </a>
                              <a
                                href={directions.appleMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                              >
                                Apple Maps
                                <ExternalLink
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </a>
                            </div>
                          ) : (
                            <span
                              data-testid="location-unverified"
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted"
                            >
                              <MapPinOff
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              Đang xác minh vị trí quán
                            </span>
                          )}
                        </div>

                        <div
                          className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3"
                          data-testid="restaurant-feedback-bar"
                        >
                          <span className="text-xs text-muted">
                            Quán này có ổn không? (2 lần không hài lòng sẽ tự ẩn riêng cho bạn)
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleFeedback(true)}
                            >
                              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                              Hài lòng
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleFeedback(false)}
                            >
                              <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                              Không hài lòng
                            </Button>
                          </div>
                        </div>
                      </div>

                      {/* Reasons list */}
                      <ul
                        className="divide-y divide-dashed divide-line"
                        aria-label="Lý do gợi ý món ăn"
                      >
                        {reasons.map((reason) => (
                          <li
                            key={reason}
                            className="flex items-start gap-2.5 py-2.5 text-sm text-fg"
                          >
                            <span
                              aria-hidden="true"
                              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent shadow-[0_0_10px_var(--accent)]"
                            />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <EmptyState
                      icon={<Filter className="h-5 w-5" />}
                      title="Không còn món phù hợp"
                      description="Bộ lọc hiện tại đã loại toàn bộ ứng viên cho bữa này. Hãy giảm ngưỡng sao hoặc bỏ bớt món kiêng để nhận gợi ý mới."
                      action={
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={handleResetFilters}
                        >
                          <RotateCcw
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Đặt lại bộ lọc
                        </Button>
                      }
                    />
                  )}
                </section>

                {/* Candidate ranking */}
                <div className="border-t border-line pt-5">
                  <CandidateRanking
                    mealLabel={mealInfo.label}
                    candidates={pickResult.all}
                    selectedDishId={selected?.d.id ?? null}
                  />
                </div>
              </TabsContent>

              {/* Tab 2: Theme preview editor */}
              <TabsContent value="theme" className="space-y-6">
                <ThemePicker
                  value={lockscreenPrefs.themeId}
                  onChange={(themeId) =>
                    persistLockscreenPrefs({ ...lockscreenPrefs, themeId })
                  }
                />
                <div className="border-t border-line pt-5">
                  <ThemeTuner
                    value={lockscreenPrefs}
                    onChange={(patch) =>
                      persistLockscreenPrefs({ ...lockscreenPrefs, ...patch })
                    }
                  />
                </div>
              </TabsContent>

              {/* Tab 3: Quick filters & history */}
              <TabsContent value="filters" className="space-y-6">
                <section className="space-y-2.5">
                  <h2 className="font-display text-sm font-semibold text-fg">
                    Tránh lặp món
                  </h2>
                  <SegmentedControl
                    ariaLabel="Chu kỳ tránh lặp món"
                    options={WINDOW_OPTIONS}
                    value={String(repeatWindowDays) as '7' | '30'}
                    onChange={(v) => setRepeatWindowDays(v === '30' ? 30 : 7)}
                  />
                  <p className="text-xs text-muted">
                    Các món đã ăn trong {repeatWindowDays} ngày qua sẽ tạm ẩn khỏi danh sách gợi ý.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {history.map((entry) => {
                      const inWindow = entry.ago < repeatWindowDays;
                      return (
                        <span
                          key={entry.id}
                          className={`inline-flex items-center rounded-full border border-line bg-bg-2 px-3 py-1 text-xs font-medium text-fg ${inWindow ? '' : 'opacity-50'}`}
                        >
                          {dishById.get(entry.id)?.name ?? entry.id} ·{' '}
                          {entry.ago === 0 ? 'hôm nay' : `${entry.ago} ngày`}
                        </span>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-2.5 border-t border-line pt-5">
                  <h2 className="font-display text-sm font-semibold text-fg">
                    Món cần kiêng
                  </h2>
                  <p className="text-xs text-muted">
                    Chạm để bật hoặc tắt các nhóm nguyên liệu muốn tránh.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {AVOID_KEYS.map((tag) => (
                      <Chip
                        key={tag}
                        selected={avoid.includes(tag)}
                        onToggle={() => handleToggleAvoid(tag)}
                      >
                        {AVOID_LABELS[tag]}
                      </Chip>
                    ))}
                  </div>
                </section>

                <section className="space-y-2.5 border-t border-line pt-5">
                  <h2 className="font-display text-sm font-semibold text-fg">
                    Chất lượng quán
                  </h2>
                  <Slider
                    label="Chỉ gợi ý quán từ"
                    valueDisplay={`${minRating.toFixed(1)} ★`}
                    value={minRating}
                    min={3.5}
                    max={4.8}
                    step={0.1}
                    onValueChange={setMinRating}
                  />
                </section>

                <div className="flex justify-end border-t border-line pt-4">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Đặt lại bộ lọc
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </Card>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
          <span>Angiday · Gợi ý món ăn TP.HCM</span>
          <nav aria-label="Liên kết chân trang" className="flex flex-wrap gap-4">
            <Link
              href="/welcome"
              className="hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Giới thiệu
            </Link>
            <Link
              href="/install"
              className="hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Cài PWA
            </Link>
            <Link
              href="/privacy"
              className="hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Quyền riêng tư
            </Link>
            <Link
              href="/terms"
              className="hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Điều khoản
            </Link>
          </nav>
        </footer>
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
