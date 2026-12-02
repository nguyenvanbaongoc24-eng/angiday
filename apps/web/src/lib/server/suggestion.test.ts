import { describe, expect, it, vi } from 'vitest';
import { performance } from 'node:perf_hooks';
import { createSuggestionService } from './suggestion';
import { createWeatherService } from './weather';
import type { SuggestionData, SuggestionRepository } from './suggestion';

const sample = (): SuggestionData => ({
  anchor: { name: 'Nhà', lat: 10, lng: 106 },
  settings: { avoid: [], window: 7, minRating: 4, minReviews: 50 }, history: [], selection: null,
  dishes: [{ id: 'a', name: 'Món A', meals: ['trua'], temp: 'tt', veg: false, avoid: [] }, { id: 'b', name: 'Món B', meals: ['trua'], temp: 'tt', veg: false, avoid: [] }],
  restaurants: [{ id: 'r1', name: 'Quán A', rating: 4.5, reviewCount: 100, lat: 10.001, lng: 106.001, verified: true }, { id: 'r2', name: 'Quán B', rating: 4.5, reviewCount: 100, lat: 10.002, lng: 106.002, verified: true }],
  links: [{ dishId: 'a', restaurantId: 'r1' }, { dishId: 'b', restaurantId: 'r2' }],
});
describe('suggestion service', () => {
  it('stores a shuffle under the verified user and returns it after reload', async () => {
    const data = sample();
    const repository: SuggestionRepository = { load: vi.fn().mockImplementation(async () => data), save: vi.fn().mockImplementation(async (_user, _meal, _day, selection) => { data.selection = selection; }) };
    const service = createSuggestionService({ repository, now: () => new Date('2025-01-29T05:00:00Z'), weather: { get: vi.fn().mockResolvedValue({ weather: 'nong', temperature: 33, fallback: false }) } });
    const first = await service.get('trusted-user', 'trua');
    expect(first.suggestion?.reasons[0]).toContain('33°C');
    expect(first.suggestion?.maps.google).toContain('google.com/maps/dir/');
    const shuffled = await service.shuffle('trusted-user', 'trua');
    expect(shuffled.suggestion?.dish.id).not.toBe(first.suggestion?.dish.id);
    expect(repository.save).toHaveBeenCalledWith('trusted-user', 'trua', '2025-01-29', expect.any(Object));
    expect((await service.get('trusted-user', 'trua')).suggestion?.dish.id).toBe(shuffled.suggestion?.dish.id);
  });
  it('does not suggest unverified restaurants or ones missing coordinates', async () => {
    const data = sample(); data.restaurants[0].verified = false; data.restaurants[1].lat = null;
    const repository: SuggestionRepository = { load: vi.fn().mockResolvedValue(data), save: vi.fn() };
    const service = createSuggestionService({ repository, now: () => new Date('2025-01-29T05:00:00Z'), weather: { get: vi.fn().mockResolvedValue({ weather: 'mat', temperature: null, fallback: true }) } });
    expect((await service.get('u', 'trua')).suggestion).toBeNull();
  });
  it('does not call weather when no anchor has been configured', async () => {
    const data = sample(); data.anchor = null;
    const weather = { get: vi.fn() }; const service = createSuggestionService({ repository: { load: vi.fn().mockResolvedValue(data), save: vi.fn() }, weather });
    await expect(service.get('u', 'trua')).rejects.toMatchObject({ code: 'anchor_missing' });
    expect(weather.get).not.toHaveBeenCalled();
  });
  it('responds within 500ms with a warm weather cache and mocked repository', async () => {
    const data = sample();
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ current: { weather_code: 0, temperature_2m: 28 } })));
    const service = createSuggestionService({ repository: { load: vi.fn().mockResolvedValue(data), save: vi.fn() }, weather: createWeatherService({ fetcher }), now: () => new Date('2025-01-29T05:00:00Z') });
    await service.get('u', 'trua');
    const start = performance.now(); await service.get('u', 'trua'); const duration = performance.now() - start;
    expect(duration).toBeLessThan(500); expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('selects the nearest eligible restaurant for a dish', async () => {
    const data = sample(); data.dishes = [data.dishes[0]];
    data.links.push({ dishId: 'a', restaurantId: 'r2' });
    const repository: SuggestionRepository = { load: vi.fn().mockResolvedValue(data), save: vi.fn() };
    const service = createSuggestionService({ repository, weather: { get: vi.fn().mockResolvedValue({ weather: 'mat', temperature: 28, fallback: false }) }, now: () => new Date('2025-01-29T05:00:00Z') });
    expect((await service.get('u', 'trua')).suggestion?.restaurant.id).toBe('r1');
  });
});
