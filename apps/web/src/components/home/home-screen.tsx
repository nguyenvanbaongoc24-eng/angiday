'use client';

import {
  AlertCircle,
  Check,
  CloudSun,
  ExternalLink,
  Filter,
  Loader2,
  LogIn,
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
import { useRouter } from 'next/navigation';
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
  type DishIllustrationData,
  type NotificationSuggestion,
} from '../lockscreen';
import {
  SettingsApiError,
  type LeadMinutes,
  type MealAnchorMappings,
  type UserSettingsRecord,
} from '../settings/settings-contract';
import {
  clearLegacyLocalSettings,
  getAnchorsWithCoords,
  hasReadyMealAnchors,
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
import { DishVisual } from './dish-visual';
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
  getVietnamMeal,
  realSuggestionEngine,
} from './real-engine';
import {
  SuggestionApiError,
  fetchSuggestion,
  formatWeatherLabel,
  formatWeatherSource,
  getSuggestionDetailHref,
  recordEatenDish,
  shuffleSuggestion,
  submitRestaurantFeedback,
  type ApiSuggestionPayload,
} from './suggestion-client';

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

const DEFAULT_MEAL_TIMES: Record<Meal, string> = {
  sang: '07:30',
  trua: '12:00',
  toi: '19:00',
};

const DEFAULT_AVOIDS: AvoidTag[] = ['noitang'];
const DEFAULT_MIN_RATING = 4.0;
const DEFAULT_REPEAT_WINDOW: 7 | 30 = 7;
const DEFAULT_LEAD_MINUTES: LeadMinutes = 30;

const FALLBACK_ILLUSTRATION: DishIllustrationData = {
  kind: 'bowl',
  palette: ['#f97316', '#fbbf24', '#ffffff', '#fde68a', '#b45309'],
};

