import {
  DEFAULT_MIN_REVIEWS,
  evaluate,
  getLunarDay,
  reasonsFor,
  type AvoidTag,
  type Context,
  type DishTemperature,
  type Meal,
} from '@angiday/engine';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { DishIllustrationData } from '../../../components/lockscreen/dish-art';
import { SuggestionDetail } from '../../../components/suggestion/suggestion-detail';
import { createUserClient } from '../../../lib/server/server-client';
import { weatherService } from '../../../lib/server/weather';

export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MEAL_LABELS: Record<string, string> = {
  sang: 'Bữa sáng',
  trua: 'Bữa trưa',
  toi: 'Bữa tối',
};

const FALLBACK_ILLUSTRATION: DishIllustrationData = {
  kind: 'bowl',
  palette: ['#f97316', '#fbbf24', '#ffffff', '#fde68a', '#b45309'],
};

interface DishJoin {
  id: string;
  name: string;
  temp: DishTemperature;
  is_veg: boolean;
  avoid_tags: AvoidTag[];
  illustration: { kind?: string; palette?: string[] } | null;
}

interface RestaurantJoin {
  id: string;
  name: string;
  area: string;
  rating: number;
  review_count: number | null;
  lat: number | null;
  lng: number | null;
  is_placeholder: boolean;
}

function firstJoin<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function normalizeIllustration(
  raw: { kind?: string; palette?: string[] } | null | undefined,
): DishIllustrationData {
  if (!raw || !Array.isArray(raw.palette) || raw.palette.length < 5) {
    return FALLBACK_ILLUSTRATION;
  }
  return {
    kind: raw.kind === 'plate' ? 'plate' : 'bowl',
    palette: [
      String(raw.palette[0]),
      String(raw.palette[1]),
      String(raw.palette[2]),
      String(raw.palette[3]),
      String(raw.palette[4]),
    ],
  };
}

function computeDistanceM(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) *
      Math.cos(lat2 * toRad) *
      Math.sin(dLng / 2) ** 2;
  return Math.round(12_742_000 * Math.asin(Math.sqrt(Math.min(1, a))));
}

function formatWeatherBadge(
  category: 'mua' | 'nong' | 'mat',
  temperature: number | null,
): string {
  const label =
    category === 'mua' ? 'Mưa' : category === 'nong' ? 'Nắng' : 'Dịu mát';
  return temperature === null ? label : `${label} · ${Math.round(temperature)}°C`;
}

