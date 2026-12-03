import type { DishIllustrationData } from '../lockscreen/dish-art';

/**
 * Expected contract mirroring `packages/engine/src/types.ts` (C1.1) and
 * `docs/MASTER_PLAN.md` section 5.
 *
 * TODO(C1.1): Replace this local contract & `mockSuggestionEngine` with
 * `@angiday/engine` once C1.1 merges into `main`, and later swap to the C1.2 API.
 */

export type Meal = 'sang' | 'trua' | 'toi';
export type WeatherKind = 'nong' | 'mua' | 'mat';
export type LunarKind = 'thuong' | 'mung1' | 'ram';
export type DishTemp = 'nong' | 'mat' | 'tt';
export type AvoidTag =
  | 'thitcho'
  | 'vit'
  | 'haisan'
  | 'cay'
  | 'noitang'
  | 'thitbo';

export interface Restaurant {
  name: string;
  area: string;
  rating: number;
  reviewCount: number;
  distanceMeters: number;
  /** Demo coordinates for deep links; seed restaurants are placeholders. */
  lat: number;
  lng: number;
}

export interface Dish {
  id: string;
  name: string;
  meals: Meal[];
  temp: DishTemp;
  isVeg: boolean;
  avoidTags: AvoidTag[];
  illustration: DishIllustrationData;
  restaurant: Restaurant;
}

export interface HistoryEntry {
  dishId: string;
  daysAgo: number;
}

export interface EngineSettings {
  avoid: AvoidTag[];
  repeatWindowDays: 7 | 30;
  minRating: number;
  minReviews?: number;
}

export interface AnchorMap {
  home: string;
  work: string;
}

export interface EngineContext {
  meal: Meal;
  weather: WeatherKind;
  lunar: LunarKind;
  settings: EngineSettings;
  history: HistoryEntry[];
  anchors: AnchorMap;
  dishes: Dish[];
}

export interface EvalResult {
  dish: Dish;
  score: number;
  dropReason: string | null;
  weatherBonus: number;
  lunarBonus: number;
}

export interface PickResult {
  all: EvalResult[];
  selected: EvalResult | null;
}

export interface ShuffleResult extends PickResult {
  seed: number;
}

export interface SuggestionEngine {
  evaluate(ctx: EngineContext): EvalResult[];
  pick(ctx: EngineContext, seed: number): PickResult;
  reasonsFor(result: EvalResult, ctx: EngineContext): string[];
  shortReasonFor(result: EvalResult, ctx: EngineContext): string;
  shuffle(
    ctx: EngineContext,
    currentDishId: string | null,
    seed: number,
  ): ShuffleResult;
}
