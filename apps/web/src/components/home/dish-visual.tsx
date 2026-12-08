'use client';

import * as React from 'react';
import { DishArt, type DishIllustrationData } from '../lockscreen/dish-art';
import { cn } from '../ui/cn';

const LOCAL_DISH_IMAGE_RE = /^\/dishes\/[A-Za-z0-9._/-]+$/;
const SUPABASE_STORAGE_IMAGE_RE =
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[A-Za-z0-9._/%-]+$/;

/**
 * Only allow owner-supplied local assets (`/dishes/...`) or free Supabase Storage
 * public bucket objects. Rejects arbitrary external web hotlinks and path traversal.
 */
export function sanitizeDishImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) return null;
  if (LOCAL_DISH_IMAGE_RE.test(trimmed)) return trimmed;
  if (SUPABASE_STORAGE_IMAGE_RE.test(trimmed)) return trimmed;
  return null;
}

export function getDishEmoji(
  dishId: string | undefined,
  kind: 'bowl' | 'plate',
  isVeg?: boolean,
): string {
  const id = (dishId ?? '').toLowerCase();
  if (isVeg || id.includes('chay') || id.includes('nam')) return '🥗';
  if (id.includes('banhmi') || id.includes('banhxeo') || id.includes('banhcuon')) {
    return '🥖';
  }
  if (id.includes('com') || id.includes('xoi')) return '🍛';
  if (id.includes('lau') || id.includes('chao')) return '🍲';
  if (kind === 'plate') return '🍽️';
  return '🍜';
}

export interface DishVisualProps {
  name: string;
  dishId?: string;
  illustration: DishIllustrationData;
  imageUrl?: string | null;
  isHot?: boolean;
  isVeg?: boolean;
  compact?: boolean;
  className?: string;
}

export function DishVisual({
  name,
  dishId,
  illustration,
  imageUrl,
  isHot = false,
  isVeg = false,
  compact = false,
  className,
}: DishVisualProps) {
  const safeUrl = sanitizeDishImageUrl(imageUrl);
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  const showPhoto = Boolean(safeUrl && failedUrl !== safeUrl);
  const emoji = getDishEmoji(dishId, illustration.kind, isVeg);

  if (showPhoto && safeUrl) {
    return (
      <div
        data-testid="dish-visual-photo"
        className={cn('relative h-full w-full overflow-hidden bg-surface-2', className)}
      >
        <img
          src={safeUrl}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(safeUrl)}
          className="block h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      data-testid="dish-visual-placeholder"
      className={cn('relative h-full w-full overflow-hidden', className)}
    >
      <DishArt name={name} illustration={illustration} isHot={isHot} />
      {!compact ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/35 text-base shadow-sm backdrop-blur-sm"
        >
          {emoji}
        </span>
      ) : null}
    </div>
  );
}
