import { describe, expect, it } from 'vitest';
import { dueMeals } from './schedule';

const preferences = { mealTimes: { sang: '07:30', trua: '12:00', toi: '19:00' }, leadMinutes: 30, quietMode: false };
describe('scheduler due window', () => {
  it('finds a due meal in the last five minutes using Vietnam time', () => {
    expect(dueMeals(preferences, new Date('2026-12-03T04:32:00Z'))).toEqual([{ meal: 'trua', localDate: '2026-12-03', notifyAt: '2026-12-03T04:30:00.000Z' }]);
  });
  it('does not return meals outside the window or during quiet mode', () => {
    expect(dueMeals(preferences, new Date('2026-12-03T04:36:00Z'))).toEqual([]);
    expect(dueMeals({ ...preferences, quietMode: true }, new Date('2026-12-03T04:32:00Z'))).toEqual([]);
  });
  it('assigns a post-midnight meal to its local date even if its notification is the prior day', () => {
    const settings = { ...preferences, mealTimes: { ...preferences.mealTimes, sang: '00:10' }, leadMinutes: 30 };
    expect(dueMeals(settings, new Date('2026-12-03T16:42:00Z'))).toEqual([{ meal: 'sang', localDate: '2026-12-04', notifyAt: '2026-12-03T16:40:00.000Z' }]);
  });
  it('uses a half-open five-minute window to avoid counting its lower boundary twice', () => {
    expect(dueMeals(preferences, new Date('2026-12-03T04:35:00Z'))).toEqual([]);
    expect(dueMeals(preferences, new Date('2026-12-03T04:30:00Z'))).toHaveLength(1);
  });
});
