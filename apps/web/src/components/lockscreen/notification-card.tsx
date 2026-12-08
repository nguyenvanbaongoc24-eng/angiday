'use client';

import { RefreshCw, Star, Utensils } from 'lucide-react';
import * as React from 'react';
import type {
  LockscreenThemeTokens,
  NotificationLayout,
} from '../../theme/lockscreen';
import { DishVisual } from '../home/dish-visual';
import { cn } from '../ui/cn';
import type { DishIllustrationData } from './dish-art';

export interface NotificationSuggestion {
  dishId?: string;
  dishName: string;
  illustration: DishIllustrationData;
  imageUrl?: string | null;
  isHot?: boolean;
  isVeg?: boolean;
  mealLabel: string;
  mealTime: string;
  restaurantName: string;
  rating: number;
  reviewCount: number;
  distanceText: string;
  anchorName: string;
  shortReason: string;
  googleMapsUrl: string | null;
  appleMapsUrl: string | null;
  isPlaceholder?: boolean;
}

export interface NotificationCardProps {
  suggestion: NotificationSuggestion | null;
  theme: LockscreenThemeTokens;
  layout: NotificationLayout;
  blurPx: number;
  radiusPx: number;
  onShuffle?: () => void;
  className?: string;
}

export function NotificationCard({
  suggestion,
  theme,
  layout,
  blurPx,
  radiusPx,
  onShuffle,
  className,
}: NotificationCardProps) {
  const innerRadius = Math.max(6, radiusPx - 8);
  const buttonRadius = Math.max(6, radiusPx - 10);

  const cardStyle: React.CSSProperties = {
    background: theme.cardBg,
    borderColor: theme.cardBorder,
    borderRadius: `${radiusPx}px`,
    backdropFilter: `blur(${blurPx}px) saturate(1.4)`,
    WebkitBackdropFilter: `blur(${blurPx}px) saturate(1.4)`,
    color: theme.fg,
  };

  if (!suggestion) {
    return (
      <article
        aria-label="Thông báo gợi ý món ăn"
        style={cardStyle}
        className={cn(
          'overflow-hidden border shadow-[0_14px_40px_-12px_rgba(0,0,0,0.45)]',
          className,
        )}
      >
        <div
          className="flex items-center gap-1.5 px-3 pt-2.5 text-[11px] font-semibold tracking-[0.04em]"
          style={{ color: theme.muted }}
        >
          <span
            className="grid h-[18px] w-[18px] place-items-center rounded-md bg-gradient-to-br from-cyan-400 to-violet-500 text-white"
            aria-hidden="true"
          >
            <Utensils className="h-2.5 w-2.5" />
          </span>
          <span>ANGIDAY</span>
        </div>
        <p
          className="px-4 py-5 text-center text-[13px] leading-relaxed"
          style={{ color: theme.muted }}
        >
          Không còn món phù hợp với bộ lọc hiện tại. Hãy nới ngưỡng sao hoặc bớt
          món kiêng trong phần Cài đặt.
        </p>
      </article>
    );
  }

  const isCompact = layout === 'compact';

  return (
    <article
      aria-label="Thông báo gợi ý món ăn"
      style={cardStyle}
      className={cn(
        'overflow-hidden border shadow-[0_14px_40px_-12px_rgba(0,0,0,0.45)] transition-all duration-200 motion-reduce:transition-none',
        className,
      )}
    >
      <div
        className="flex items-center gap-1.5 px-3 pt-2.5 text-[11px] font-semibold tracking-[0.04em]"
        style={{ color: theme.muted }}
      >
        <span
          className="grid h-[18px] w-[18px] place-items-center rounded-md bg-gradient-to-br from-cyan-400 to-violet-500 text-white"
          aria-hidden="true"
        >
          <Utensils className="h-2.5 w-2.5" />
        </span>
        <span>ANGIDAY</span>
        <span className="ml-auto font-medium">bây giờ</span>
      </div>

      <div
        className={cn(
          isCompact
            ? 'flex items-start gap-2.5 px-2.5 pt-2.5 pb-2'
            : 'flex flex-col',
        )}
      >
        <div
          className={cn(
            'relative overflow-hidden',
            isCompact
              ? 'h-[76px] w-[76px] shrink-0'
              : 'mx-2.5 mt-2 h-[118px]',
          )}
          style={{ borderRadius: `${innerRadius}px` }}
        >
          <DishVisual
            name={suggestion.dishName}
            dishId={suggestion.dishId}
            illustration={suggestion.illustration}
            imageUrl={suggestion.imageUrl}
            isHot={suggestion.isHot}
            isVeg={suggestion.isVeg}
            compact={isCompact}
          />
          {!isCompact ? (
            <span
              className="absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10.5px] font-semibold backdrop-blur-sm"
              style={{ background: theme.badgeBg, color: theme.badgeFg }}
            >
              {suggestion.mealLabel} · {suggestion.mealTime}
            </span>
          ) : null}
        </div>

        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col gap-1.5',
            isCompact ? 'py-0.5 pr-0.5' : 'px-3 pt-2.5 pb-2.5',
          )}
        >
          <div className="font-display text-[17px] font-bold leading-tight">
            {suggestion.dishName}
          </div>
          <div
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs"
            style={{ color: theme.muted }}
          >
            <strong className="font-semibold" style={{ color: theme.fg }}>
              {suggestion.restaurantName}
            </strong>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
              {suggestion.rating.toFixed(1)} (
              {suggestion.reviewCount.toLocaleString('vi-VN')})
            </span>
            <span>
              {suggestion.distanceText} từ {suggestion.anchorName}
            </span>
          </div>
          <div
            className="w-fit max-w-full rounded-lg px-2.5 py-1 text-[11.5px] font-medium"
            style={{ background: theme.chipBg, color: theme.chipFg }}
          >
            {suggestion.shortReason}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 px-3 pb-3 pt-1">
        {suggestion.googleMapsUrl && suggestion.appleMapsUrl ? (
          <>
            <a
              href={suggestion.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                background: theme.btnBg,
                color: theme.btnFg,
                borderRadius: `${buttonRadius}px`,
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center px-2 py-2 text-center text-xs font-bold no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Google Maps
            </a>
            <a
              href={suggestion.appleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                background: theme.btn2Bg,
                color: theme.btn2Fg,
                borderRadius: `${buttonRadius}px`,
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center px-2 py-2 text-center text-xs font-bold no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Apple Maps
            </a>
          </>
        ) : (
          <span
            style={{
              background: theme.btn2Bg,
              color: theme.muted,
              borderRadius: `${buttonRadius}px`,
            }}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center px-2.5 py-2 text-center text-[11px] font-medium"
          >
            {suggestion.isPlaceholder
              ? 'Chưa có bản đồ quán (dữ liệu mẫu)'
              : 'Quán chưa có tọa độ bản đồ'}
          </span>
        )}
        {onShuffle ? (
          <button
            type="button"
            onClick={onShuffle}
            aria-label="Đổi món khác"
            style={{
              background: theme.btn2Bg,
              color: theme.btn2Fg,
              borderRadius: `${buttonRadius}px`,
            }}
            className="inline-flex min-h-[44px] w-11 shrink-0 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </article>
  );
}
