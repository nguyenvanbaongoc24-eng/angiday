import { UtensilsCrossed } from 'lucide-react';
import * as React from 'react';
import { cn } from './cn';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line bg-bg-2/60 px-5 py-8 text-center',
        className,
      )}
    >
      <div
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface-2 text-accent"
        aria-hidden="true"
      >
        {icon ?? <UtensilsCrossed className="h-5 w-5" />}
      </div>
      <div className="max-w-sm space-y-1">
        <h4 className="font-display text-sm font-semibold text-fg">{title}</h4>
        <p className="text-xs leading-relaxed text-muted">{description}</p>
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
