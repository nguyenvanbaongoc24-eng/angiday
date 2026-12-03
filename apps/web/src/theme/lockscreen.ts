export type LockscreenThemeId = 'aurora' | 'violet' | 'glass' | 'sunset' | 'mono';

export type NotificationLayout = 'big' | 'compact';

export interface LockscreenThemeTokens {
  id: LockscreenThemeId;
  name: string;
  wallpaper: string;
  cardBg: string;
  cardBorder: string;
  fg: string;
  muted: string;
  btnBg: string;
  btnFg: string;
  btn2Bg: string;
  btn2Fg: string;
  chipBg: string;
  chipFg: string;
  clockFg: string;
  badgeBg: string;
  badgeFg: string;
}

export interface LockscreenPreferences {
  themeId: LockscreenThemeId;
  layout: NotificationLayout;
  blurPx: number;
  radiusPx: number;
}

export const DEFAULT_LOCKSCREEN_PREFS: LockscreenPreferences = {
  themeId: 'aurora',
  layout: 'big',
  blurPx: 18,
  radiusPx: 22,
};

export const LOCKSCREEN_THEMES: Record<LockscreenThemeId, LockscreenThemeTokens> = {
  aurora: {
    id: 'aurora',
    name: 'Aurora Cyan',
    wallpaper:
      'radial-gradient(120% 60% at 18% 0%, #0e7490 0%, transparent 55%), radial-gradient(100% 60% at 100% 100%, #4c1d95 0%, transparent 60%), linear-gradient(180deg, #071230, #0a1a40)',
    cardBg: 'rgba(10, 24, 56, 0.78)',
    cardBorder: 'rgba(103, 232, 249, 0.34)',
    fg: '#eaf6ff',
    muted: '#b5cde8',
    btnBg: 'linear-gradient(135deg, #22d3ee, #38bdf8)',
    btnFg: '#03222b',
    btn2Bg: 'rgba(255, 255, 255, 0.14)',
    btn2Fg: '#eaf6ff',
    chipBg: 'rgba(34, 211, 238, 0.18)',
    chipFg: '#8beaf9',
    clockFg: '#ffffff',
    badgeBg: 'rgba(5, 10, 25, 0.72)',
    badgeFg: '#ffffff',
  },
  violet: {
    id: 'violet',
    name: 'Neon Tím',
    wallpaper:
      'radial-gradient(110% 55% at 80% 0%, #c026d3 0%, transparent 58%), radial-gradient(100% 60% at 0% 100%, #2563eb 0%, transparent 60%), linear-gradient(180deg, #140a35, #1e1252)',
    cardBg: 'rgba(24, 11, 58, 0.80)',
    cardBorder: 'rgba(216, 180, 254, 0.38)',
    fg: '#f6eeff',
    muted: '#d2c0f0',
    btnBg: 'linear-gradient(135deg, #a78bfa, #e879f9)',
    btnFg: '#1b0b3d',
    btn2Bg: 'rgba(255, 255, 255, 0.14)',
    btn2Fg: '#f6eeff',
    chipBg: 'rgba(192, 132, 252, 0.22)',
    chipFg: '#efe0ff',
    clockFg: '#ffffff',
    badgeBg: 'rgba(15, 7, 36, 0.75)',
    badgeFg: '#ffffff',
  },
  glass: {
    id: 'glass',
    name: 'Kính sáng',
    wallpaper:
      'radial-gradient(90% 50% at 15% 0%, #bae6fd, transparent 60%), radial-gradient(90% 60% at 100% 100%, #ddd6fe, transparent 60%), linear-gradient(180deg, #eef4ff, #e1eafa)',
    cardBg: 'rgba(255, 255, 255, 0.82)',
    cardBorder: 'rgba(255, 255, 255, 0.96)',
    fg: '#0b1530',
    muted: '#3e4e73',
    btnBg: '#0b1530',
    btnFg: '#ffffff',
    btn2Bg: 'rgba(11, 21, 48, 0.10)',
    btn2Fg: '#0b1530',
    chipBg: 'rgba(14, 116, 144, 0.14)',
    chipFg: '#0c5f76',
    clockFg: '#0b1530',
    badgeBg: 'rgba(11, 21, 48, 0.76)',
    badgeFg: '#ffffff',
  },
  sunset: {
    id: 'sunset',
    name: 'Hoàng hôn',
    wallpaper:
      'radial-gradient(100% 55% at 80% 0%, #fb923c 0%, transparent 60%), radial-gradient(100% 60% at 0% 100%, #be185d 0%, transparent 60%), linear-gradient(180deg, #2a1240, #4a1d4f)',
    cardBg: 'rgba(36, 14, 46, 0.78)',
    cardBorder: 'rgba(253, 186, 116, 0.40)',
    fg: '#fff1e6',
    muted: '#f0cad6',
    btnBg: 'linear-gradient(135deg, #fdba74, #fb7185)',
    btnFg: '#2d0a24',
    btn2Bg: 'rgba(255, 255, 255, 0.14)',
    btn2Fg: '#fff1e6',
    chipBg: 'rgba(253, 186, 116, 0.20)',
    chipFg: '#fed7aa',
    clockFg: '#fff7ed',
    badgeBg: 'rgba(30, 10, 38, 0.76)',
    badgeFg: '#ffffff',
  },
  mono: {
    id: 'mono',
    name: 'Mono',
    wallpaper: 'linear-gradient(180deg, #07080b, #0f1116)',
    cardBg: 'rgba(20, 22, 28, 0.86)',
    cardBorder: 'rgba(255, 255, 255, 0.22)',
    fg: '#f4f4f5',
    muted: '#b4b4bd',
    btnBg: '#f4f4f5',
    btnFg: '#09090b',
    btn2Bg: 'rgba(255, 255, 255, 0.12)',
    btn2Fg: '#f4f4f5',
    chipBg: 'rgba(255, 255, 255, 0.12)',
    chipFg: '#e4e4e7',
    clockFg: '#fafafa',
    badgeBg: 'rgba(9, 9, 11, 0.78)',
    badgeFg: '#fafafa',
  },
};

export const LOCKSCREEN_THEME_LIST: readonly LockscreenThemeTokens[] = [
  LOCKSCREEN_THEMES.aurora,
  LOCKSCREEN_THEMES.violet,
  LOCKSCREEN_THEMES.glass,
  LOCKSCREEN_THEMES.sunset,
  LOCKSCREEN_THEMES.mono,
];
