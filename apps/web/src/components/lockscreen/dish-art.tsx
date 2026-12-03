import * as React from 'react';
import { cn } from '../ui/cn';

export type DishArtKind = 'bowl' | 'plate';

export interface DishIllustrationData {
  kind: DishArtKind;
  palette: readonly [string, string, string, string, string];
}

export interface DishArtProps {
  name: string;
  illustration: DishIllustrationData;
  isHot?: boolean;
  className?: string;
}

export function DishArt({
  name,
  illustration,
  isHot = false,
  className,
}: DishArtProps) {
  const gradId = React.useId();
  const [c1, c2, vessel, fill, topping] = illustration.palette;

  return (
    <svg
      viewBox="0 0 200 120"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`Minh họa ${name}`}
      className={cn('block h-full w-full', className)}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c1} />
          <stop offset="1" stopColor={c2} />
        </linearGradient>
      </defs>

      <rect width="200" height="120" fill={`url(#${gradId})`} />
      <circle cx="38" cy="26" r="46" fill="#ffffff" opacity="0.1" />
      <circle cx="176" cy="104" r="40" fill="#000000" opacity="0.1" />

      {isHot ? (
        <g
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
          opacity="0.55"
        >
          <path d="M80 46c-7-8 7-12 0-22" />
          <path d="M100 44c-7-8 7-12 0-24" />
          <path d="M120 46c-7-8 7-12 0-22" />
        </g>
      ) : null}

      {illustration.kind === 'plate' ? (
        <g>
          <ellipse cx="100" cy="86" rx="76" ry="22" fill={vessel} opacity="0.95" />
          <ellipse
            cx="100"
            cy="84"
            rx="62"
            ry="15"
            fill={vessel}
            stroke="rgba(0,0,0,0.08)"
          />
          <ellipse cx="88" cy="80" rx="30" ry="11" fill={fill} />
          <ellipse cx="124" cy="83" rx="22" ry="9" fill={topping} opacity="0.9" />
          <ellipse cx="70" cy="86" rx="12" ry="5" fill={c1} opacity="0.7" />
          <circle cx="112" cy="76" r="4" fill="#65a30d" />
          <circle cx="96" cy="74" r="3" fill="#dc2626" opacity="0.8" />
        </g>
      ) : (
        <g>
          <path
            d="M38 66h124c0 34-26 50-62 50S38 100 38 66z"
            fill={vessel}
          />
          <path
            d="M38 66h124c0 4-.4 8-1 11H39c-.6-3-1-7-1-11z"
            fill="rgba(0,0,0,0.07)"
          />
          <ellipse cx="100" cy="66" rx="62" ry="12" fill={fill} />
          <ellipse
            cx="100"
            cy="66"
            rx="62"
            ry="12"
            fill="none"
            stroke="rgba(0,0,0,0.1)"
          />
          <circle cx="80" cy="64" r="6" fill={topping} />
          <circle cx="104" cy="67" r="5" fill={topping} opacity="0.9" />
          <circle cx="122" cy="63" r="4.5" fill="#16a34a" />
          <circle cx="92" cy="69" r="3.5" fill="#16a34a" />
          <circle cx="134" cy="68" r="3" fill={topping} opacity="0.8" />
          <path
            d="M132 40l28 20M142 38l28 20"
            stroke="#d6a76b"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
}