export default async function SuggestionDeepLinkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!UUID_RE.test(id)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-[430px] flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="font-display text-xl font-bold text-fg">
          Không tìm thấy gợi ý
        </h1>
        <p className="text-sm text-muted">
          Liên kết gợi ý không hợp lệ hoặc đã hết hạn.
        </p>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink"
        >
          Về trang chủ
        </Link>
      </main>
    );
  }

  let client;
  try {
    client = await createUserClient();
  } catch {
    redirect(`/login?next=${encodeURIComponent(`/s/${id}`)}`);
  }

  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) {
    redirect(`/login?next=${encodeURIComponent(`/s/${id}`)}`);
  }

  const { data: suggestion } = await client
    .from('suggestions')
    .select(
      'id, meal, local_date, dishes(id, name, temp, is_veg, avoid_tags, illustration), restaurants(id, name, area, rating, review_count, lat, lng, is_placeholder)',
    )
    .eq('id', id)
    .maybeSingle();

  if (!suggestion) {
    return (
      <main className="mx-auto flex min-h-screen max-w-[430px] flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="font-display text-xl font-bold text-fg">
          Không tìm thấy gợi ý
        </h1>
        <p className="text-sm text-muted">
          Gợi ý này không tồn tại hoặc không thuộc tài khoản hiện tại.
        </p>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink"
        >
          Về trang chủ
        </Link>
      </main>
    );
  }

  // Record opened_at timestamp (idempotent first-touch, scoped to auth.uid() in Postgres).
  await client.rpc('record_suggestion_metric', {
    p_suggestion_id: id,
    p_event: 'opened',
  });

  const dish = firstJoin(suggestion.dishes as DishJoin | DishJoin[] | null);
  const rest = firstJoin(
    suggestion.restaurants as RestaurantJoin | RestaurantJoin[] | null,
  );
  const meal: Meal =
    suggestion.meal === 'sang' || suggestion.meal === 'toi'
      ? suggestion.meal
      : 'trua';

  // Fetch optional user context (settings + meal anchor) to build weather/lunar/distance reasons.
  const [settingsRes, mappingRes] = await Promise.all([
    client
      .from('user_settings')
      .select(
        'avoid_tags, repeat_window, min_rating, min_reviews, location_consent_granted',
      )
      .eq('user_id', userData.user.id)
      .maybeSingle(),
    client
      .from('meal_anchors')
      .select('anchor_id')
      .eq('user_id', userData.user.id)
      .eq('meal', meal)
      .maybeSingle(),
  ]);

  let anchor: { name: string; lat: number; lng: number } | null = null;
  if (
    settingsRes.data?.location_consent_granted &&
    mappingRes.data?.anchor_id
  ) {
    const anchorRes = await client
      .from('anchors')
      .select('name, lat, lng')
      .eq('user_id', userData.user.id)
      .eq('id', mappingRes.data.anchor_id)
      .maybeSingle();
    if (
      anchorRes.data &&
      anchorRes.data.lat !== null &&
      anchorRes.data.lng !== null
    ) {
      anchor = {
        name: anchorRes.data.name,
        lat: Number(anchorRes.data.lat),
        lng: Number(anchorRes.data.lng),
      };
    }
  }

  const forecast = anchor
    ? await weatherService.get(anchor.lat, anchor.lng)
    : { weather: 'mat' as const, temperature: null, fallback: true };
  const lunarDay = getLunarDay(
    suggestion.local_date
      ? new Date(`${suggestion.local_date}T12:00:00+07:00`)
      : new Date(),
  );
  const lunar =
    lunarDay.day === 1 ? 'mung1' : lunarDay.day === 15 ? 'ram' : 'thuong';

  const hasCoords =
    rest !== null &&
    !rest.is_placeholder &&
    rest.lat !== null &&
    rest.lng !== null;
  const distanceM =
    hasCoords && anchor && rest.lat !== null && rest.lng !== null
      ? computeDistanceM(anchor.lat, anchor.lng, Number(rest.lat), Number(rest.lng))
      : null;

  let reasons: string[] = [];
  if (dish && rest) {
    const ctx: Context = {
      dishes: [
        {
          id: dish.id,
          name: dish.name,
          meals: [meal],
          temp: dish.temp ?? 'tt',
          veg: Boolean(dish.is_veg),
          avoid: Array.isArray(dish.avoid_tags) ? dish.avoid_tags : [],
          restaurant: {
            id: rest.id,
            name: rest.name,
            rating: Number(rest.rating),
            reviewCount: rest.review_count,
            distanceM,
          },
        },
      ],
      meal,
      weather: forecast.weather,
      temperatureC: forecast.temperature,
      lunar,
      settings: {
        avoid: Array.isArray(settingsRes.data?.avoid_tags)
          ? (settingsRes.data.avoid_tags as AvoidTag[])
          : [],
        window: settingsRes.data?.repeat_window === 30 ? 30 : 7,
        minRating: Number(settingsRes.data?.min_rating ?? 4.0),
        minReviews: Number(
          settingsRes.data?.min_reviews ?? DEFAULT_MIN_REVIEWS,
        ),
      },
      history: [],
      anchors: {
        home: anchor?.name ?? 'Nhà',
        work: anchor?.name ?? 'Công ty',
      },
    };
    const evaluated = evaluate(ctx)[0];
    if (evaluated) {
      reasons = reasonsFor(evaluated, ctx);
    }
  }

  return (
    <SuggestionDetail
      suggestionId={suggestion.id}
      mealLabel={MEAL_LABELS[suggestion.meal] ?? 'Gợi ý bữa ăn'}
      localDate={suggestion.local_date ?? ''}
      dishName={dish?.name ?? 'Gợi ý hôm nay'}
      dishIllustration={normalizeIllustration(dish?.illustration)}
      dishIsHot={dish?.temp === 'nong'}
      weatherLabel={
        forecast.fallback
          ? null
          : formatWeatherBadge(forecast.weather, forecast.temperature)
      }
      anchorName={anchor?.name ?? null}
      reasons={reasons}
      restaurant={
        rest
          ? {
              id: rest.id,
              name: rest.name,
              area: rest.area,
              rating: Number(rest.rating),
              reviewCount: rest.review_count,
              distanceM,
              isPlaceholder: rest.is_placeholder,
              googleMapsUrl: hasCoords
                ? `https://www.google.com/maps/dir/?api=1&destination=${rest.lat},${rest.lng}`
                : null,
              appleMapsUrl: hasCoords
                ? `https://maps.apple.com/?daddr=${rest.lat},${rest.lng}`
                : null,
            }
          : null
      }
    />
  );
}
