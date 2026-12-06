import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from './cn';

const chipVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium leading-tight transition-colors duration-150 motion-reduce:transition-none',
  {
    variants: {
      tone: {
        default: 'border-line bg-bg-2 text-muted',
        accent: 'border-accent bg-accent/15 text-fg',
        good: 'border-good/50 bg-good/10 text-good',
        warn: 'border-warn/60 bg-warn/10 text-warn',
        bad: 'border-bad/60 bg-bad/10 text-bad',
      },
      interactive: {
        true: 'min-h-[44px] px-3.5 py-2 cursor-pointer hover:border-accent hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-45',
        false: 'cursor-default',
      },
    },
    defaultVariants: {
      tone: 'default',
      interactive: false,
    },
  },
);

export interface ChipProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    Omit<VariantProps<typeof chipVariants>, 'interactive'> {
  selected?: boolean;
  onToggle?: () => void;
  disabled?: boolean;
}

export function Chip({
  className,
  tone,
  selected,
  onToggle,
  disabled,
  children,
  ...props
}: ChipProps) {
  const effectiveTone = selected ? 'accent' : (tone ?? 'default');

  if (onToggle) {
    return (
      <button
        type="button"
        disabled={disabled}
        aria-pressed={Boolean(selected)}
        onClick={onToggle}
        className={cn(
          chipVariants({ tone: effectiveTone, interactive: true }),
          className,
        )}
      >
        {children}
      </button>
    );
  }

  return (
    <span
      className={cn(
        chipVariants({ tone: effectiveTone, interactive: false }),
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
