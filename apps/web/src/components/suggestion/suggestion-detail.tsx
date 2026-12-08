'use client';

import {
  ArrowLeft,
  CloudSun,
  ExternalLink,
  MapPin,
  MapPinOff,
  Navigation,
  Star,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { formatDistance } from '../home/real-engine';
import {
  SuggestionApiError,
  submitRestaurantFeedback,
} from '../home/suggestion-client';
import { DishArt, type DishIllustrationData } from '../lockscreen/dish-art';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ThemeToggle,
  Toast,
  useToast,
} from '../ui';

const FALLBACK_ILLUSTRATION: DishIllustrationData = {
  kind: 'bowl',
  palette: ['#f97316', '#fbbf24', '#ffffff', '#fde68a', '#b45309'],
};

export interface SuggestionDetailProps {
  suggestionId: string;
  mealLabel: string;
  localDate: string;
  dishName: string;
  dishIllustration?: DishIllustrationData;
  dishIsHot?: boolean;
  weatherLabel?: string | null;
  anchorName?: string | null;
  reasons?: string[];
  restaurant: {
    id: string;
    name: string;
    area: string;
    rating: number;
    reviewCount: number | null;
    distanceM: number | null;
    isPlaceholder: boolean;
    googleMapsUrl: string | null;
    appleMapsUrl: string | null;
  } | null;
}

