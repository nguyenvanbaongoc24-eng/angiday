'use client';

import * as React from 'react';
import { DishArt, type DishIllustrationData } from '../lockscreen/dish-art';
import { cn } from '../ui/cn';

const LOCAL_DISH_IMAGE_RE =
  /^\/dishes\/[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/;
const SUPABASE_STORAGE_IMAGE_RE =
  /^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.supabase\.co\/storage\/v1\/object\/public\/[A-Za-z0-9._-]+\/[A-Za-z0-9._%-]+(?:\/[A-Za-z0-9._%-]+)*$/;
const ENCODED_TRAVERSAL_RE = /%(?:2e|2f|5c)/i;

function hasUnsafePathSegments(pathPart: string): boolean {
  if (
    pathPart.includes('..') ||
    pathPart.includes('//') ||
    pathPart.includes('\\') ||
    ENCODED_TRAVERSAL_RE.test(pathPart)
  ) {
    return true;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathPart);
  } catch {
    return true;
  }
  if (decoded.includes('..') || decoded.includes('//') || decoded.includes('\\')) {
    return true;
  }
  const segments = decoded.split('/');
  return segments.some((seg) => seg === '.' || seg === '..');
}

/**
 * Only allow owner-supplied local assets (`/dishes/...`) or free Supabase Storage
 * public bucket objects (`<bucket>/<object>`). Rejects arbitrary external web
 * hotlinks, double slashes, dot segments, query strings, and percent-encoded traversal.
 */
export function sanitizeDishImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (LOCAL_DISH_IMAGE_RE.test(trimmed)) {
    const rel = trimmed.slice('/dishes/'.length);
    return hasUnsafePathSegments(rel) ? null : trimmed;
  }

  if (SUPABASE_STORAGE_IMAGE_RE.test(trimmed)) {
    const marker = '/storage/v1/object/public/';
    const rel = trimmed.slice(trimmed.indexOf(marker) + marker.length);
    return hasUnsafePathSegments(rel) ? null : trimmed;
  }

  return null;
}

export function getDishEmoji(
  dishId: string | undefined,
  kind: 'bowl' | 'plate',
  isVeg?: boolean,
): string {
  const id = (dishId ?? '').toLowerCase();
  if (isVeg || id.includes('chay') || id.includes('launam')) return '🥗';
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
          alt={`Ảnh món ${name}`}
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
          className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/45 text-base shadow-sm backdrop-blur-sm"
        >
          {emoji}
        </span>
      ) : null}
    </div>
  );
}
