import { describe, expect, it, vi } from 'vitest';
import { WEATHER_FALLBACK } from '@angiday/engine';
import { loadBatchWeather } from './batch-weather';

describe('batched weather', () => {
  it('uses one multi-location request with Asia/Bangkok timezone and stores rounded cell results', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: { cached: [], missing: [{ lat: 10.123, lng: 106.456 }, { lat: 11.123, lng: 107.456 }] }, error: null })
      .mockResolvedValueOnce({ error: null });
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            timezone: 'Asia/Bangkok',
            utc_offset_seconds: 25200,
            current: { time: '2026-12-08T11:00', weather_code: 61, temperature_2m: 25, precipitation: 1.5 },
          },
          {
            timezone: 'Asia/Bangkok',
            utc_offset_seconds: 25200,
            current: { time: '2026-12-08T11:00', weather_code: 0, temperature_2m: 33, precipitation: 0 },
          },
        ]),
      ),
    );
    const jobs = [
      { id: 'a', notifyAt: '2026-12-08T04:00:00Z', localDate: '2026-12-08', subscriptions: [], anchor: { lat: 10.1234, lng: 106.4564 } },
      { id: 'b', notifyAt: '2026-12-08T04:00:00Z', localDate: '2026-12-08', subscriptions: [], anchor: { lat: 11.1234, lng: 107.4564 } },
    ];
    const result = await loadBatchWeather(jobs, rpc, fetcher, () => Date.parse('2026-12-08T04:00:00Z'));
    expect(fetcher).toHaveBeenCalledOnce();
    const url = String(fetcher.mock.calls[0][0]);
    expect(url).toContain('timezone=Asia%2FBangkok');
    expect(url).toContain('current=temperature_2m%2Cweather_code%2Cprecipitation');
    expect(url).toContain('hourly=temperature_2m%2Cweather_code%2Cprecipitation%2Cprecipitation_probability');
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(result.get('a')).toMatchObject({ weather: 'mua', label: 'Mưa', temperature: 25, fallback: false, observedAt: '11:00' });
    expect(result.get('b')).toMatchObject({ weather: 'nong', label: 'Nắng', temperature: 33, fallback: false, observedAt: '11:00' });
  });

  it('does not classify dry drizzle (precip = 0) as rain and uses hourly slot for upcoming meal', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: { cached: [], missing: [{ lat: 21.029, lng: 105.854 }] }, error: null })
      .mockResolvedValueOnce({ error: null });
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          timezone: 'Asia/Bangkok',
          utc_offset_seconds: 25200,
          current: { time: '2026-12-07T16:30', weather_code: 51, temperature_2m: 29.8, precipitation: 0 },
          hourly: {
            time: ['2026-12-07T16:00', '2026-12-07T17:00'],
            temperature_2m: [30.1, 30.0],
            weather_code: [2, 0],
            precipitation: [0, 0],
            precipitation_probability: [0, 0],
          },
        }),
      ),
    );
    const jobs = [
      {
        id: 'hanoi-dinner',
        notifyAt: '2026-12-07T09:30:00Z',
        localDate: '2026-12-07',
        mealTime: '17:00',
        subscriptions: [],
        anchor: { lat: 21.0285, lng: 105.8542 },
      },
    ];
    const result = await loadBatchWeather(jobs, rpc, fetcher, () => Date.parse('2026-12-07T09:30:00Z'));
    expect(result.get('hanoi-dinner')).toMatchObject({
      weather: 'mat',
      label: 'Nắng',
      temperature: 30,
      source: 'hourly',
      observedAt: '17:00',
      fallback: false,
    });
  });

  it('fails closed without network when the budget store fails', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: 'error' } }), fetcher = vi.fn();
    const jobs = [{ id: 'a', notifyAt: '', subscriptions: [], anchor: { lat: 10, lng: 106 } }];
    const result = await loadBatchWeather(jobs, rpc, fetcher);
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.get('a')).toEqual(WEATHER_FALLBACK);
  });
});
