type Meal = 'sang' | 'trua' | 'toi';
interface Preferences { mealTimes: Record<Meal, string>; leadMinutes: number; quietMode: boolean }
export interface DueMeal { meal: Meal; localDate: string; notifyAt: string }
const DAY = 86_400_000, VIETNAM_OFFSET = 7 * 3_600_000, WINDOW = 5 * 60_000;

export function dueMeals(settings: Preferences, now: Date): DueMeal[] {
  const epoch = now.getTime();
  if (settings.quietMode || !Number.isFinite(epoch) || ![15, 30, 45].includes(settings.leadMinutes)) return [];
  const localMidnight = Math.floor((epoch + VIETNAM_OFFSET) / DAY) * DAY;
  const result: DueMeal[] = [];
  for (const offset of [-1, 0, 1]) {
    const localDay = localMidnight + offset * DAY;
    for (const meal of ['sang', 'trua', 'toi'] as const) {
      const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(settings.mealTimes[meal]);
      if (!match) continue;
      const notify = localDay - VIETNAM_OFFSET + (Number(match[1]) * 60 + Number(match[2]) - settings.leadMinutes) * 60_000;
      if (notify > epoch - WINDOW && notify <= epoch) result.push({ meal, localDate: new Date(localDay).toISOString().slice(0, 10), notifyAt: new Date(notify).toISOString() });
    }
  }
  return result;
}
