import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SuggestionDetail } from '../../../components/suggestion/suggestion-detail';
import { createUserClient } from '../../../lib/server/server-client';

export const dynamic = 'force-dynamic';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MEAL_LABELS: Record<string, string> = {
  sang: 'Bữa sáng',
  trua: 'Bữa trưa',
  toi: 'Bữa tối',
};

interface DishJoin {
  name: string;
}

interface RestaurantJoin {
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

export default async function SuggestionDeepLinkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!UUID_RE.test(id)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="font-display text-xl font-bold text-fg">
          Không tìm thấy gợi ý
        </h1>
        <p className="text-sm text-muted">
          Liên kết gợi ý không hợp lệ hoặc đã hết hạn.
        </p>
        <Link
          href="/"
          className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink"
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
      'id, meal, local_date, dishes(name), restaurants(name, area, rating, review_count, lat, lng, is_placeholder)',
    )
    .eq('id', id)
    .maybeSingle();

  if (!suggestion) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="font-display text-xl font-bold text-fg">
          Không tìm thấy gợi ý
        </h1>
        <p className="text-sm text-muted">
          Gợi ý này không tồn tại hoặc không thuộc tài khoản hiện tại.
        </p>
        <Link
          href="/"
          className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-ink"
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
  const hasCoords =
    rest !== null &&
    !rest.is_placeholder &&
    rest.lat !== null &&
    rest.lng !== null;

  return (
    <SuggestionDetail
      suggestionId={suggestion.id}
      mealLabel={MEAL_LABELS[suggestion.meal] ?? 'Gợi ý bữa ăn'}
      localDate={suggestion.local_date ?? ''}
      dishName={dish?.name ?? 'Gợi ý hôm nay'}
      restaurant={
        rest
          ? {
              name: rest.name,
              area: rest.area,
              rating: Number(rest.rating),
              reviewCount: rest.review_count,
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
