import { describe, expect, it } from 'vitest';
import type {
  EngineContext,
  LunarKind,
  Meal,
  WeatherKind,
} from './engine-contract';
import { INITIAL_MOCK_HISTORY, MOCK_DISHES } from './mock-dishes';
import { mockSuggestionEngine } from './mock-engine';

function makeContext(overrides: Partial<EngineContext> = {}): EngineContext {
  return {
    meal: 'trua',
    weather: 'mua',
    lunar: 'thuong',
    settings: {
      avoid: ['noitang'],
      repeatWindowDays: 7,
      minRating: 4.0,
    },
    history: INITIAL_MOCK_HISTORY,
    anchors: { home: 'Nhà', work: 'Công ty' },
    dishes: MOCK_DISHES,
    ...overrides,
  };
}

describe('mockSuggestionEngine (A1.3 adapter)', () => {
  it('returns valid suggestions and Vietnamese reasons for all 27 meal × weather × lunar combinations', () => {
    const meals: Meal[] = ['sang', 'trua', 'toi'];
    const weathers: WeatherKind[] = ['nong', 'mua', 'mat'];
    const lunars: LunarKind[] = ['thuong', 'mung1', 'ram'];

    for (const meal of meals) {
      for (const weather of weathers) {
        for (const lunar of lunars) {
          const ctx = makeContext({ meal, weather, lunar });
          const picked = mockSuggestionEngine.pick(ctx, 3);
          expect(picked.all.length).toBeGreaterThan(0);
          expect(picked.selected).not.toBeNull();
          if (picked.selected) {
            const reasons = mockSuggestionEngine.reasonsFor(
              picked.selected,
              ctx,
            );
            expect(reasons.length).toBe(6);
          }
        }
      }
    }
  });

  it('drops duck dishes on mùng 1 âm and boosts vegetarian dishes on mùng 1 and rằm', () => {
    const ctxMung1 = makeContext({ meal: 'toi', lunar: 'mung1' });
    const evals = mockSuggestionEngine.evaluate(ctxMung1);

    const duck = evals.find((e) => e.dish.id === 'bunmangvit');
    expect(duck?.dropReason).toContain('Mùng 1 âm');

    const veg = evals.find((e) => e.dish.id === 'launam');
    expect(veg?.lunarBonus).toBe(6);
  });

  it('drops dishes eaten within repeat window and below minRating', () => {
    const ctx = makeContext({ meal: 'sang', settings: { avoid: [], repeatWindowDays: 7, minRating: 4.0 } });
    const evals = mockSuggestionEngine.evaluate(ctx);

    const pho = evals.find((e) => e.dish.id === 'phobo');
    expect(pho?.dropReason).toContain('Mới ăn 2 ngày trước');

    const hutieu = evals.find((e) => e.dish.id === 'hutieu');
    expect(hutieu?.dropReason).toContain('dưới ngưỡng 4.0★');
  });

  it('is deterministic for equal seed and shuffle picks a different dish when ≥ 2 candidates exist', () => {
    const ctx = makeContext();
    const first = mockSuggestionEngine.pick(ctx, 7);
    const second = mockSuggestionEngine.pick(ctx, 7);
    expect(first.selected?.dish.id).toBe(second.selected?.dish.id);

    const shuffled = mockSuggestionEngine.shuffle(
      ctx,
      first.selected?.dish.id ?? null,
      7,
    );
    expect(shuffled.selected).not.toBeNull();
    expect(shuffled.selected?.dish.id).not.toBe(first.selected?.dish.id);
  });

  it('returns null selection when all candidates are filtered out', () => {
    const ctx = makeContext({
      settings: {
        avoid: ['thitcho', 'vit', 'haisan', 'cay', 'noitang', 'thitbo'],
        repeatWindowDays: 30,
        minRating: 4.8,
      },
    });
    const picked = mockSuggestionEngine.pick(ctx, 3);
    expect(picked.selected).toBeNull();
    expect(picked.all.every((e) => e.dropReason !== null)).toBe(true);
  });
});
