'use client';

import * as SliderPrimitive from '@radix-ui/react-slider';
import * as React from 'react';
import { cn } from './cn';

export interface SliderProps {
  id?: string;
  label: string;
  valueDisplay?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onValueChange: (value: number) => void;
  className?: string;
}

export function Slider({
  id,
  label,
  valueDisplay,
  value,
  min,
  max,
  step = 1,
  disabled,
  onValueChange,
  className,
}: SliderProps) {
  const generatedId = React.useId();
  const labelId = `${id ?? generatedId}-label`;

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span id={labelId} className="font-medium text-fg">
          {label}
        </span>
        <span className="text-xs font-medium tabular-nums text-muted">
          {valueDisplay ?? String(value)}
        </span>
      </div>
      <SliderPrimitive.Root
        id={id}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={[value]}
        onValueChange={(vals) => {
          const next = vals[0];
          if (typeof next === 'number') onValueChange(next);
        }}
        className="relative flex h-6 w-full touch-none select-none items-center disabled:opacity-45"
      >
        <SliderPrimitive.Track className="relative h-2 w-full grow overflow-hidden rounded-full border border-line bg-bg-2">
          <SliderPrimitive.Range className="absolute h-full bg-gradient-to-r from-accent to-violet" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-labelledby={labelId}
          aria-valuetext={valueDisplay ?? String(value)}
          className="block h-5 w-5 cursor-pointer rounded-full border-2 border-accent bg-surface shadow-md transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none motion-reduce:transition-none"
        />
      </SliderPrimitive.Root>
    </div>
  );
}
