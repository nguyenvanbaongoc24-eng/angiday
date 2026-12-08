import { evaluate, getLunarDay, pick, reasonsFor, shuffle, suggestionSeed } from '@angiday/engine';
import type { Context, Dish, Meal, ResolveWeatherOptions } from '@angiday/engine';
import type { WeatherResult } from './weather';

type DishData = Omit<Dish, 'restaurant'> & { imageUrl?: string | null };
interface RestaurantData { id: string; name: string; rating: number; reviewCount: number | null; lat: number | null; lng: number | null; verified: boolean; isPlaceholder: boolean; isHidden?: boolean }
interface Selection { dishId: string; restaurantId: string; seed: number }
export interface SuggestionData {
  anchor: { name: string; lat: number; lng: number } | null;
  mealTime?: string | null;
  settings: Context['settings']; history: Context['history']; dishes: DishData[];
  blacklistRestaurantIds?: string[];
  restaurants: RestaurantData[]; links: { dishId: string; restaurantId: string }[]; selection: Selection | null;
}
export interface SuggestionRepository {
  load(userId: string, meal: Meal, localDate: string): Promise<SuggestionData>;
  save(userId: string, meal: Meal, localDate: string, selection: Selection): Promise<void>;
}
interface Options { repository: SuggestionRepository; weather: { get(lat: number, lng: number, target?: ResolveWeatherOptions): Promise<WeatherResult> }; now?: () => Date }
export class SuggestionError extends Error { constructor(public code: string) { super(code); } }
function localDay(date: Date): string { return new Date(date.getTime() + 7 * 3_600_000).toISOString().slice(0, 10); }
function distance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = Math.PI / 180, dLat = (lat2 - lat1) * toRad, dLng = (lng2 - lng1) * toRad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return Math.round(12_742_000 * Math.asin(Math.sqrt(Math.min(1, a))));
}
export function createSuggestionService({ repository, weather, now = () => new Date() }: Options) {
  async function generate(userId: string, meal: Meal, change: boolean, targetDay?: string) {
    const time = now(), day = targetDay ?? localDay(time), data = await repository.load(userId, meal, day);
    if (!data.anchor) throw new SuggestionError('anchor_missing');
    const anchor = data.anchor;
    const forecast = await weather.get(anchor.lat, anchor.lng, {
      now: time,
      targetDate: day,
      targetTime: data.mealTime ?? null,
    });
    const lunar = getLunarDay(targetDay ? new Date(`${targetDay}T12:00:00+07:00`) : time);
    const weatherPayload = {
      category: forecast.weather,
      temperatureC: forecast.temperature,
      fallback: forecast.fallback,
      condition: forecast.fallback ? null : (forecast.condition ?? null),
      label: forecast.fallback ? null : (forecast.label ?? null),
      anchorName: anchor.name,
      observedAt: forecast.fallback ? null : (forecast.observedAt ?? null),
      source: forecast.fallback ? ('fallback' as const) : (forecast.source ?? 'current'),
    };
    const available = data.restaurants.filter(r => !r.isHidden && !(data.blacklistRestaurantIds ?? []).includes(r.id) && (r.verified || r.isPlaceholder) && r.rating >= data.settings.minRating && r.reviewCount !== null && r.reviewCount >= data.settings.minReviews);
    const chosenRestaurants = new Map<string, RestaurantData>();
    const dishes: Dish[] = [];
    for (const dish of data.dishes) {
      const candidates = available.filter(r => data.links.some(l => l.dishId === dish.id && l.restaurantId === r.id));
      const knownDistance = (r: RestaurantData) => !r.isPlaceholder && r.lat !== null && r.lng !== null ? distance(anchor.lat, anchor.lng, r.lat, r.lng) : null;
      candidates.sort((a, b) => Number(a.isPlaceholder) - Number(b.isPlaceholder) || (knownDistance(a) ?? Infinity) - (knownDistance(b) ?? Infinity) || a.id.localeCompare(b.id));
      const r = candidates[0]; if (!r) continue;
      chosenRestaurants.set(dish.id, r);
      dishes.push({ ...dish, restaurant: { id: r.id, name: r.name, rating: r.rating, reviewCount: r.reviewCount, distanceM: knownDistance(r) } });
    }
    const ctx: Context = {
      dishes,
      meal,
      weather: forecast.weather,
      temperatureC: forecast.temperature,
      weatherLabel: forecast.fallback ? null : (forecast.label ?? null),
      weatherUnavailable: forecast.fallback,
      lunar: lunar.day === 1 ? 'mung1' : lunar.day === 15 ? 'ram' : 'thuong',
      settings: data.settings,
      history: data.history,
      anchors: { home: anchor.name, work: anchor.name },
      blacklistRestaurantIds: data.blacklistRestaurantIds,
    };
    const defaultSeed = suggestionSeed(userId, day, meal);
    const eligible = evaluate(ctx).filter(x => !x.drop);
    const existing = data.selection && eligible.find(x => x.d.id === data.selection!.dishId && chosenRestaurants.get(x.d.id)?.id === data.selection!.restaurantId);
    let current = existing || pick(ctx, defaultSeed).sel;
    let seed = existing && data.selection ? data.selection.seed : defaultSeed;
    if (change && current) {
      const result = shuffle(ctx, current.d.id, seed); current = result.sel; seed = result.seed >>> 0;
      if (current) await repository.save(userId, meal, day, { dishId: current.d.id, restaurantId: chosenRestaurants.get(current.d.id)!.id, seed });
    }
    if (!current) return { suggestion: null, weather: weatherPayload };
    const dishImageById = new Map(data.dishes.map(d => [d.id, d.imageUrl ?? null]));
    const restaurant = chosenRestaurants.get(current.d.id)!;
    const directions = !restaurant.isPlaceholder && restaurant.lat !== null && restaurant.lng !== null ? { google: `https://www.google.com/maps/dir/?api=1&destination=${restaurant.lat},${restaurant.lng}`, apple: `https://maps.apple.com/?daddr=${restaurant.lat},${restaurant.lng}` } : null;
    return { suggestion: { dish: { id: current.d.id, name: current.d.name, imageUrl: dishImageById.get(current.d.id) ?? null }, restaurant: { id: restaurant.id, name: restaurant.isPlaceholder ? `Quán minh họa: ${restaurant.name}` : restaurant.name, rating: restaurant.rating, reviewCount: restaurant.reviewCount, distanceM: current.d.restaurant.distanceM, is_placeholder: restaurant.isPlaceholder }, reasons: reasonsFor(current, ctx), directions, maps: directions }, weather: weatherPayload };
  }
  return { get: (userId: string, meal: Meal) => generate(userId, meal, false), getForDate: (userId: string, meal: Meal, day: string) => generate(userId, meal, false, day), shuffle: (userId: string, meal: Meal) => generate(userId, meal, true) };
}
