'use client';

import { ArrowLeft, ExternalLink, MapPin, Navigation, Star } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, ThemeToggle } from '../ui';

export interface SuggestionDetailProps {
  suggestionId: string;
  mealLabel: string;
  localDate: string;
  dishName: string;
  restaurant: {
    name: string;
    area: string;
    rating: number;
    reviewCount: number | null;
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
  restaurant,
}: SuggestionDetailProps) {
  const recordedDirections = React.useRef(false);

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

  return (
    <div className="min-h-screen px-4 py-6 pb-14 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-md flex-col gap-6">
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Trang chủ
          </Link>
          <ThemeToggle />
        </header>

        <main>
          <Card>
            <CardHeader className="space-y-1.5">
              <p className="text-xs font-medium text-accent">
                {mealLabel} · {localDate}
              </p>
              <CardTitle className="font-display text-2xl font-bold text-fg">
                {dishName}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {restaurant ? (
                <div className="space-y-3 rounded-xl border border-line bg-surface-2/60 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-fg">
                        {restaurant.isPlaceholder
                          ? `Quán minh họa: ${restaurant.name}`
                          : restaurant.name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {restaurant.area}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-fg">
                      <Star className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      {restaurant.rating.toFixed(1)}
                    </span>
                  </div>

                  {restaurant.googleMapsUrl && restaurant.appleMapsUrl ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={restaurant.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={trackDirectionsClick}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-accent to-accent-end px-4 py-2.5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <Navigation className="h-4 w-4" aria-hidden="true" />
                        Google Maps
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <a
                        href={restaurant.appleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={trackDirectionsClick}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-fg transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        Apple Maps
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  ) : (
                    <p className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-muted">
                      {restaurant.isPlaceholder
                        ? 'Chưa có bản đồ quán (dữ liệu mẫu)'
                        : 'Quán chưa có tọa độ bản đồ'}
                    </p>
                  )}
                </div>
              ) : null}

              <Link
                href="/"
                className="inline-flex min-h-[42px] w-full items-center justify-center rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-fg transition-colors hover:bg-surface-2"
              >
                Xem thêm gợi ý ở trang chủ
              </Link>
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}
