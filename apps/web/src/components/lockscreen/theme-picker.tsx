'use client';

import * as React from 'react';
import {
  LOCKSCREEN_THEME_LIST,
  type LockscreenThemeId,
} from '../../theme/lockscreen';
import { cn } from '../ui/cn';

export interface ThemePickerProps {
  value: LockscreenThemeId;
  onChange: (themeId: LockscreenThemeId) => void;
  className?: string;
}

export function ThemePicker({ value, onChange, className }: ThemePickerProps) {
  return (
    <div
      role="group"
      aria-label="Chọn theme khung thông báo"
      className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3', className)}
    >
      {LOCKSCREEN_THEME_LIST.map((theme) => {
        const selected = theme.id === value;
        return (
          <button
            key={theme.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(theme.id)}
            className={cn(
              'cursor-pointer overflow-hidden rounded-[14px] border-2 bg-surface p-0 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none',
              selected
                ? 'border-accent shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_25%,transparent)]'
                : 'border-line hover:border-accent/60',
            )}
          >
            <div
              className="h-16 w-full"
              style={{ background: theme.wallpaper }}
              aria-hidden="true"
            />
            <span className="block px-2.5 py-2 text-xs font-semibold text-fg">
              {theme.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
