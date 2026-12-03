import seedData from '../../../../../data/dishes.seed.json';
import type {
  AvoidTag,
  DishTemperature,
  Meal,
  UiDish,
} from './engine-contract';

interface RawSeedDish {
  id: string;
  name: string;
  meals: string[];
  temp: string;
  is_veg: boolean;
  avoid_tags: string[];
  illustration: {
    kind: string;
    palette: string[];
  };
  restaurant: {
    name: string;
    area: string;
    rating: number;
    review_count: number;
    demo_distance_m: number;
  };
}

export const AVOID_LABELS: Record<AvoidTag, string> = seedData.avoid as Record<
  AvoidTag,
  string
>;

export const AVOID_KEYS = Object.keys(AVOID_LABELS) as AvoidTag[];

/**
 * Placeholder seed dishes loaded from `data/dishes.seed.json`.
 * Per `AGENTS.md` and `C0.2`, placeholder restaurants have `lat: null`, `lng: null`,
 * and `is_placeholder: true` until verified by the owner.
 */
export const SEED_DISHES: UiDish[] = (seedData.dishes as RawSeedDish[]).map(
  (raw) => {
    const palette = raw.illustration.palette;
    return {
      id: raw.id,
      name: raw.name,
      meals: raw.meals as Meal[],
      temp: raw.temp as DishTemperature,
      veg: raw.is_veg,
      avoid: raw.avoid_tags as AvoidTag[],
      illustration: {
        kind: raw.illustration.kind === 'plate' ? 'plate' : 'bowl',
        palette: [
          palette[0] ?? '#f59e0b',
          palette[1] ?? '#b45309',
          palette[2] ?? '#f8fafc',
          palette[3] ?? '#f2c879',
          palette[4] ?? '#7c2d12',
        ],
      },
      restaurant: {
        name: raw.restaurant.name,
        area: raw.restaurant.area,
        rating: raw.restaurant.rating,
        reviewCount: raw.restaurant.review_count,
        distanceM: raw.restaurant.demo_distance_m,
        lat: null,
        lng: null,
        is_placeholder: true,
      },
    };
  },
);

export const INITIAL_HISTORY: { id: string; ago: number }[] = [
  { id: 'comga', ago: 1 },
  { id: 'phobo', ago: 2 },
  { id: 'comtam', ago: 3 },
  { id: 'bunchat', ago: 5 },
  { id: 'bunrieu', ago: 12 },
  { id: 'banhxeo', ago: 20 },
];
