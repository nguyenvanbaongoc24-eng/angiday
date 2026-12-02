'use client';

import { BatteryFull, Camera, Flashlight, Lock, Signal } from 'lucide-react';
import * as React from 'react';
import {
  LOCKSCREEN_THEMES,
  type LockscreenPreferences,
} from '../../theme/lockscreen';
import { cn } from '../ui/cn';
import {
  NotificationCard,
  type NotificationSuggestion,
} from './notification-card';

export interface LockscreenPreviewProps {
  preferences: LockscreenPreferences;
  suggestion: NotificationSuggestion | null;
  clockTime?: string;
  dateLabel?: string;
  onShuffle?: () => void;
  showDisclaimer?: boolean;
  className?: string;
}

export function LockscreenPreview({
  preferences,
  suggestion,
  clockTime = '11:30',
  dateLabel = 'Thứ Tư, 2 tháng 12',
  onShuffle,
  showDisclaimer = true,
  className,
}: LockscreenPreviewProps) {
  const theme = LOCKSCREEN_THEMES[preferences.themeId];

  return (
    <div className={cn('flex flex-col items-center', className)}>
      <div
        aria-label="Màn hình khóa xem trước trong ứng dụng"
        className="relative mx-auto aspect-[9/19] w-full max-w-[330px] rounded-[50px] border border-[#2b3865] bg-gradient-to-br from-[#1a2342] to-[#05070f] p-2.5 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.55)]"
      >
        <div
          style={{ background: theme.wallpaper, color: theme.clockFg }}
          className="relative flex h-full flex-col overflow-hidden rounded-[41px]"
        >
          {/* Dynamic island */}
          <div
            aria-hidden="true"
            className="absolute top-2.5 left-1/2 z-10 h-[26px] w-[92px] -translate-x-1/2 rounded-[20px] bg-black"
          />

          {/* Status bar */}
          <div className="z-10 flex h-[46px] items-center justify-between px-[26px] pt-3.5 text-[13px] font-semibold">
            <span className="tabular-nums">{clockTime}</span>
            <span className="flex items-center gap-1.5" aria-hidden="true">
              <Signal className="h-3.5 w-3.5" />
              <BatteryFull className="h-4 w-4" />
            </span>
          </div>

          {/* Lockscreen clock */}
          <div className="z-10 mt-5 text-center">
            <div className="flex items-center justify-center gap-1 text-[13px] font-medium opacity-90">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>{dateLabel}</span>
            </div>
            <div className="text-[64px] leading-[1.02] font-light tracking-[-0.03em] tabular-nums">
              {clockTime}
            </div>
          </div>

          {/* Notification card */}
          <div className="z-10 mt-auto mb-3 px-3">
            <NotificationCard
              suggestion={suggestion}
              theme={theme}
              layout={preferences.layout}
              blurPx={preferences.blurPx}
              radiusPx={preferences.radiusPx}
              onShuffle={onShuffle}
            />
          </div>

          {/* Lockscreen bottom icons */}
          <div
            className="z-10 flex justify-between px-[30px] pb-[26px]"
            aria-hidden="true"
          >
            <span className="grid h-[42px] w-[42px] place-items-center rounded-full bg-black/30 text-white backdrop-blur-md">
              <Flashlight className="h-4 w-4" />
            </span>
            <span className="grid h-[42px] w-[42px] place-items-center rounded-full bg-black/30 text-white backdrop-blur-md">
              <Camera className="h-4 w-4" />
            </span>
          </div>

          {/* Home indicator */}
          <div
            aria-hidden="true"
            className="absolute bottom-2 left-1/2 z-10 h-1 w-[110px] -translate-x-1/2 rounded-full bg-current opacity-70"
          />
        </div>
      </div>

      {showDisclaimer ? (
        <p className="mt-4 max-w-[320px] text-center text-xs leading-relaxed text-muted">
          Bản xem trước trong ứng dụng. Thông báo hệ thống thật tuân theo giao
          diện mặc định của iOS/Android.
        </p>
      ) : null}
    </div>
  );
}
