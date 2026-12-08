import { describe, expect, it, vi } from 'vitest';
import { performance } from 'node:perf_hooks';
import { createSuggestionService } from './suggestion';
import { createWeatherService } from './weather';
import type { SuggestionData, SuggestionRepository } from './suggestion';

const sample = (): SuggestionData => ({
  anchor: { name: 'Nhà', lat: 10, lng: 106 },
  settings: { avoid: [], window: 7, minRating: 4, minReviews: 50 }, history: [], selection: null,
  dishes: [{ id: 'a', name: 'Món A', meals: ['trua'], temp: 'tt', veg: false, avoid: [] }, { id: 'b', name: 'Món B', meals: ['trua'], temp: 'tt', veg: false, avoid: [] }],
  restaurants: [{ id: 'r1', name: 'Quán A', rating: 4.5, reviewCount: 100, lat: 10.001, lng: 106.001, verified: true, isPlaceholder: false }, { id: 'r2', name: 'Quán B', rating: 4.5, reviewCount: 100, lat: 10.002, lng: 106.002, verified: true, isPlaceholder: false }],
  links: [{ dishId: 'a', restaurantId: 'r1' }, { dishId: 'b', restaurantId: 'r2' }],
});
describe('suggestion service', () => {
  it('uses the target meal day for a reminder sent before local midnight', async () => {
    const data = sample(); data.dishes[0].avoid = ['vit'];
    const repository: SuggestionRepository = { load: vi.fn().mockResolvedValue(data), save: vi.fn() };
    const service = createSuggestionService({ repository, now: () => new Date('2025-01-28T16:42:00Z'), weather: { get: vi.fn().mockResolvedValue({ weather: 'mat', temperature: 28, fallback: false }) } });
    const result = await service.getForDate('trusted-user', 'trua', '2025-01-29');
    expect(repository.load).toHaveBeenCalledWith('trusted-user', 'trua', '2025-01-29');
    expect(result.suggestion?.dish.id).toBe('b');
  });
  it('stores a shuffle under the verified user and returns it after reload', async () => {
    const data = sample();
    const repository: SuggestionRepository = { load: vi.fn().mockImplementation(async () => data), save: vi.fn().mockImplementation(async (_user, _meal, _day, selection) => { data.selection = selection; }) };
    const service = createSuggestionService({ repository, now: () => new Date('2025-01-29T05:00:00Z'), weather: { get: vi.fn().mockResolvedValue({ weather: 'nong', temperature: 33, fallback: false }) } });
    const first = await service.get('trusted-user', 'trua');
    expect(first.suggestion?.reasons[0]).toContain('33°C');
    expect(first.suggestion?.maps?.google).toContain('google.com/maps/dir/');
    const shuffled = await service.shuffle('trusted-user', 'trua');
    expect(shuffled.suggestion?.dish.id).not.toBe(first.suggestion?.dish.id);
    expect(repository.save).toHaveBeenCalledWith('trusted-user', 'trua', '2025-01-29', expect.any(Object));
    expect((await service.get('trusted-user', 'trua')).suggestion?.dish.id).toBe(shuffled.suggestion?.dish.id);
  });
  it('excludes unverified real restaurants and marks placeholders with no directions', async () => {
    const data = sample(); data.restaurants[0].verified = false; data.restaurants[1].lat = null;
    data.restaurants[1].isPlaceholder = true; data.restaurants[1].verified = false;
    const repository: SuggestionRepository = { load: vi.fn().mockResolvedValue(data), save: vi.fn() };
    const service = createSuggestionService({ repository, now: () => new Date('2025-01-29T05:00:00Z'), weather: { get: vi.fn().mockResolvedValue({ weather: 'mat', temperature: null, fallback: true }) } });
    const result = await service.get('u', 'trua');
    expect(result.suggestion?.restaurant.is_placeholder).toBe(true);
    expect(result.suggestion?.restaurant.name).toContain('Quán minh họa:');
    expect(result.suggestion?.restaurant.distanceM).toBeNull();
    expect(result.suggestion?.directions).toBeNull();
    expect(result.suggestion?.maps).toBeNull();
    expect(result.suggestion?.reasons).toHaveLength(5);
    expect(result.suggestion?.reasons.at(-1)).toBe('Chưa có dữ liệu khoảng cách tới quán.');
    expect(result.suggestion?.reasons.some(r => /Trời|Mưa|Nắng|Dịu/i.test(r))).toBe(false);
    expect(result.weather.fallback).toBe(true);
  });
  it('returns null directions for a verified restaurant without coordinates', async () => {
    const data = sample(); data.dishes = [data.dishes[0]]; data.restaurants[0].lat = null;
    const service = createSuggestionService({ repository: { load: vi.fn().mockResolvedValue(data), save: vi.fn() }, weather: { get: vi.fn().mockResolvedValue({ weather: 'mat', temperature: null, fallback: true }) }, now: () => new Date('2025-01-29T05:00:00Z') });
    const result = await service.get('u', 'trua');
    expect(result.suggestion?.restaurant.is_placeholder).toBe(false);
    expect(result.suggestion?.directions).toBeNull();
    expect(result.suggestion?.restaurant.distanceM).toBeNull();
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
  it('prefers a verified restaurant to an illustrative placeholder', async () => {
    const data = sample(); data.dishes = [data.dishes[0]];
    data.restaurants[0].isPlaceholder = true; data.restaurants[0].verified = false;
    data.links.push({ dishId: 'a', restaurantId: 'r2' });
    const service = createSuggestionService({ repository: { load: vi.fn().mockResolvedValue(data), save: vi.fn() }, weather: { get: vi.fn().mockResolvedValue({ weather: 'mat', temperature: null, fallback: true }) }, now: () => new Date('2025-01-29T05:00:00Z') });
    expect((await service.get('u', 'trua')).suggestion?.restaurant.id).toBe('r2');
  });
  it('returns no suggestion when no restaurant is eligible', async () => {
    const data = sample(); data.restaurants = [];
    const service = createSuggestionService({ repository: { load: vi.fn().mockResolvedValue(data), save: vi.fn() }, weather: { get: vi.fn().mockResolvedValue({ weather: 'mat', temperature: null, fallback: true }) }, now: () => new Date('2025-01-29T05:00:00Z') });
    expect((await service.get('u', 'trua')).suggestion).toBeNull();
  });
  it('excludes hidden restaurants even when they are the only candidates', async () => {
    const data = sample();
    data.restaurants = data.restaurants.map(r => ({ ...r, isHidden: true }));
    const service = createSuggestionService({ repository: { load: vi.fn().mockResolvedValue(data), save: vi.fn() }, weather: { get: vi.fn().mockResolvedValue({ weather: 'mat', temperature: 28, fallback: false }) }, now: () => new Date('2025-01-29T05:00:00Z') });
    expect((await service.get('u', 'trua')).suggestion).toBeNull();
  });
  it('returns dish.imageUrl when present and null when absent (K2)', async () => {
    const data = sample();
    data.dishes = [{ ...data.dishes[0], imageUrl: '/dishes/phobo.webp' }];
    const service = createSuggestionService({ repository: { load: vi.fn().mockResolvedValue(data), save: vi.fn() }, weather: { get: vi.fn().mockResolvedValue({ weather: 'mat', temperature: 28, fallback: false }) }, now: () => new Date('2025-01-29T05:00:00Z') });
    const withImg = await service.get('u', 'trua');
    expect(withImg.suggestion?.dish.imageUrl).toBe('/dishes/phobo.webp');

    data.dishes = [{ ...data.dishes[0], imageUrl: null }];
    const withoutImg = await service.get('u', 'trua');
    expect(withoutImg.suggestion?.dish.imageUrl).toBeNull();
  });
  it('returns weather transparency metadata and matches reason label to WMO data (L2/L3)', async () => {
    const data = sample();
    data.mealTime = '17:00';
    const weatherGet = vi.fn().mockResolvedValue({
      weather: 'mat',
      temperature: 30,
      fallback: false,
      condition: 'nang',
      label: 'Nắng',
      observedAt: '17:00',
      source: 'hourly',
    });
    const service = createSuggestionService({
      repository: { load: vi.fn().mockResolvedValue(data), save: vi.fn() },
      weather: { get: weatherGet },
      now: () => new Date('2026-12-07T04:00:00Z'),
    });
    const result = await service.get('u', 'trua');
    expect(weatherGet).toHaveBeenCalledWith(10, 106, {
      now: new Date('2026-12-07T04:00:00Z'),
      targetDate: '2026-12-07',
      targetTime: '17:00',
    });
    expect(result.weather).toMatchObject({
      category: 'mat',
      temperatureC: 30,
      fallback: false,
      condition: 'nang',
      label: 'Nắng',
      anchorName: 'Nhà',
      observedAt: '17:00',
      source: 'hourly',
    });
    expect(result.suggestion?.reasons[0]).toBe('Nắng 30°C: hợp với món này.');
  });
});
