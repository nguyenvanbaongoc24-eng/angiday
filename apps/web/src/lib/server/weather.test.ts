import { describe, expect, it, vi } from 'vitest';
import { classifyWeather, createWeatherService } from './weather';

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

  it('requests current precipitation and avoids false rain alerts on sunny/cloudy trace drizzle (K4)', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ current: { weather_code: 80, temperature_2m: 29.8, precipitation: 0.1 } }),
        { status: 200 },
      ),
    );
    const service = createWeatherService({ fetcher });
    const res = await service.get(10.776, 106.701);
    expect(res).toEqual({ weather: 'mat', temperature: 29.8, fallback: false });
    const calledUrl = String(fetcher.mock.calls[0]?.[0]);
    expect(calledUrl).toContain('precipitation');
  });
});

describe('classifyWeather with actual precipitation (K4)', () => {
  it('classifies sunny and partly cloudy weather accurately', () => {
    expect(classifyWeather(0, 34, 0)).toEqual({ weather: 'nong', temperature: 34, fallback: false });
    expect(classifyWeather(2, 32, 0)).toEqual({ weather: 'nong', temperature: 32, fallback: false });
    expect(classifyWeather(2, 29.8, 0)).toEqual({ weather: 'mat', temperature: 29.8, fallback: false });
    expect(classifyWeather(3, 28, 0.2)).toEqual({ weather: 'mat', temperature: 28, fallback: false });
  });

  it('ignores trace light drizzle/shower codes (< 0.5mm) that caused false "Trời mưa 29.8°C" alerts', () => {
    expect(classifyWeather(51, 29.8, 0)).toEqual({ weather: 'mat', temperature: 29.8, fallback: false });
    expect(classifyWeather(53, 29.8, 0.2)).toEqual({ weather: 'mat', temperature: 29.8, fallback: false });
    expect(classifyWeather(61, 29.8, 0.4)).toEqual({ weather: 'mat', temperature: 29.8, fallback: false });
    expect(classifyWeather(80, 29.8, 0.0)).toEqual({ weather: 'mat', temperature: 29.8, fallback: false });
    expect(classifyWeather(80, 33.5, 0.1)).toEqual({ weather: 'nong', temperature: 33.5, fallback: false });
  });

  it('classifies real light rain (>= 0.5mm), heavy rain (>= 0.2mm), thunderstorms, and cloudy downpours (>= 1.0mm) as mua', () => {
    expect(classifyWeather(61, 27, 0.5)).toEqual({ weather: 'mua', temperature: 27, fallback: false });
    expect(classifyWeather(80, 28, 0.8)).toEqual({ weather: 'mua', temperature: 28, fallback: false });
    expect(classifyWeather(65, 24, 5.2)).toEqual({ weather: 'mua', temperature: 24, fallback: false });
    expect(classifyWeather(82, 25, 3.0)).toEqual({ weather: 'mua', temperature: 25, fallback: false });
    expect(classifyWeather(81, 30, 0.0)).toEqual({ weather: 'mat', temperature: 30, fallback: false });
    expect(classifyWeather(95, 26, 0.0)).toEqual({ weather: 'mua', temperature: 26, fallback: false });
    expect(classifyWeather(3, 28, 1.2)).toEqual({ weather: 'mua', temperature: 28, fallback: false });
  });
});
