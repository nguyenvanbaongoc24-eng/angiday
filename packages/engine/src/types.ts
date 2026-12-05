export type Meal = 'sang' | 'trua' | 'toi';
export type Weather = 'nong' | 'mua' | 'mat';
export type Lunar = 'thuong' | 'mung1' | 'ram';
export type DishTemperature = 'nong' | 'tt' | 'mat';
export type AvoidTag = 'thitcho' | 'vit' | 'haisan' | 'cay' | 'noitang' | 'thitbo';
export interface Restaurant { id?: string; name: string; rating: number; reviewCount?: number | null; distanceM: number | null; isHidden?: boolean }
export interface Dish { id: string; name: string; meals: Meal[]; temp: DishTemperature; veg: boolean; avoid: AvoidTag[]; restaurant: Restaurant }
export interface Context {
  dishes: Dish[]; meal: Meal; weather: Weather; lunar: Lunar;
  /** Undefined preserves prototype copy; null means actual temperature is unavailable. */
  temperatureC?: number | null;
  /** Restaurant IDs excluded after repeated negative feedback. */
  blacklistRestaurantIds?: readonly string[];
  settings: { avoid: AvoidTag[]; window: 7 | 30; minRating: number; minReviews: number; blockedRestaurants?: string[] };
  history: { id: string; ago: number }[]; anchors: { home?: string; work?: string };
}
export interface EvalResult { d: Dish; score: number; drop: string | null; wb: number; lb: number }
export interface PickResult { all: EvalResult[]; sel: EvalResult | null }
export interface ShuffleResult extends PickResult { seed: number }
export interface LunarDate { day: number; month: number; leap: boolean }
