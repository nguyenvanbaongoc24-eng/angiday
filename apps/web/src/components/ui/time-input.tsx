'use client';

import { Clock } from 'lucide-react';
import * as React from 'react';
import { cn } from './cn';

export interface TimeInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
}

export const TimeInput = React.forwardRef<HTMLInputElement, TimeInputProps>(
  ({ id, label, hint, error, value, onChange, className, disabled, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

    return (
      <div className={cn('flex flex-col gap-1.5', className)}>
        <label
          htmlFor={inputId}
          className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted"
        >
          {label}
        </label>
        <div className="relative flex items-center">
          <Clock
            className="pointer-events-none absolute left-3 h-4 w-4 text-muted"
            aria-hidden="true"
          />
          <input
            ref={ref}
            id={inputId}
            type="time"
            value={value}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            onChange={(e) => onChange(e.target.value)}
            className={cn(
              'min-h-[44px] w-full rounded-[10px] border bg-bg-2 py-2.5 pr-3 pl-9 text-[13px] font-medium tabular-nums text-fg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none',
              error ? 'border-bad' : 'border-line hover:border-accent',
            )}
            {...props}
          />
        </div>
        {error ? (
          <p id={errorId} className="text-xs text-bad">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
TimeInput.displayName = 'TimeInput';
