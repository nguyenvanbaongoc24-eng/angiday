import { describe, expect, it } from 'vitest';
import {
  buildMapDirections,
  type Context,
  type Lunar,
  type Meal,
  type Weather,
} from './engine-contract';
import { INITIAL_HISTORY, SEED_DISHES } from './mock-dishes';
import {
  DEFAULT_MIN_REVIEWS,
  formatDistance,
  getVietnamMeal,
  realSuggestionEngine,
} from './real-engine';

function makeContext(overrides: Partial<Context> = {}): Context {
  return {
    dishes: SEED_DISHES,
    meal: 'trua',
    weather: 'mua',
    lunar: 'thuong',
    settings: {
      avoid: ['noitang'],
      window: 7,
      minRating: 4.0,
      minReviews: DEFAULT_MIN_REVIEWS,
    },
    history: INITIAL_HISTORY,
    anchors: { home: 'Nhà', work: 'Công ty' },
    ...overrides,
  };
}

describe('realSuggestionEngine (@angiday/engine adapter, A4.1)', () => {
  it('returns valid suggestions and 6 Vietnamese reasons for all 27 meal × weather × lunar combinations', () => {
    const meals: Meal[] = ['sang', 'trua', 'toi'];
    const weathers: Weather[] = ['nong', 'mua', 'mat'];
    const lunars: Lunar[] = ['thuong', 'mung1', 'ram'];

    for (const meal of meals) {
      for (const weather of weathers) {
        for (const lunar of lunars) {
          const ctx = makeContext({ meal, weather, lunar });
          const picked = realSuggestionEngine.pick(ctx, 3);
          expect(picked.all.length).toBeGreaterThan(0);
          expect(picked.sel).not.toBeNull();
          if (picked.sel) {
            expect(realSuggestionEngine.reasonsFor(picked.sel, ctx)).toHaveLength(
              6,
            );
          }
        }
      }
    }
  });

  it('drops duck dishes on mùng 1 âm and boosts vegetarian dishes', () => {
    const evals = realSuggestionEngine.evaluate(
      makeContext({ meal: 'toi', lunar: 'mung1' }),
    );
    expect(evals.find((e) => e.d.id === 'bunmangvit')?.drop).toContain(
      'Mùng 1 âm',
    );
    expect(evals.find((e) => e.d.id === 'launam')?.lb).toBe(6);
  });

  it('hides map directions when restaurant is placeholder or lat/lng is null', () => {
    // All seed dishes are placeholders with null coordinates
    expect(SEED_DISHES.every((d) => d.restaurant.is_placeholder)).toBe(true);
    expect(
      SEED_DISHES.every((d) => buildMapDirections(d.restaurant) === null),
    ).toBe(true);

    // Non-placeholder but missing lat or lng -> null
    expect(
      buildMapDirections({ lat: null, lng: 106.701, is_placeholder: false }),
    ).toBeNull();
    expect(
      buildMapDirections({ lat: 10.777, lng: null, is_placeholder: false }),
    ).toBeNull();

    // Has coordinates but still placeholder -> null
    expect(
      buildMapDirections({ lat: 10.777, lng: 106.701, is_placeholder: true }),
    ).toBeNull();

    // Verified restaurant with coordinates -> valid Google & Apple Maps deep links
    expect(
      buildMapDirections({ lat: 10.777, lng: 106.701, is_placeholder: false }),
    ).toEqual({
      googleMapsUrl:
        'https://www.google.com/maps/dir/?api=1&destination=10.777,106.701&travelmode=walking',
      appleMapsUrl: 'https://maps.apple.com/?daddr=10.777,106.701&dirflg=w',
    });
  });

  it('shuffles to a different dish when >= 2 candidates exist', () => {
    const ctx = makeContext();
    const first = realSuggestionEngine.pick(ctx, 7);
    const next = realSuggestionEngine.shuffle(
      ctx,
      first.sel?.d.id ?? null,
      7,
    );
    expect(next.sel).not.toBeNull();
    expect(next.sel?.d.id).not.toBe(first.sel?.d.id);
  });

  it('formats nullable distanceM from C1.2 engine contract cleanly', () => {
    expect(formatDistance(null)).toBe('Chưa có khoảng cách');
    expect(formatDistance(350)).toBe('350 m');
    expect(formatDistance(1250)).toBe('1,3 km');
  });

  it('picks default meal from Vietnam time (UTC+7: <10h sang, 10h-15h trua, >=15h toi)', () => {
    expect(getVietnamMeal(new Date('2026-12-07T17:00:00Z'))).toBe('sang'); // 00:00 VN
    expect(getVietnamMeal(new Date('2026-12-07T02:59:59Z'))).toBe('sang'); // 09:59 VN
    expect(getVietnamMeal(new Date('2026-12-07T03:00:00Z'))).toBe('trua'); // 10:00 VN
    expect(getVietnamMeal(new Date('2026-12-07T07:59:59Z'))).toBe('trua'); // 14:59 VN
    expect(getVietnamMeal(new Date('2026-12-07T08:00:00Z'))).toBe('toi'); // 15:00 VN
    expect(getVietnamMeal(new Date('2026-12-07T16:59:59Z'))).toBe('toi'); // 23:59 VN
  });
});
