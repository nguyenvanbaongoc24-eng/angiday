import type { Meal } from './types';

/** Preserve the suggestion API's FNV-1a seed across API and scheduler. */
export function suggestionSeed(userId: string, localDate: string, meal: Meal): number {
  const input = `${userId}:${localDate}:${meal}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) hash = Math.imul(hash ^ input.charCodeAt(i), 16777619);
  return hash >>> 0;
}
