import { describe, expect, it, vi } from 'vitest';
import { createWeatherService } from './weather';

describe('weather quota', () => {
  it('uses the fallback without fetching when the global budget is exhausted', async () => {
    const fetcher = vi.fn(), reserve = vi.fn().mockResolvedValue(false);
    const weather = createWeatherService({ fetcher, reserve });
    expect(await weather.get(10, 106)).toEqual({ weather: 'mat', temperature: null, fallback: true });
    expect(reserve).toHaveBeenCalledWith(1); expect(fetcher).not.toHaveBeenCalled();
  });
  it('fails closed when the budget store is unavailable', async () => {
    const fetcher = vi.fn(), reserve = vi.fn().mockRejectedValue(new Error('unavailable'));
    const weather = createWeatherService({ fetcher, reserve });
    expect((await weather.get(10, 106)).fallback).toBe(true); expect(fetcher).not.toHaveBeenCalled();
  });
});

const response = (code: number, temperature: number) => new Response(JSON.stringify({ current: { weather_code: code, temperature_2m: temperature } }), { status: 200 });

describe('Open-Meteo weather service', () => {
  it('prioritizes rain over heat, then uses 32°C as the hot threshold', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(61, 35)).mockResolvedValueOnce(response(0, 32)).mockResolvedValueOnce(response(3, 31.9));
    const service = createWeatherService({ fetcher });
    expect((await service.get(1, 1)).weather).toBe('mua');
    expect((await service.get(2, 2)).weather).toBe('nong');
    expect((await service.get(3, 3)).weather).toBe('mat');
  });
  it.each([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99])('classifies WMO code %i as rain', async code => {
    const service = createWeatherService({ fetcher: vi.fn().mockResolvedValue(response(code, 35)) });
    expect((await service.get(1, 1)).weather).toBe('mua');
  });
  it('caches by 3-decimal grid cell for one hour', async () => {
    let now = 1000; const fetcher = vi.fn().mockResolvedValue(response(0, 30));
    const service = createWeatherService({ fetcher, now: () => now });
    await service.get(10.0001, 106.0001); await service.get(10.0002, 106.0002);
    expect(fetcher).toHaveBeenCalledTimes(1);
    now += 3_600_000; await service.get(10.0001, 106.0001);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('coalesces simultaneous requests in the same grid cell', async () => {
    const fetcher = vi.fn().mockResolvedValue(response(0, 28)); const service = createWeatherService({ fetcher });
    await Promise.all([service.get(1, 1), service.get(1, 1)]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('falls back without caching on network failure or invalid response', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(new Response('{}')).mockResolvedValueOnce(response(0, 33));
    const service = createWeatherService({ fetcher });
    expect(await service.get(1, 1)).toEqual({ weather: 'mat', temperature: null, fallback: true });
    expect((await service.get(1, 1)).fallback).toBe(true);
    expect((await service.get(1, 1)).weather).toBe('nong');
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it('falls back for unknown codes, HTTP failure, and invalid coordinates', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(999, 32)).mockResolvedValueOnce(new Response('', { status: 500 }));
    const service = createWeatherService({ fetcher });
    expect((await service.get(1, 1)).fallback).toBe(true);
    expect((await service.get(1, 1)).fallback).toBe(true);
    expect((await service.get(NaN, 1)).fallback).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('returns fallback after timeout even if fetch ignores abort', async () => {
    const fetcher = vi.fn().mockImplementation(() => new Promise(() => {}));
    const service = createWeatherService({ fetcher, timeoutMs: 10 });
    expect((await service.get(1, 1)).fallback).toBe(true);
  });
});
