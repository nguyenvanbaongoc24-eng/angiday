import { describe, expect, it, vi } from 'vitest';
import { WEATHER_FALLBACK } from '@angiday/engine';
import { createWeatherService } from './weather';

describe('weather quota', () => {
  it('uses the fallback without fetching when the global budget is exhausted', async () => {
    const fetcher = vi.fn(), reserve = vi.fn().mockResolvedValue(false);
    const weather = createWeatherService({ fetcher, reserve });
    expect(await weather.get(10, 106)).toEqual(WEATHER_FALLBACK);
    expect(reserve).toHaveBeenCalledWith(1); expect(fetcher).not.toHaveBeenCalled();
  });
  it('fails closed when the budget store is unavailable', async () => {
    const fetcher = vi.fn(), reserve = vi.fn().mockRejectedValue(new Error('unavailable'));
    const weather = createWeatherService({ fetcher, reserve });
    expect((await weather.get(10, 106)).fallback).toBe(true); expect(fetcher).not.toHaveBeenCalled();
  });
});

const response = (
  code: number,
  temperature: number,
  precipitation = 0,
  extra: Record<string, unknown> = {},
) =>
  new Response(
    JSON.stringify({
      timezone: 'Asia/Bangkok',
      utc_offset_seconds: 25200,
      current: {
        time: '2026-12-08T11:00',
        weather_code: code,
        temperature_2m: temperature,
        precipitation,
      },
      ...extra,
    }),
    { status: 200 },
  );

describe('Open-Meteo weather service', () => {
  it('requests Asia/Bangkok timezone with current precipitation and hourly forecast fields', async () => {
    const fetcher = vi.fn().mockResolvedValue(response(0, 30, 0));
    const service = createWeatherService({ fetcher });
    const res = await service.get(21.0285, 105.8542);
    expect(res.weather).toBe('mat');
    expect(res.label).toBe('Nắng');
    expect(res.observedAt).toBe('11:00');
    const requestedUrl = String(fetcher.mock.calls[0][0]);
    expect(requestedUrl).toContain('timezone=Asia%2FBangkok');
    expect(requestedUrl).toContain('current=temperature_2m%2Cweather_code%2Cprecipitation');
    expect(requestedUrl).toContain('hourly=temperature_2m%2Cweather_code%2Cprecipitation%2Cprecipitation_probability');
  });

  it('prioritizes confirmed rain (precip > 0) over heat, then uses 32°C as the hot threshold', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(response(61, 35, 1.2))
      .mockResolvedValueOnce(response(0, 32, 0))
      .mockResolvedValueOnce(response(3, 31.9, 0));
    const service = createWeatherService({ fetcher });
    expect((await service.get(1, 1)).weather).toBe('mua');
    expect((await service.get(2, 2)).weather).toBe('nong');
    expect((await service.get(3, 3)).weather).toBe('mat');
  });

  it.each([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99])(
    'classifies WMO code %i as rain when precipitation > 0, and non-rain when precipitation is 0',
    async code => {
      const rainy = createWeatherService({ fetcher: vi.fn().mockResolvedValue(response(code, 35, 0.4)) });
      expect((await rainy.get(1, 1)).weather).toBe('mua');

      const dry = createWeatherService({ fetcher: vi.fn().mockResolvedValue(response(code, 29.8, 0)) });
      expect((await dry.get(1, 1)).weather).toBe('mat');
    },
  );

  it('resolves future meal hours from a single cached Open-Meteo payload per grid cell', async () => {
    let now = Date.parse('2026-12-08T04:00:00Z'); // 11:00 VN
    const fetcher = vi.fn().mockResolvedValue(
      response(0, 30, 0, {
        hourly: {
          time: ['2026-12-08T11:00', '2026-12-08T19:00'],
          temperature_2m: [30, 26],
          weather_code: [0, 80],
          precipitation: [0, 1.5],
          precipitation_probability: [0, 80],
        },
      }),
    );
    const service = createWeatherService({ fetcher, now: () => now });
    const lunch = await service.get(10.0001, 106.0001, { targetDate: '2026-12-08', targetTime: '11:30' });
    const dinner = await service.get(10.0002, 106.0002, { targetDate: '2026-12-08', targetTime: '19:00' });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(lunch.label).toBe('Nắng');
    expect(dinner.weather).toBe('mua');
    expect(dinner.label).toBe('Mưa rào');
    expect(dinner.observedAt).toBe('19:00');
    now += 3_600_000;
    await service.get(10.0001, 106.0001);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('coalesces simultaneous requests in the same grid cell', async () => {
    const fetcher = vi.fn().mockResolvedValue(response(0, 28, 0));
    const service = createWeatherService({ fetcher });
    await Promise.all([service.get(1, 1), service.get(1, 1)]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('falls back without caching on network failure or invalid response', async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response('{}'))
      .mockResolvedValueOnce(response(0, 33, 0));
    const service = createWeatherService({ fetcher });
    expect(await service.get(1, 1)).toEqual(WEATHER_FALLBACK);
    expect((await service.get(1, 1)).fallback).toBe(true);
    expect((await service.get(1, 1)).weather).toBe('nong');
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('falls back for unknown codes, HTTP failure, and invalid coordinates', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(response(999, 32, 0))
      .mockResolvedValueOnce(new Response('', { status: 500 }));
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