function computeNotifyTime(mealTime: string, leadMinutes: number): string {
  const match = /^(\d{2}):(\d{2})$/.exec(mealTime);
  if (!match) return mealTime;
  const totalMinutes =
    (Number(match[1]) * 60 + Number(match[2]) - leadMinutes + 1440) % 1440;
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface HomeScreenProps {
  /** Injectable suggestion engine wired to `@angiday/engine` by default (demo mode). */
  engine?: SuggestionEngine;
  /** Injectable dishes catalog; defaults to `SEED_DISHES`. */
  dishes?: UiDish[];
  /** Whether the visitor has an active session cookie (avoids unauthenticated 401 calls). */
  isAuthenticated?: boolean;
}

type HomeMode = 'live' | 'demo';
type OnboardingGate = 'checking' | 'redirecting' | 'ready';

interface LiveErrorState {
  kind: 'anchor_missing' | 'error';
  message: string;
}

export function HomeScreen({
  engine = realSuggestionEngine,
  dishes = SEED_DISHES,
  isAuthenticated = false,
}: HomeScreenProps) {
  const router = useRouter();
  const [mode, setMode] = React.useState<HomeMode>(
    isAuthenticated ? 'live' : 'demo',
  );
  const [onboardingGate, setOnboardingGate] = React.useState<OnboardingGate>(
    isAuthenticated ? 'checking' : 'ready',
  );
  const [meal, setMeal] = React.useState<Meal>('trua');
  const [mealInitialized, setMealInitialized] = React.useState(false);
  const [weather, setWeather] = React.useState<Weather>('mua');
  const [lunar, setLunar] = React.useState<Lunar>('thuong');
  const [seed, setSeed] = React.useState<number>(3);
  const [avoid, setAvoid] = React.useState<AvoidTag[]>(DEFAULT_AVOIDS);
  const [repeatWindowDays, setRepeatWindowDays] = React.useState<7 | 30>(
    DEFAULT_REPEAT_WINDOW,
  );
  const [minRating, setMinRating] = React.useState<number>(DEFAULT_MIN_RATING);
  const [mealTimes, setMealTimes] =
    React.useState<Record<Meal, string>>(DEFAULT_MEAL_TIMES);
  const [leadMinutes, setLeadMinutes] =
    React.useState<LeadMinutes>(DEFAULT_LEAD_MINUTES);
  const [mealAnchors, setMealAnchors] = React.useState<MealAnchorMappings>({});
  const [anchors, setAnchors] = React.useState<{ home: string; work: string }>({
    home: 'Nhà',
    work: 'Công ty',
  });
  const [history, setHistory] =
    React.useState<{ id: string; ago: number }[]>(INITIAL_HISTORY);
  const [negativeCounts, setNegativeCounts] = React.useState<
    Record<string, number>
  >({});
  const [feedbackVotes, setFeedbackVotes] = React.useState<
    Record<string, 'positive' | 'negative'>
  >({});
  const [lockscreenPrefs, setLockscreenPrefs] =
    React.useState<LockscreenPreferences>(DEFAULT_LOCKSCREEN_PREFS);

  // Live API state
  const [livePayload, setLivePayload] =
    React.useState<ApiSuggestionPayload | null>(null);
  const [liveLoading, setLiveLoading] = React.useState<boolean>(
    isAuthenticated,
  );
  const [liveError, setLiveError] = React.useState<LiveErrorState | null>(null);
  const [reloadTick, setReloadTick] = React.useState<number>(0);
  const [mutatingAction, setMutatingAction] = React.useState<
    'shuffle' | 'history' | 'feedback' | null
  >(null);
  const [eatenDishId, setEatenDishId] = React.useState<string | null>(null);
  const [anchorReadiness, setAnchorReadiness] = React.useState<
    'ready' | 'missing_coords' | 'missing_meals' | null
  >(null);

  const loadedSettingsRef = React.useRef<UserSettingsRecord | undefined>(
    undefined,
  );
  const activeMealRef = React.useRef<Meal>(meal);
  activeMealRef.current = meal;
  const themeDebounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const toast = useToast();

  React.useEffect(() => {
    setMeal(getVietnamMeal());
    setMealInitialized(true);
  }, []);

  React.useEffect(() => {
    setMode(isAuthenticated ? 'live' : 'demo');
    setOnboardingGate(isAuthenticated ? 'checking' : 'ready');
    setLiveLoading(isAuthenticated);
  }, [isAuthenticated]);

  React.useEffect(() => {
    clearLegacyLocalSettings();
    if (mode !== 'live') {
      setOnboardingGate('ready');
      setAnchorReadiness(null);
      return;
    }
    let active = true;
    setOnboardingGate('checking');
    settingsRepository
      .loadAsync()
      .then((saved) => {
        if (!active) return;
        if (!saved.settings.onboardingCompleted) {
          setOnboardingGate('redirecting');
          router.replace('/onboarding');
          return;
        }
        loadedSettingsRef.current = saved.settings;
        setAvoid(saved.settings.avoid);
        setRepeatWindowDays(saved.settings.repeatWindowDays);
        setMinRating(saved.settings.minRating);
        setMealTimes(saved.settings.mealTimes);
        setLeadMinutes(saved.settings.leadMinutes);
        setMealAnchors(saved.mealAnchors);
        if (saved.settings.themePrefs) {
          setLockscreenPrefs(saved.settings.themePrefs);
        }
        const home = saved.anchors.find((a) => a.key === 'home')?.label;
        const work = saved.anchors.find((a) => a.key === 'work')?.label;
        setAnchors({
          home: home || 'Nhà',
          work: work || 'Công ty',
        });
        const hasCoords =
          getAnchorsWithCoords(
            saved.anchors,
            saved.settings.locationConsentGranted,
          ).length > 0;
        setAnchorReadiness(
          hasReadyMealAnchors(saved)
            ? 'ready'
            : hasCoords
              ? 'missing_meals'
              : 'missing_coords',
        );
        setOnboardingGate('ready');
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof SettingsApiError && error.status === 401) {
          setMode('demo');
          setLivePayload(null);
          setLiveError(null);
          setLiveLoading(false);
          setAnchorReadiness(null);
          setOnboardingGate('ready');
          return;
        }
        // Keep defaults and continue loading suggestion on transient settings failure.
        setOnboardingGate('ready');
      });
    return () => {
      active = false;
    };
  }, [mode, router]);

  React.useEffect(() => {
    if (mode !== 'live' || onboardingGate !== 'ready' || !mealInitialized) return;
    const controller = new AbortController();
    let active = true;

    setLiveLoading(true);
    setLiveError(null);
    setEatenDishId(null);

    fetchSuggestion(meal, controller.signal)
      .then((payload) => {
        if (!active) return;
        setLivePayload(payload);
        setLiveError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        if (error instanceof SuggestionApiError) {
          if (error.status === 401) {
            setMode('demo');
            setLivePayload(null);
            setLiveError(null);
            return;
          }
          if (error.status === 409 && error.code === 'anchor_missing') {
            setLivePayload(null);
            setLiveError({
              kind: 'anchor_missing',
              message:
                error.message ||
                'Bạn chưa chọn điểm neo vị trí cho bữa ăn này.',
            });
            return;
          }
          setLivePayload(null);
          setLiveError({
            kind: 'error',
            message: error.message,
          });
          return;
        }
        setLivePayload(null);
        setLiveError({
          kind: 'error',
          message:
            'Không thể tải gợi ý lúc này. Hãy kiểm tra kết nối mạng rồi bấm Thử lại.',
        });
      })
      .finally(() => {
        if (active) setLiveLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [mode, onboardingGate, mealInitialized, meal, reloadTick]);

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
      if (mode !== 'live') return;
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
    [mode],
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

  const demoSelected = pickResult.sel;
  const demoSelectedUiDish = demoSelected
    ? dishById.get(demoSelected.d.id) ?? null
    : null;
  const demoDirections = demoSelectedUiDish
    ? buildMapDirections(demoSelectedUiDish.restaurant)
    : null;
  const demoReasons = React.useMemo(
    () => (demoSelected ? engine.reasonsFor(demoSelected, ctx) : []),
    [engine, demoSelected, ctx],
  );

  const mealInfo = MEAL_META[meal];
  const anchorKey = mealAnchors[meal] ?? mealInfo.anchor;
  const anchorName = anchors[anchorKey];
  const mealTime = mealTimes[meal] || DEFAULT_MEAL_TIMES[meal];
  const notifyTime = computeNotifyTime(mealTime, leadMinutes);

  const liveSuggestion = mode === 'live' ? livePayload?.suggestion ?? null : null;
  const liveWeather = mode === 'live' ? livePayload?.weather ?? null : null;
  const liveWeatherSource =
    liveWeather ? formatWeatherSource(liveWeather, anchorName) : null;
  const liveDetailHref = getSuggestionDetailHref(liveSuggestion);

  const activeHasSuggestion =
    mode === 'live'
      ? onboardingGate === 'ready' &&
        Boolean(liveSuggestion) &&
        !liveLoading &&
        !liveError
      : Boolean(demoSelected && demoSelectedUiDish);

  const activeIsPlaceholder =
    mode === 'live'
      ? Boolean(liveSuggestion?.restaurant.is_placeholder)
      : true;

  const notificationSuggestion = React.useMemo<NotificationSuggestion | null>(
    () => {
      if (mode === 'live') {
        if (!liveSuggestion || liveLoading || liveError) return null;
        const catalogDish = dishById.get(liveSuggestion.dish.id);
        const dir = liveSuggestion.directions ?? liveSuggestion.maps;
        return {
          dishId: liveSuggestion.dish.id,
          dishName: liveSuggestion.dish.name,
          illustration:
            catalogDish?.illustration ??
            dishes[0]?.illustration ??
            FALLBACK_ILLUSTRATION,
          imageUrl: liveSuggestion.dish.imageUrl ?? null,
          isHot: catalogDish ? catalogDish.temp === 'nong' : false,
          isVeg: catalogDish ? catalogDish.veg : false,
          mealLabel: mealInfo.label,
          mealTime,
          restaurantName: liveSuggestion.restaurant.name,
          rating: liveSuggestion.restaurant.rating,
          reviewCount: liveSuggestion.restaurant.reviewCount ?? 0,
          distanceText: formatDistance(liveSuggestion.restaurant.distanceM),
          anchorName,
          shortReason:
            liveSuggestion.reasons[0] ?? 'Phù hợp với cài đặt của bạn',
          googleMapsUrl: dir?.google ?? null,
          appleMapsUrl: dir?.apple ?? null,
          isPlaceholder: liveSuggestion.restaurant.is_placeholder,
        };
      }

      if (!demoSelected || !demoSelectedUiDish) return null;
      const { restaurant } = demoSelectedUiDish;
      return {
        dishId: demoSelectedUiDish.id,
        dishName: demoSelectedUiDish.name,
        illustration: demoSelectedUiDish.illustration,
        imageUrl: null,
        isHot: demoSelectedUiDish.temp === 'nong',
        isVeg: demoSelectedUiDish.veg,
        mealLabel: mealInfo.label,
        mealTime,
        restaurantName: restaurant.name,
        rating: restaurant.rating,
        reviewCount: restaurant.reviewCount ?? 0,
        distanceText: formatDistance(restaurant.distanceM),
        anchorName,
        shortReason: engine.shortReasonFor(demoSelected, ctx),
        googleMapsUrl: demoDirections?.googleMapsUrl ?? null,
        appleMapsUrl: demoDirections?.appleMapsUrl ?? null,
        isPlaceholder: restaurant.is_placeholder,
      };
    },
    [
      mode,
      liveSuggestion,
      liveLoading,
      liveError,
      dishById,
      dishes,
      mealInfo.label,
      mealTime,
      anchorName,
      demoSelected,
      demoSelectedUiDish,
      engine,
      ctx,
      demoDirections,
    ],
  );

  const handleRetryLive = React.useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  const handleShuffle = React.useCallback(async () => {
    if (mode === 'demo') {
      const next = engine.shuffle(ctx, demoSelected?.d.id ?? null, seed);
      setSeed(next.seed);
      return;
    }

    if (mutatingAction) return;
    const requestMeal = meal;
    setMutatingAction('shuffle');
    try {
      const nextPayload = await shuffleSuggestion(requestMeal);
      if (activeMealRef.current !== requestMeal) return;
      setLivePayload(nextPayload);
      setLiveError(null);
      setEatenDishId(null);
    } catch (error: unknown) {
      if (activeMealRef.current !== requestMeal) return;
      if (error instanceof SuggestionApiError) {
        if (error.status === 401) {
          setMode('demo');
          setLivePayload(null);
          toast.show(
            'Phiên đăng nhập đã hết hạn. Đang chuyển sang bản xem thử.',
            'warn',
          );
          return;
        }
        if (error.status === 409 && error.code === 'anchor_missing') {
          setLivePayload(null);
          setLiveError({ kind: 'anchor_missing', message: error.message });
          return;
        }
        toast.show(error.message, 'warn');
      } else {
        toast.show('Không thể đổi món lúc này. Hãy thử lại sau vài giây.', 'warn');
      }
    } finally {
      setMutatingAction(null);
    }
  }, [mode, engine, ctx, demoSelected, seed, mutatingAction, meal, toast]);

  const handleEatSelected = React.useCallback(async () => {
    if (mode === 'demo') {
      if (!demoSelected) return;
      const dish = demoSelected.d;
      setHistory((prev) => [
        { id: dish.id, ago: 0 },
        ...prev.filter((item) => item.id !== dish.id),
      ]);
      toast.show(
        `Đã ghi "${dish.name}". Món này sẽ không lặp lại trong ${repeatWindowDays} ngày tới.`,
        'success',
      );
      return;
    }

    if (!liveSuggestion || mutatingAction) return;
    setMutatingAction('history');
    try {
      await recordEatenDish(liveSuggestion.dish.id);
      setEatenDishId(liveSuggestion.dish.id);
      toast.show(
        `Đã ghi "${liveSuggestion.dish.name}". Món này sẽ không lặp lại trong ${repeatWindowDays} ngày tới.`,
        'success',
      );
    } catch (error: unknown) {
      if (error instanceof SuggestionApiError && error.status === 401) {
        setMode('demo');
        setLivePayload(null);
        toast.show(
          'Phiên đăng nhập đã hết hạn. Đang chuyển sang bản xem thử.',
          'warn',
        );
      } else if (error instanceof SuggestionApiError) {
        toast.show(error.message, 'warn');
      } else {
        toast.show(
          'Không thể ghi nhận món đã chọn lúc này. Hãy thử lại.',
          'warn',
        );
      }
    } finally {
      setMutatingAction(null);
    }
  }, [mode, demoSelected, liveSuggestion, mutatingAction, repeatWindowDays, toast]);

  const handleToggleAvoid = (tag: AvoidTag) => {
    setAvoid((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleFeedback = React.useCallback(
    async (positive: boolean) => {
      if (mode === 'demo') {
        if (!demoSelectedUiDish) return;
        const restaurantName = demoSelectedUiDish.restaurant.name;
        setFeedbackVotes((prev) => ({
          ...prev,
          [restaurantName]: positive ? 'positive' : 'negative',
        }));
        if (positive) {
          toast.show(
            `Cảm ơn bạn đã đánh giá hài lòng quán "${restaurantName}".`,
            'success',
          );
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
        return;
      }

      if (!liveSuggestion || mutatingAction) return;
      const restaurantId = liveSuggestion.restaurant.id;
      const restaurantName = liveSuggestion.restaurant.name;
      setMutatingAction('feedback');
      try {
        const res = await submitRestaurantFeedback(restaurantId, positive);
        setFeedbackVotes((prev) => ({
          ...prev,
          [restaurantId]: positive ? 'positive' : 'negative',
        }));
        if (positive) {
          toast.show(
            `Cảm ơn bạn đã đánh giá hài lòng quán "${restaurantName}".`,
            'success',
          );
        } else if (res.blocked) {
          toast.show(
            `Đã ẩn quán "${restaurantName}" khỏi gợi ý của bạn (${res.negativeCount} lần không hài lòng).`,
            'warn',
          );
          setReloadTick((prev) => prev + 1);
        } else {
          toast.show(
            `Đã ghi nhận góp ý về quán "${restaurantName}". Thêm 1 lần không hài lòng nữa quán sẽ bị ẩn.`,
            'info',
          );
        }
      } catch (error: unknown) {
        if (error instanceof SuggestionApiError && error.status === 401) {
          setMode('demo');
          setLivePayload(null);
          toast.show(
            'Phiên đăng nhập đã hết hạn. Đang chuyển sang bản xem thử.',
            'warn',
          );
        } else if (error instanceof SuggestionApiError) {
          toast.show(error.message, 'warn');
        } else {
          toast.show('Không thể gửi đánh giá quán lúc này. Hãy thử lại.', 'warn');
        }
      } finally {
        setMutatingAction(null);
      }
    },
    [mode, demoSelectedUiDish, negativeCounts, liveSuggestion, mutatingAction, toast],
  );

  const handleResetFilters = () => {
    setAvoid(DEFAULT_AVOIDS);
    setRepeatWindowDays(DEFAULT_REPEAT_WINDOW);
    setMinRating(DEFAULT_MIN_RATING);
    setHistory(INITIAL_HISTORY);
    setNegativeCounts({});
    setFeedbackVotes({});
    toast.show('Đã đặt lại bộ lọc mặc định.', 'info');
  };

  // Unified display values for the suggestion card
  const displayDishName =
    mode === 'live'
      ? liveSuggestion?.dish.name ?? ''
      : demoSelectedUiDish?.name ?? '';
  const displayRestaurantName =
    mode === 'live'
      ? liveSuggestion?.restaurant.name ?? ''
      : demoSelectedUiDish?.restaurant.name ?? '';
  const displayRating =
    mode === 'live'
      ? liveSuggestion?.restaurant.rating ?? 0
      : demoSelectedUiDish?.restaurant.rating ?? 0;
  const displayReviewCount =
    mode === 'live'
      ? liveSuggestion?.restaurant.reviewCount ?? null
      : demoSelectedUiDish?.restaurant.reviewCount ?? 0;
  const displayDistanceM =
    mode === 'live'
      ? liveSuggestion?.restaurant.distanceM ?? null
      : demoSelectedUiDish?.restaurant.distanceM ?? null;
  const displayDirections =
    mode === 'live'
      ? liveSuggestion
        ? (() => {
            const dir = liveSuggestion.directions ?? liveSuggestion.maps;
            return dir
              ? { googleMapsUrl: dir.google, appleMapsUrl: dir.apple }
              : null;
          })()
        : null
      : demoDirections;
  const displayReasons =
    mode === 'live' ? liveSuggestion?.reasons ?? [] : demoReasons;
  const isCurrentDishEaten =
    mode === 'live' &&
    Boolean(liveSuggestion && eatenDishId === liveSuggestion.dish.id);
  const activeRestaurantKey =
    mode === 'live'
      ? liveSuggestion?.restaurant.id ?? null
      : demoSelectedUiDish?.restaurant.name ?? null;
  const currentFeedbackVote = activeRestaurantKey
    ? feedbackVotes[activeRestaurantKey] ?? null
    : null;

  return (
    <div className="min-h-screen px-4 py-5 pb-12">
      <div
        data-testid="mobile-app-shell"
        className="mx-auto flex w-full max-w-[430px] flex-col gap-5"
      >
        {/* Top bar */}
        <header data-testid="home-header" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <svg
                width="36"
                height="36"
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
              <div className="min-w-0">
                <h1 className="font-display text-xl leading-none font-bold text-fg">
                  Angiday
                </h1>
                <p className="mt-0.5 truncate text-[11px] text-muted">
                  Hôm nay ăn gì? Để Angiday chọn giúp bạn.
                </p>
              </div>
            </div>
            <div className="shrink-0">
              <ThemeToggle />
            </div>
          </div>

          <nav
            aria-label="Điều hướng chính"
            className="flex flex-wrap items-center gap-1"
          >
            <Link
              href="/settings"
              prefetch={false}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-surface-2 px-2 py-2 text-[11px] font-semibold whitespace-nowrap text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              Cài đặt
            </Link>
            <Link
              href="/install"
              title="Cài ứng dụng"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-surface-2 px-2 py-2 text-[11px] font-semibold whitespace-nowrap text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Smartphone
                className="h-3.5 w-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              Cài app
            </Link>
            <AuthHeaderControl
              isAuthenticated={mode === 'live'}
              onSignedOut={() => {
                setMode('demo');
                setLivePayload(null);
                setLiveError(null);
                setLiveLoading(false);
                setAnchorReadiness(null);
                setFeedbackVotes({});
                setOnboardingGate('ready');
                toast.show('Đã đăng xuất tài khoản.', 'info');
              }}
              onSignOutError={(msg) => toast.show(msg, 'warn')}
            />
          </nav>
        </header>

        {/* Demo preview banner when unauthenticated or 401 */}
        {mode === 'demo' ? (
          <div
            data-testid="demo-mode-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-surface-2/85 px-4 py-3"
          >
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-fg">
                Bản xem thử, đăng nhập để dùng thật
              </p>
              <p className="text-xs text-muted">
                Bạn đang xem dữ liệu minh họa. Đăng nhập để nhận gợi ý theo vị
                trí, món kiêng và lịch sử ăn của riêng bạn.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-br from-accent to-accent-end px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Đăng nhập ngay
            </Link>
          </div>
        ) : null}

        {/* Reminder card when signed in without complete anchor coordinates or 3 meal mappings */}
        {mode === 'live' &&
        onboardingGate === 'ready' &&
        (anchorReadiness === 'missing_coords' ||
          anchorReadiness === 'missing_meals') ? (
          <div
            role="status"
            data-testid="home-missing-anchor-reminder"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3"
          >
            <div className="space-y-0.5">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                <MapPin
                  className="h-4 w-4 shrink-0 text-warn"
                  aria-hidden="true"
                />
                {anchorReadiness === 'missing_meals'
                  ? 'Chưa chọn đủ điểm neo cho 3 bữa ăn'
                  : 'Chưa có điểm neo vị trí'}
              </p>
              <p className="text-xs leading-relaxed text-muted">
                {anchorReadiness === 'missing_meals'
                  ? 'Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ.'
                  : 'Không có điểm neo sẽ không nhận được gợi ý quán gần bạn và thông báo theo giờ.'}
              </p>
            </div>
            <Link
              href="/settings#anchor-settings"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-warn/50 bg-surface px-3.5 py-2 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {anchorReadiness === 'missing_meals'
                ? 'Chọn điểm neo'
                : 'Thêm điểm neo'}
            </Link>
          </div>
        ) : null}

        {/* Main workspace: single centered mobile column */}
        <main className="flex flex-col gap-6">
          <section
            aria-label="Xem trước thông báo gợi ý món ăn"
          >
            <LockscreenPreview
              preferences={lockscreenPrefs}
              suggestion={notificationSuggestion}
              clockTime={notifyTime}
              onShuffle={
                activeHasSuggestion && !mutatingAction
                  ? () => {
                      void handleShuffle();
                    }
                  : undefined
              }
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
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="context-heading"
                      className="font-display text-sm font-semibold text-fg"
                    >
                      Bối cảnh bữa ăn
                    </h2>
                    {mode === 'live' && liveWeather && !liveWeather.fallback ? (
                      <span
                        data-testid="live-weather-badge"
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg-2 px-3 py-1 text-xs font-medium text-fg"
                      >
                        <CloudSun
                          className="h-3.5 w-3.5 text-accent"
                          aria-hidden="true"
                        />
                        {formatWeatherLabel(liveWeather)}
                      </span>
                    ) : null}
                  </div>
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

                    {mode === 'demo' ? (
                      <>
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
                      </>
                    ) : null}
                  </div>
                </section>

                {/* Current suggestion & reasons */}
                <section
                  aria-labelledby="suggestion-heading"
                  className="space-y-4 border-t border-line pt-5"
                >
                  <h2
                    id="suggestion-heading"
                    className="font-display text-sm font-semibold text-fg"
                  >
                    Vì sao chọn món này
                  </h2>

                  {mode === 'live' && (onboardingGate !== 'ready' || liveLoading) ? (
                    <div
                      role="status"
                      aria-live="polite"
                      data-testid="suggestion-loading"
                      className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface-2/60 px-5 py-10 text-center"
                    >
                      <Loader2
                        className="h-6 w-6 animate-spin text-accent"
                        aria-hidden="true"
                      />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-fg">
                          {onboardingGate === 'redirecting'
                            ? 'Đang chuyển tới trang thiết lập ban đầu...'
                            : `Đang tìm món phù hợp cho ${mealInfo.label.toLowerCase()}...`}
                        </p>
                        <p className="text-xs text-muted">
                          {onboardingGate === 'redirecting'
                            ? 'Hoàn tất 4 bước ngắn để nhận gợi ý phù hợp với bạn.'
                            : 'Đang kiểm tra thời tiết, ngày âm lịch và quán ăn gần điểm neo của bạn.'}
                        </p>
                      </div>
                    </div>
                  ) : mode === 'live' && liveError?.kind === 'anchor_missing' ? (
                    <div data-testid="suggestion-anchor-missing">
                      <EmptyState
                        icon={<MapPin className="h-5 w-5" />}
                        title="Chưa có điểm neo vị trí cho bữa này"
                        description={`${liveError.message} Không có điểm neo sẽ không nhận được gợi ý quán gần bạn và thông báo theo giờ. Hãy bật đồng ý vị trí và chọn điểm neo (Nhà hoặc Công ty) cho ${mealInfo.label.toLowerCase()}.`}
                        action={
                          <div className="flex flex-wrap justify-center gap-2">
                            <Link
                              href="/onboarding"
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-br from-accent to-accent-end px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                              Thiết lập điểm neo
                            </Link>
                            <Link
                              href="/settings"
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-4 py-2 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                              Mở Cài đặt
                            </Link>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={handleRetryLive}
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              Thử lại
                            </Button>
                          </div>
                        }
                      />
                    </div>
                  ) : mode === 'live' && liveError ? (
                    <div role="alert" data-testid="suggestion-error">
                      <EmptyState
                        icon={<AlertCircle className="h-5 w-5" />}
                        title="Không thể tải gợi ý lúc này"
                        description={`${liveError.message} Bạn có thể kiểm tra kết nối mạng rồi bấm nút bên dưới.`}
                        action={
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={handleRetryLive}
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Thử lại
                          </Button>
                        }
                      />
                    </div>
                  ) : activeHasSuggestion && notificationSuggestion ? (
                    <div className="space-y-4">
                      {/* Highlighted current suggestion summary */}
                      <div
                        data-testid="current-suggestion"
                        className="rounded-2xl border border-accent/35 bg-surface-2/70 p-4"
                      >
                        <div className="mb-3 h-36 w-full overflow-hidden rounded-xl border border-line/70">
                          <DishVisual
                            name={notificationSuggestion.dishName}
                            dishId={notificationSuggestion.dishId}
                            illustration={notificationSuggestion.illustration}
                            imageUrl={notificationSuggestion.imageUrl}
                            isHot={notificationSuggestion.isHot}
                            isVeg={notificationSuggestion.isVeg}
                          />
                        </div>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-semibold tracking-wide text-accent uppercase">
                                {mealInfo.label} · {mealTime}
                              </p>
                              {activeIsPlaceholder ? (
                                <span
                                  data-testid="placeholder-badge"
                                  className="inline-flex items-center rounded-full border border-warn/45 bg-warn/10 px-2.5 py-0.5 text-[11px] font-medium text-warn"
                                >
                                  Quán mẫu xem thử
                                </span>
                              ) : null}
                              {isCurrentDishEaten ? (
                                <span
                                  data-testid="dish-eaten-badge"
                                  className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-fg"
                                >
                                  <Check className="h-3 w-3 text-accent" aria-hidden="true" />
                                  Đã ghi nhận hôm nay
                                </span>
                              ) : null}
                            </div>
                            <h3 className="font-display text-xl font-bold text-fg">
                              {displayDishName}
                            </h3>
                            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                              <span className="font-semibold text-fg">
                                {displayRestaurantName}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Star
                                  className="h-3.5 w-3.5 text-warn"
                                  aria-hidden="true"
                                />
                                {displayRating.toFixed(1)}
                                {displayReviewCount !== null
                                  ? ` (${displayReviewCount.toLocaleString('vi-VN')})`
                                  : ''}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin
                                  className="h-3.5 w-3.5 text-accent"
                                  aria-hidden="true"
                                />
                                {displayDistanceM !== null
                                  ? `${formatDistance(displayDistanceM)} từ ${anchorName}`
                                  : `${formatDistance(null)} · ${anchorName}`}
                              </span>
                            </p>
                            {liveWeatherSource ? (
                              <p
                                data-testid="suggestion-weather-source"
                                className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-line/80 bg-surface/80 px-2.5 py-1 text-[11px] font-medium text-muted"
                              >
                                <CloudSun
                                  className="h-3.5 w-3.5 shrink-0 text-accent"
                                  aria-hidden="true"
                                />
                                <span>{liveWeatherSource}</span>
                              </p>
                            ) : null}
                          </div>

                          {displayDirections ? (
                            <div className="flex flex-wrap gap-2">
                              <a
                                href={displayDirections.googleMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-br from-accent to-accent-end px-3.5 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                              >
                                Google Maps
                                <ExternalLink
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </a>
                              <a
                                href={displayDirections.appleMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-fg transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
                              {activeIsPlaceholder
                                ? 'Chưa có bản đồ quán (dữ liệu mẫu)'
                                : 'Quán chưa có tọa độ bản đồ'}
                            </span>
                          )}
                        </div>

                        <div
                          data-testid="suggestion-primary-actions"
                          className="mt-3 flex flex-wrap gap-1.5"
                        >
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            className="flex-1 gap-1.5 px-2.5 whitespace-nowrap"
                            onClick={() => {
                              void handleEatSelected();
                            }}
                            disabled={!activeHasSuggestion || mutatingAction !== null}
                          >
                            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {mutatingAction === 'history'
                              ? 'Đang ghi nhận...'
                              : 'Tôi chọn món này'}
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="flex-1 gap-1.5 px-2.5 whitespace-nowrap"
                            onClick={() => {
                              void handleShuffle();
                            }}
                            disabled={!activeHasSuggestion || mutatingAction !== null}
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 shrink-0 ${mutatingAction === 'shuffle' ? 'animate-spin' : ''}`}
                              aria-hidden="true"
                            />
                            {mutatingAction === 'shuffle'
                              ? 'Đang đổi món...'
                              : 'Đổi món khác'}
                          </Button>
                        </div>

                        {liveDetailHref ? (
                          <div className="mt-3">
                            <Link
                              href={liveDetailHref}
                              data-testid="suggestion-detail-link"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                              Xem chi tiết gợi ý
                              <ExternalLink
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </Link>
                          </div>
                        ) : null}

                        <div
                          className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3"
                          data-testid="restaurant-feedback-bar"
                        >
                          <span className="text-xs text-muted">
                            Quán này có ổn không? (2 lần không hài lòng sẽ tự ẩn
                            riêng cho bạn)
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              aria-pressed={currentFeedbackVote === 'positive'}
                              className={
                                currentFeedbackVote === 'positive'
                                  ? 'border-good bg-good/20 text-fg ring-1 ring-good/60'
                                  : undefined
                              }
                              disabled={mutatingAction !== null}
                              onClick={() => {
                                void handleFeedback(true);
                              }}
                            >
                              <ThumbsUp
                                className={`h-3.5 w-3.5 ${currentFeedbackVote === 'positive' ? 'text-good' : ''}`}
                                aria-hidden="true"
                              />
                              Hài lòng
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              aria-pressed={currentFeedbackVote === 'negative'}
                              className={
                                currentFeedbackVote === 'negative'
                                  ? 'border-bad bg-bad/20 text-fg ring-1 ring-bad/60'
                                  : undefined
                              }
                              disabled={mutatingAction !== null}
                              onClick={() => {
                                void handleFeedback(false);
                              }}
                            >
                              <ThumbsDown
                                className={`h-3.5 w-3.5 ${currentFeedbackVote === 'negative' ? 'text-bad' : ''}`}
                                aria-hidden="true"
                              />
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
                        {displayReasons.map((reason) => (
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
                  ) : mode === 'live' ? (
                    <div data-testid="suggestion-empty">
                      <EmptyState
                        icon={<Filter className="h-5 w-5" />}
                        title="Không còn món phù hợp"
                        description="Hiện chưa có món đáp ứng tất cả điều kiện của bạn cho bữa này (có thể do chu kỳ tránh lặp, danh sách món kiêng, ngưỡng đánh giá sao cao hoặc quán phù hợp đã bị bạn ẩn). Hãy thử chọn bữa khác hoặc nới lỏng bộ lọc trong Cài đặt."
                        action={
                          <div className="flex flex-wrap justify-center gap-2">
                            <Link
                              href="/settings"
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-br from-accent to-accent-end px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            >
                              <SlidersHorizontal
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Điều chỉnh trong Cài đặt
                            </Link>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={handleRetryLive}
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              Thử tải lại
                            </Button>
                          </div>
                        }
                      />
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

                {/* Candidate ranking (demo simulator transparency table) */}
                {mode === 'demo' ? (
                  <div className="border-t border-line pt-5">
                    <CandidateRanking
                      mealLabel={mealInfo.label}
                      candidates={pickResult.all}
                      selectedDishId={demoSelected?.d.id ?? null}
                    />
                  </div>
                ) : null}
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
                {mode === 'live' ? (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <h2 className="font-display text-sm font-semibold text-fg">
                        Bộ lọc đang áp dụng cho tài khoản của bạn
                      </h2>
                      <p className="text-xs text-muted">
                        Gợi ý thật từ máy chủ sử dụng cấu hình bạn đã lưu trong
                        trang Cài đặt.
                      </p>
                    </div>
                    <dl className="grid grid-cols-1 gap-3">
                      <div className="rounded-xl border border-line bg-bg-2 p-3">
                        <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                          Tránh lặp món
                        </dt>
                        <dd className="mt-1 text-sm font-semibold text-fg">
                          {repeatWindowDays} ngày
                        </dd>
                      </div>
                      <div className="rounded-xl border border-line bg-bg-2 p-3">
                        <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                          Ngưỡng đánh giá
                        </dt>
                        <dd className="mt-1 text-sm font-semibold text-fg">
                          Từ {minRating.toFixed(1)} ★
                        </dd>
                      </div>
                      <div className="rounded-xl border border-line bg-bg-2 p-3">
                        <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                          Món cần kiêng
                        </dt>
                        <dd className="mt-1 text-sm font-semibold text-fg">
                          {avoid.length > 0
                            ? avoid.map((tag) => AVOID_LABELS[tag]).join(', ')
                            : 'Không kiêng'}
                        </dd>
                      </div>
                    </dl>
                    <div className="flex justify-end border-t border-line pt-4">
                      <Link
                        href="/settings"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-br from-accent to-accent-end px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <SlidersHorizontal
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        Chỉnh sửa trong Cài đặt
                      </Link>
                    </div>
                  </div>
                ) : (
                  <>
                    <section className="space-y-2.5">
                      <h2 className="font-display text-sm font-semibold text-fg">
                        Tránh lặp món
                      </h2>
                      <SegmentedControl
                        ariaLabel="Chu kỳ tránh lặp món"
                        options={WINDOW_OPTIONS}
                        value={String(repeatWindowDays) as '7' | '30'}
                        onChange={(v) =>
                          setRepeatWindowDays(v === '30' ? 30 : 7)
                        }
                      />
                      <p className="text-xs text-muted">
                        Các món đã ăn trong {repeatWindowDays} ngày qua sẽ tạm ẩn
                        khỏi danh sách gợi ý.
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
                  </>
                )}
              </TabsContent>
            </Tabs>
          </Card>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
          <span>Angiday · Gợi ý món ăn TP.HCM</span>
          <nav
            aria-label="Liên kết chân trang"
            className="flex flex-wrap gap-2"
          >
            <Link
              href="/welcome"
              className="inline-flex min-h-[44px] items-center rounded-lg px-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Giới thiệu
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
