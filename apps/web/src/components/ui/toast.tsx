'use client';

import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import * as React from 'react';
import { cn } from './cn';

export type ToastTone = 'info' | 'success' | 'warn';

export interface ToastProps {
  open: boolean;
  message: string;
  tone?: ToastTone;
  onClose?: () => void;
  className?: string;
}

const TONE_ICON: Record<ToastTone, React.ComponentType<{ className?: string }>> = {
  info: Info,
  success: CheckCircle2,
  warn: AlertTriangle,
};

const TONE_RING: Record<ToastTone, string> = {
  info: 'border-accent text-accent',
  success: 'border-good text-good',
  warn: 'border-warn text-warn',
};

export function Toast({
  open,
  message,
  tone = 'info',
  onClose,
  className,
}: ToastProps) {
  const Icon = TONE_ICON[tone];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-hidden={!open}
      className={cn(
        'fixed bottom-[calc(20px+env(safe-area-inset-bottom,0px))] left-1/2 z-50 flex w-[min(398px,calc(100vw-24px))] -translate-x-1/2 items-center gap-3 rounded-2xl border-2 bg-surface px-4 py-3 text-sm font-medium leading-snug text-fg shadow-[0_16px_40px_rgba(2,6,23,0.55)] ring-2 ring-bg transition-all duration-200 motion-reduce:transition-none',
        TONE_RING[tone],
        open
          ? 'visible pointer-events-auto translate-y-0 opacity-100'
          : 'invisible pointer-events-none translate-y-4 opacity-0',
        className,
      )}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="flex-1 text-fg">{message}</span>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thông báo"
          className="-mr-1 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

export function useToast(durationMs = 2600) {
  const [open, setOpen] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [tone, setTone] = React.useState<ToastTone>('info');
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = React.useCallback(() => {
    setOpen(false);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const show = React.useCallback(
    (nextMessage: string, nextTone: ToastTone = 'info') => {
      setMessage(nextMessage);
      setTone(nextTone);
      setOpen(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setOpen(false);
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs],
  );

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { open, message, tone, show, dismiss };
}
