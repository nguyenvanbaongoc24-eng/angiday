import { describe, expect, it, vi } from 'vitest';
import { loadBatchWeather } from './batch-weather';

describe('batched weather', () => {
  it('uses one multi-location request and stores rounded cell results', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { cached: [], missing: [{ lat: 10.123, lng: 106.456 }, { lat: 11.123, lng: 107.456 }] }, error: null }).mockResolvedValueOnce({ error: null });
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ current: { weather_code: 61, temperature_2m: 25 } }, { current: { weather_code: 0, temperature_2m: 33 } }])));
    const jobs = [{ id: 'a', notifyAt: '', subscriptions: [], anchor: { lat: 10.1234, lng: 106.4564 } }, { id: 'b', notifyAt: '', subscriptions: [], anchor: { lat: 11.1234, lng: 107.4564 } }];
    const result = await loadBatchWeather(jobs, rpc, fetcher);
    expect(fetcher).toHaveBeenCalledOnce(); expect(rpc).toHaveBeenCalledTimes(2);
    expect(String(fetcher.mock.calls[0]?.[0])).toContain('precipitation');
    expect(result.get('a')).toEqual({ weather: 'mua', temperature: 25, fallback: false });
    expect(result.get('b')).toEqual({ weather: 'nong', temperature: 33, fallback: false });
  });
  it('filters out trace drizzle/shower false positives when precipitation is below threshold (K4)', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { cached: [], missing: [{ lat: 10.776, lng: 106.701 }, { lat: 10.78, lng: 106.71 }] }, error: null }).mockResolvedValueOnce({ error: null });
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          { current: { weather_code: 80, temperature_2m: 29.8, precipitation: 0.1 } },
          { current: { weather_code: 63, temperature_2m: 25.4, precipitation: 2.4 } },
        ]),
      ),
    );
    const jobs = [
      { id: 'dry-shower', notifyAt: '', subscriptions: [], anchor: { lat: 10.776, lng: 106.701 } },
      { id: 'real-rain', notifyAt: '', subscriptions: [], anchor: { lat: 10.78, lng: 106.71 } },
    ];
    const result = await loadBatchWeather(jobs, rpc, fetcher);
    expect(result.get('dry-shower')).toEqual({ weather: 'mat', temperature: 29.8, fallback: false });
    expect(result.get('real-rain')).toEqual({ weather: 'mua', temperature: 25.4, fallback: false });
  });
  it('fails closed without network when the budget store fails', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: 'error' } }), fetcher = vi.fn();
    const jobs = [{ id: 'a', notifyAt: '', subscriptions: [], anchor: { lat: 10, lng: 106 } }];
    const result = await loadBatchWeather(jobs, rpc, fetcher);
    expect(fetcher).not.toHaveBeenCalled(); expect(result.get('a')).toEqual({ weather: 'mat', temperature: null, fallback: true });
  });
});