export function SuggestionDetail({
  suggestionId,
  mealLabel,
  localDate,
  dishName,
  dishIllustration = FALLBACK_ILLUSTRATION,
  dishIsHot = false,
  weatherLabel = null,
  anchorName = null,
  reasons = [],
  restaurant,
}: SuggestionDetailProps) {
  const recordedDirections = React.useRef(false);
  const [submittingFeedback, setSubmittingFeedback] = React.useState(false);
  const [feedbackVote, setFeedbackVote] = React.useState<
    'positive' | 'negative' | null
  >(null);
  const toast = useToast();

  const trackDirectionsClick = () => {
    if (recordedDirections.current) return;
    recordedDirections.current = true;
    void fetch('/api/suggestion/event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        suggestionId,
        event: 'directions_clicked',
      }),
      keepalive: true,
    }).catch(() => {
      // Non-blocking metric; never interfere with opening maps.
    });
  };

  const handleFeedback = async (positive: boolean) => {
    if (!restaurant || submittingFeedback) return;
    setSubmittingFeedback(true);
    try {
      const res = await submitRestaurantFeedback(restaurant.id, positive);
      setFeedbackVote(positive ? 'positive' : 'negative');
      if (positive) {
        toast.show(
          `Cảm ơn bạn đã đánh giá hài lòng quán "${restaurant.name}".`,
          'success',
        );
      } else if (res.blocked) {
        toast.show(
          `Đã ẩn quán "${restaurant.name}" khỏi gợi ý của bạn (${res.negativeCount} lần không hài lòng).`,
          'warn',
        );
      } else {
        toast.show(
          `Đã ghi nhận góp ý về quán "${restaurant.name}". Thêm 1 lần không hài lòng nữa quán sẽ bị ẩn.`,
          'info',
        );
      }
    } catch (error: unknown) {
      if (error instanceof SuggestionApiError) {
        toast.show(error.message, 'warn');
      } else {
        toast.show('Không thể gửi đánh giá quán lúc này. Hãy thử lại.', 'warn');
      }
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <div className="min-h-screen px-4 py-6 pb-14">
      <div className="mx-auto flex w-full max-w-[430px] flex-col gap-5">
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Trang chủ
          </Link>
          <ThemeToggle />
        </header>

        <main>
          <Card className="overflow-hidden" data-testid="suggestion-detail-card">
            <div className="h-40 w-full overflow-hidden border-b border-line">
              <DishArt
                name={dishName}
                illustration={dishIllustration}
                isHot={dishIsHot}
              />
            </div>

            <CardHeader className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold tracking-wide text-accent uppercase">
                  {mealLabel}
                  {localDate ? ` · ${localDate}` : ''}
                </p>
                {restaurant?.isPlaceholder ? (
                  <span
                    data-testid="detail-placeholder-badge"
                    className="inline-flex items-center rounded-full border border-warn/45 bg-warn/10 px-2.5 py-0.5 text-[11px] font-medium text-warn"
                  >
                    Quán mẫu xem thử
                  </span>
                ) : null}
                {weatherLabel ? (
                  <span
                    data-testid="detail-weather-badge"
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-bg-2 px-2.5 py-0.5 text-[11px] font-medium text-fg"
                  >
                    <CloudSun
                      className="h-3 w-3 text-accent"
                      aria-hidden="true"
                    />
                    {weatherLabel}
                  </span>
                ) : null}
              </div>
              <CardTitle className="font-display text-2xl font-bold text-fg">
                {dishName}
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-4">
              {restaurant ? (
                <div className="space-y-3 rounded-xl border border-line bg-surface-2/60 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="font-semibold text-fg">
                        {restaurant.isPlaceholder
                          ? `Quán minh họa: ${restaurant.name}`
                          : restaurant.name}
                      </p>
                      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          <MapPin
                            className="h-3.5 w-3.5 shrink-0 text-accent"
                            aria-hidden="true"
                          />
                          {restaurant.area}
                        </span>
                        <span>
                          {restaurant.distanceM !== null
                            ? anchorName
                              ? `${formatDistance(restaurant.distanceM)} từ ${anchorName}`
                              : formatDistance(restaurant.distanceM)
                            : restaurant.isPlaceholder
                              ? 'Quán mẫu, chưa có bản đồ'
                              : 'Chưa có tọa độ bản đồ'}
                        </span>
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-fg">
                      <Star
                        className="h-3.5 w-3.5 text-warn"
                        aria-hidden="true"
                      />
                      {restaurant.rating.toFixed(1)}
                      {restaurant.reviewCount !== null
                        ? ` (${restaurant.reviewCount.toLocaleString('vi-VN')})`
                        : ''}
                    </span>
                  </div>

                  {restaurant.googleMapsUrl && restaurant.appleMapsUrl ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={restaurant.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={trackDirectionsClick}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent to-accent-end px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <Navigation className="h-4 w-4" aria-hidden="true" />
                        Google Maps
                        <ExternalLink
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </a>
                      <a
                        href={restaurant.appleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={trackDirectionsClick}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-fg transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        Apple Maps
                        <ExternalLink
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </a>
                    </div>
                  ) : (
                    <p
                      data-testid="detail-location-unverified"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted"
                    >
                      <MapPinOff
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      {restaurant.isPlaceholder
                        ? 'Quán mẫu, chưa có bản đồ'
                        : 'Quán chưa có tọa độ bản đồ'}
                    </p>
                  )}

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3"
                    data-testid="detail-feedback-bar"
                  >
                    <span className="text-xs text-muted">
                      Quán này có ổn không? (2 lần không hài lòng sẽ tự ẩn riêng
                      cho bạn)
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-pressed={feedbackVote === 'positive'}
                        className={
                          feedbackVote === 'positive'
                            ? 'border-good bg-good/20 text-fg ring-1 ring-good/60'
                            : undefined
                        }
                        disabled={submittingFeedback}
                        onClick={() => {
                          void handleFeedback(true);
                        }}
                      >
                        <ThumbsUp
                          className={`h-3.5 w-3.5 ${feedbackVote === 'positive' ? 'text-good' : ''}`}
                          aria-hidden="true"
                        />
                        Hài lòng
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-pressed={feedbackVote === 'negative'}
                        className={
                          feedbackVote === 'negative'
                            ? 'border-bad bg-bad/20 text-fg ring-1 ring-bad/60'
                            : undefined
                        }
                        disabled={submittingFeedback}
                        onClick={() => {
                          void handleFeedback(false);
                        }}
                      >
                        <ThumbsDown
                          className={`h-3.5 w-3.5 ${feedbackVote === 'negative' ? 'text-bad' : ''}`}
                          aria-hidden="true"
                        />
                        Không hài lòng
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}

              {reasons.length > 0 ? (
                <section
                  aria-labelledby="detail-reasons-heading"
                  className="space-y-2"
                >
                  <h2
                    id="detail-reasons-heading"
                    className="font-display text-sm font-semibold text-fg"
                  >
                    Vì sao chọn món này
                  </h2>
                  <ul
                    aria-label="Lý do gợi ý món ăn"
                    className="divide-y divide-dashed divide-line rounded-xl border border-line bg-surface-2/40 px-3"
                  >
                    {reasons.map((reason) => (
                      <li
                        key={reason}
                        className="flex items-start gap-2.5 py-2.5 text-xs leading-relaxed text-fg"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent"
                        />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <Link
                href="/"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-fg transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Xem thêm gợi ý ở trang chủ
              </Link>
            </CardContent>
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
