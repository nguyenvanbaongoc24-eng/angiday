'use client';

import { Moon, Sun } from 'lucide-react';
import * as React from 'react';
import type { ThemeMode } from '../../theme/tokens';
import { Button } from './button';

export interface ThemeToggleProps {
  mode?: ThemeMode;
  onModeChange?: (mode: ThemeMode) => void;
  className?: string;
}

export function ThemeToggle({ mode, onModeChange, className }: ThemeToggleProps) {
  const [internalMode, setInternalMode] = React.useState<ThemeMode>('dark');
  const current = mode ?? internalMode;

  React.useEffect(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'light' || attr === 'dark') {
      setInternalMode(attr);
    }
  }, []);

  const handleToggle = () => {
    const next: ThemeMode = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    setInternalMode(next);
    onModeChange?.(next);
  };

  return (
    <Button
      variant="secondary"
      size="md"
      onClick={handleToggle}
      className={className}
    >
      {current === 'dark' ? (
        <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-accent" aria-hidden="true" />
      )}
      <span>{current === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}</span>
    </Button>
  );
}
