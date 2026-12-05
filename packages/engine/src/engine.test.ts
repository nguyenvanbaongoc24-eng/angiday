import { describe, expect, it } from 'vitest';
import { DEFAULT_MIN_REVIEWS, evaluate, pick, reasonsFor, rng, shortWhy, shuffle } from '@angiday/engine';
import type { Context, Dish } from './types';

const dish = (id: string, overrides: Partial<Dish> = {}): Dish => ({ id, name: id, meals: ['trua'], temp: 'tt', veg: false, avoid: [], restaurant: { name: id, rating: 4, reviewCount: 50, distanceM: 100 }, ...overrides });
const context = (overrides: Partial<Context> = {}): Context => ({ dishes: [dish('a'), dish('b')], meal: 'trua', weather: 'mua', lunar: 'thuong', settings: { avoid: [], window: 7, minRating: 4, minReviews: DEFAULT_MIN_REVIEWS }, history: [], anchors: { home: 'Nhà', work: 'Công ty' }, ...overrides });

describe('prototype engine', () => {
  it('excludes restaurants on the supplied personal blacklist without changing other candidates', () => {
    const ctx = context({ dishes: [dish('a', { restaurant: { id: 'blocked', name: 'A', rating: 4, reviewCount: 50, distanceM: 10 } }), dish('b', { restaurant: { id: 'ok', name: 'B', rating: 4, reviewCount: 50, distanceM: 10 } })], blacklistRestaurantIds: ['blocked'] });
    expect(evaluate(ctx)[0].drop).toContain('không thích'); expect(evaluate(ctx)[1].drop).toBeNull();
    expect(pick(ctx, 0).sel?.d.id).toBe('b');
  });
  it('filters meal and applies hard filters in order', () => {
    const ctx = context({ lunar: 'mung1', dishes: [dish('excluded', { meals: ['sang'] }), dish('a', { avoid: ['vit'] })], settings: { avoid: ['vit'], window: 7, minRating: 4, minReviews: 50 }, history: [{ id: 'a', ago: 1 }] });
    expect(evaluate(ctx)).toHaveLength(1);
    expect(evaluate(ctx)[0].drop).toContain('Kiêng');
    ctx.settings.avoid = []; expect(evaluate(ctx)[0].drop).toContain('Mùng 1');
    ctx.lunar = 'thuong'; expect(evaluate(ctx)[0].drop).toContain('Mới ăn');
    ctx.history = [{ id: 'a', ago: 0 }]; expect(evaluate(ctx)[0].drop).toBe('Vừa chọn hôm nay');
    ctx.history = [{ id: 'a', ago: 7 }]; ctx.dishes[1].restaurant.rating = 3.9; expect(evaluate(ctx)[0].drop).toContain('dưới ngưỡng');
  });
  it('handles review count at and around threshold and missing', () => {
    const ctx = context({ dishes: [dish('ok'), dish('low', { restaurant: { name: 'x', rating: 4, reviewCount: 49, distanceM: 10 } }), dish('missing', { restaurant: { name: 'x', rating: 4, distanceM: 10 } }), dish('high', { restaurant: { name: 'x', rating: 4, reviewCount: 51, distanceM: 10 } })] });
    expect(evaluate(ctx).map(x => !!x.drop)).toEqual([false, true, true, false]);
    ctx.settings.minReviews = 49; expect(evaluate(ctx)[1].drop).toBeNull();
  });
  it.each([['mua', [4,1,-1]], ['nong', [-2,1,4]], ['mat', [2,2,1]]] as const)('scores weather %s', (weather, bonuses) => {
    const result = evaluate(context({ weather, dishes: [dish('hot', { temp: 'nong' }), dish('neutral'), dish('cool', { temp: 'mat' })] }));
    expect(result.map(x => x.wb)).toEqual(bonuses);
  });
  it.each(['mung1', 'ram'] as const)('adds vegetarian bonus on %s', lunar => {
    expect(evaluate(context({ lunar, dishes: [dish('veg', { veg: true }), dish('meat')] })).map(x => x.lb)).toEqual([6, 0]);
  });
  it('scores rating and clamps to 1', () => {
    const ctx = context({ weather: 'nong', dishes: [dish('a', { temp: 'nong', restaurant: { name: 'a', rating: 1, reviewCount: 50, distanceM: 10 } })] });
    expect(evaluate(ctx)[0].score).toBe(1);
  });
  it('is deterministic, returns empty, and falls back after 12 identical draws', () => {
    const ctx = context(); expect(pick(ctx, 0)).toEqual(pick(ctx, 0)); expect(rng(0)()).toBe(rng(0)());
    const current = pick(ctx, 0).sel!.d.id;
    const fallback = shuffle(ctx, current, 0);
    expect(fallback.seed).toBe(12); expect(fallback.sel?.d.id).not.toBe(current);
    expect(shuffle(ctx, current, 0)).toEqual(shuffle(ctx, current, 0));
    expect(pick(context({ dishes: [] }), 1).sel).toBeNull();
    expect(shuffle(context({ dishes: [] }), 'a', 0).sel).toBeNull();
    expect(shuffle(context({ dishes: [dish('a')] }), 'a', 0).sel?.d.id).toBe('a');
  });
  it('returns all six reasons and short explanations', () => {
    const ctx = context(); const selected = pick(ctx, 3).sel!;
    expect(reasonsFor(selected, ctx)).toHaveLength(6); expect(reasonsFor(selected, ctx)[5]).toContain('Công ty');
    expect(shortWhy(selected, ctx)).toContain('mưa');
    expect(shortWhy(evaluate(context({ lunar: 'ram', dishes: [dish('a', { veg: true })] }))[0], context({ lunar: 'ram' }))).toContain('Rằm');
  });
  it('uses the nearest history entry and prototype explanation branches', () => {
    const ctx = context({ weather: 'nong', lunar: 'mung1', history: [{ id: 'a', ago: 20 }, { id: 'a', ago: 8 }], dishes: [dish('a', { temp: 'nong', restaurant: { name: 'x', rating: 4, reviewCount: 50, distanceM: 1200 } })], settings: { avoid: ['vit'], window: 7, minRating: 4, minReviews: 50 } });
    const result = evaluate(ctx)[0]; const reasons = reasonsFor(result, ctx);
    expect(reasons[0]).toContain('không bị trừ'); expect(reasons[1]).toContain('Mùng 1'); expect(reasons[2]).toContain('8 ngày');
    expect(reasons[4]).toContain('đã kiêng'); expect(reasons[5]).toContain('1,2 km');
    expect(shortWhy(result, ctx)).toContain('trong tuần');
  });
  it('explains missing distance without inventing one', () => {
    const ctx = context({ dishes: [dish('a', { restaurant: { name: 'x', rating: 4, reviewCount: 50, distanceM: null } })] });
    expect(reasonsFor(evaluate(ctx)[0], ctx)[5]).toBe('Chưa có dữ liệu khoảng cách tới quán.');
  });
  it('uses actual temperature when provided and omits it when unavailable', () => {
    const ctx = context({ weather: 'nong', temperatureC: 32 });
    const result = evaluate(ctx)[0];
    expect(reasonsFor(result, ctx)[0]).toContain('32°C');
    expect(shortWhy(result, ctx)).toContain('32°C');
    ctx.temperatureC = null;
    expect(reasonsFor(result, ctx)[0]).not.toContain('°C');
    expect(shortWhy(result, ctx)).not.toContain('°C');
    delete ctx.temperatureC;
    expect(reasonsFor(result, ctx)[0]).toContain('35°C');
  });
  it('drops dishes whose restaurant is in per-user blockedRestaurants list', () => {
    const ctx = context({
      dishes: [dish('a', { restaurant: { name: 'Quán Chặn', rating: 4.5, reviewCount: 100, distanceM: 300 } })],
      settings: { avoid: [], window: 7, minRating: 4, minReviews: 50, blockedRestaurants: ['Quán Chặn'] },
    });
    expect(evaluate(ctx)[0]?.drop).toBe('Quán đã bị ẩn (2 lần không hài lòng)');
  });
});
