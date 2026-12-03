import { expect, it } from 'vitest';
import { getLunarDay, isMung1, isRam } from './index';

// Hong Kong Observatory 2025 Gregorian-Lunar Conversion Table, January 1–12:
// https://www.hko.gov.hk/en/gts/time/calendar/pdf/files/2025e.pdf
// These dates have the same lunar day in Vietnam and Hong Kong.
it.each(Array.from({ length: 12 }, (_, i) => [i + 1, i + 2]))('converts 2025-01-%i to lunar day %i', (solar, lunar) => {
  expect(getLunarDay(new Date(`2025-01-${String(solar).padStart(2, '0')}T12:00:00+07:00`))).toEqual({ day: lunar, month: 12, leap: false });
});
// Month-start dates from the same HKO table; these specific days also match UTC+07.
it.each([
  ['01', 2, 12, false], ['02', 4, 1, false], ['03', 2, 2, false],
  ['04', 4, 3, false], ['05', 4, 4, false], ['06', 6, 5, false],
  ['07', 7, 6, false], ['08', 8, 6, true], ['09', 10, 7, false],
  ['10', 10, 8, false], ['11', 12, 9, false], ['12', 12, 10, false],
] as const)('converts 2025-%s-01 across lunar months', (month, day, lunarMonth, leap) => {
  expect(getLunarDay(new Date(`2025-${month}-01T12:00:00+07:00`))).toEqual({ day, month: lunarMonth, leap });
});
it('recognizes mùng 1 and rằm using Vietnam local date', () => {
  expect(isMung1(new Date('2025-01-29T00:30:00+07:00'))).toBe(true);
  expect(isRam(new Date('2025-02-12T12:00:00+07:00'))).toBe(true);
  expect(isMung1(new Date('2025-02-12T12:00:00+07:00'))).toBe(false);
  expect(isRam(new Date('2025-01-29T12:00:00+07:00'))).toBe(false);
  expect(getLunarDay(new Date('2025-01-28T17:30:00Z')).day).toBe(1);
  expect(getLunarDay(new Date('2025-01-28T16:30:00Z')).day).toBe(29);
});
