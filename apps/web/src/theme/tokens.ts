export type ThemeMode = 'dark' | 'light';

export interface DesignTokens {
  bg: string;
  bg2: string;
  surface: string;
  surface2: string;
  line: string;
  fg: string;
  muted: string;
  accent: string;
  accentEnd: string;
  accentInk: string;
  violet: string;
  good: string;
  warn: string;
  bad: string;
  glow: string;
}

export const DESIGN_TOKENS: Record<ThemeMode, DesignTokens> = {
  dark: {
    bg: '#060c1d',
    bg2: '#0a1430',
    surface: '#0d1833',
    surface2: '#13214a',
    line: '#203059',
    fg: '#e9effc',
    muted: '#8b9cc4',
    accent: '#22d3ee',
    accentEnd: '#38bdf8',
    accentInk: '#03212a',
    violet: '#8b5cf6',
    good: '#34d399',
    warn: '#fbbf24',
    bad: '#f87171',
    glow: 'rgba(34, 211, 238, 0.18)',
  },
  light: {
    bg: '#f2f6fd',
    bg2: '#e7eef9',
    surface: '#ffffff',
    surface2: '#eaf0fb',
    line: '#d2dcf0',
    fg: '#0a1430',
    muted: '#516189',
    // Darkened slightly from #0891b2 to #0e7490 so white ink meets WCAG AA (>= 4.5:1)
    accent: '#0e7490',
    accentEnd: '#0369a1',
    accentInk: '#ffffff',
    violet: '#6d44d8',
    good: '#047857',
    warn: '#92400e',
    bad: '#b91c1c',
    glow: 'rgba(14, 116, 144, 0.14)',
  },
};
