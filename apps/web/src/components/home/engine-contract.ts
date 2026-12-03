import type {
  AvoidTag,
  Context,
  Dish as EngineDish,
  DishTemperature,
  EvalResult,
  Lunar,
  Meal,
  PickResult,
  Restaurant as EngineRestaurant,
  ShuffleResult,
  Weather,
} from '../../../../../packages/engine/src';
import type { DishIllustrationData } from '../lockscreen/dish-art';

export type {
  AvoidTag,
  Context,
  DishTemperature,
  EngineDish,
  EngineRestaurant,
  EvalResult,
  Lunar,
  Meal,
  PickResult,
  ShuffleResult,
  Weather,
};

export interface UiRestaurant extends EngineRestaurant {
  area: string;
  lat: number | null;
  lng: number | null;
  is_placeholder: boolean;
}

export interface UiDish extends EngineDish {
  illustration: DishIllustrationData;
  restaurant: UiRestaurant;
}

export interface MapDirections {
  googleMapsUrl: string;
  appleMapsUrl: string;
}

/**
 * Returns walking deep links ONLY when a restaurant is verified
 * (`!is_placeholder`) and has both `lat` and `lng`.
 */
export function buildMapDirections(
  restaurant: Pick<UiRestaurant, 'lat' | 'lng' | 'is_placeholder'>,
): MapDirections | null {
  if (
    restaurant.is_placeholder ||
    restaurant.lat === null ||
    restaurant.lng === null
  ) {
    return null;
  }
  return {
    googleMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${restaurant.lat},${restaurant.lng}&travelmode=walking`,
    appleMapsUrl: `https://maps.apple.com/?daddr=${restaurant.lat},${restaurant.lng}&dirflg=w`,
  };
}

export interface SuggestionEngine {
  evaluate(ctx: Context): EvalResult[];
  pick(ctx: Context, seed: number): PickResult;
  reasonsFor(result: EvalResult, ctx: Context): string[];
  shortReasonFor(result: EvalResult, ctx: Context): string;
  shuffle(
    ctx: Context,
    currentDishId: string | null,
    seed: number,
  ): ShuffleResult;
}
