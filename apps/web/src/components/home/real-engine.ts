import {
  DEFAULT_MIN_REVIEWS,
  evaluate,
  pick,
  reasonsFor,
  shortWhy,
  shuffle,
} from '@angiday/engine';
import type { Meal, SuggestionEngine, Weather } from './engine-contract';

export { DEFAULT_MIN_REVIEWS };

export const MEAL_META: Record<
  Meal,
  { label: string; anchor: 'home' | 'work' }
> = {
  sang: { label: 'Bữa sáng', anchor: 'home' },
  trua: { label: 'Bữa trưa', anchor: 'work' },
  toi: { label: 'Bữa tối', anchor: 'home' },
};

export const WEATHER_META: Record<Weather, { tempC: number; label: string }> = {
  nong: { tempC: 35, label: 'Nắng 35°C' },
  mua: { tempC: 24, label: 'Mưa 24°C' },
  mat: { tempC: 28, label: 'Dịu mát 28°C' },
};

export function getVietnamMeal(now: Date = new Date()): Meal {
  const vnHour = (now.getUTCHours() + 7) % 24;
  if (vnHour < 10) return 'sang';
  if (vnHour < 15) return 'trua';
  return 'toi';
}

export function formatDistance(meters: number | null): string {
  if (meters === null) {
    return 'Chưa có khoảng cách';
  }
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
  }
  return `${meters} m`;
}

/**
 * Production adapter wired directly to `@angiday/engine` (`packages/engine`).
 */
export const realSuggestionEngine: SuggestionEngine = {
  evaluate,
  pick,
  reasonsFor,
  shortReasonFor: shortWhy,
  shuffle,
};
