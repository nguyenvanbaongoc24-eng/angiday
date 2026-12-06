import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from './cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold text-[13px] leading-none transition-colors duration-150 cursor-pointer select-none disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none',
  {
    variants: {
      variant: {
        primary:
          'border border-transparent bg-gradient-to-br from-accent to-accent-end text-accent-ink hover:brightness-110 active:brightness-95',
        secondary:
          'border border-line bg-surface-2 text-fg hover:border-accent',
        outline:
          'border border-line bg-transparent text-fg hover:border-accent hover:bg-surface-2/60',
        ghost:
          'border border-transparent bg-transparent text-muted hover:bg-surface-2/60 hover:text-fg',
        destructive:
          'border border-bad/40 bg-bad/15 text-bad hover:bg-bad/25',
      },
      size: {
        sm: 'min-h-[44px] px-3.5 py-2.5 text-xs',
        md: 'min-h-[44px] px-4 py-2.5 text-[13px]',
        lg: 'min-h-12 px-5 py-3 text-sm',
        icon: 'min-h-[44px] min-w-[44px] p-2',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { buttonVariants };
