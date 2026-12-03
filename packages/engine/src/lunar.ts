import { convertSolar2Lunar } from 'vietnamese-lunar-calendar/build/solar-lunar/convert-lunar.js';
import type { LunarDate } from './types';

/** Convert an instant to the Vietnamese calendar date (UTC+07), independent of host timezone. */
export function getLunarDay(date: Date): LunarDate {
  const local = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const lunar = convertSolar2Lunar(local.getUTCDate(), local.getUTCMonth() + 1, local.getUTCFullYear(), 7);
  return { day: lunar.date, month: lunar.month, leap: lunar.isLeap };
}
export function isMung1(date: Date): boolean { return getLunarDay(date).day === 1; }
export function isRam(date: Date): boolean { return getLunarDay(date).day === 15; }
