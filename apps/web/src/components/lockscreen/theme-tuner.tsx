'use client';

import * as React from 'react';
import type {
  LockscreenPreferences,
  NotificationLayout,
} from '../../theme/lockscreen';
import { cn } from '../ui/cn';
import { SegmentedControl } from '../ui/segmented-control';
import { Slider } from '../ui/slider';

const LAYOUT_OPTIONS = [
  { value: 'big', label: 'Ảnh lớn' },
  { value: 'compact', label: 'Gọn' },
] as const;

export interface ThemeTunerProps {
  value: Pick<LockscreenPreferences, 'layout' | 'blurPx' | 'radiusPx'>;
  onChange: (
    patch: Partial<Pick<LockscreenPreferences, 'layout' | 'blurPx' | 'radiusPx'>>,
  ) => void;
  className?: string;
}

export function ThemeTuner({ value, onChange, className }: ThemeTunerProps) {
  return (
    <div className={cn('space-y-5', className)}>
      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          Bố cục thẻ thông báo
        </span>
        <SegmentedControl<NotificationLayout>
          ariaLabel="Chọn bố cục thẻ thông báo"
          options={LAYOUT_OPTIONS}
          value={value.layout}
          onChange={(layout) => onChange({ layout })}
        />
      </div>

      <div className="space-y-4">
        <Slider
          label="Độ mờ kính"
          value={value.blurPx}
          min={0}
          max={40}
          step={1}
          valueDisplay={`${value.blurPx} px`}
          onValueChange={(blurPx) => onChange({ blurPx })}
        />
        <Slider
          label="Bo góc"
          value={value.radiusPx}
          min={10}
          max={36}
          step={1}
          valueDisplay={`${value.radiusPx} px`}
          onValueChange={(radiusPx) => onChange({ radiusPx })}
        />
      </div>

      <p className="text-xs leading-relaxed text-muted">
        Lưu ý: Đây là bản xem trước trong ứng dụng. Thông báo đẩy Web Push thật
        chỉ hiển thị ảnh, tiêu đề và nút theo khuôn hệ điều hành iOS/Android.
      </p>
    </div>
  );
}
