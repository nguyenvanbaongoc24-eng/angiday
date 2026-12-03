import seedData from '../../../../../data/dishes.seed.json';
import type {
  AvoidTag,
  Dish,
  DishTemp,
  HistoryEntry,
  Meal,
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
 * Placeholder dishes loaded from `data/dishes.seed.json`.
 * Demo coordinates match `prototype/angiday-demo.html` (rounded to 3 decimals per privacy rule).
 */
export const MOCK_DISHES: Dish[] = (seedData.dishes as RawSeedDish[]).map(
  (raw, index) => {
    const palette = raw.illustration.palette;
    return {
      id: raw.id,
      name: raw.name,
      meals: raw.meals as Meal[],
      temp: raw.temp as DishTemp,
      isVeg: raw.is_veg,
      avoidTags: raw.avoid_tags as AvoidTag[],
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
        distanceMeters: raw.restaurant.demo_distance_m,
        lat: Number((10.777 + (index % 7) * 0.001).toFixed(3)),
        lng: Number((106.701 + Math.floor(index / 3) * 0.001).toFixed(3)),
      },
    };
  },
);

export const INITIAL_MOCK_HISTORY: HistoryEntry[] = [
  { dishId: 'comga', daysAgo: 1 },
  { dishId: 'phobo', daysAgo: 2 },
  { dishId: 'comtam', daysAgo: 3 },
  { dishId: 'bunchat', daysAgo: 5 },
  { dishId: 'bunrieu', daysAgo: 12 },
  { dishId: 'banhxeo', daysAgo: 20 },
];
