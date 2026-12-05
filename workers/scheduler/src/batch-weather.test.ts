import { describe, expect, it, vi } from 'vitest';
import { loadBatchWeather } from './batch-weather';

describe('batched weather', () => {
  it('uses one multi-location request and stores rounded cell results', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { cached: [], missing: [{ lat: 10.123, lng: 106.456 }, { lat: 11.123, lng: 107.456 }] }, error: null }).mockResolvedValueOnce({ error: null });
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ current: { weather_code: 61, temperature_2m: 25 } }, { current: { weather_code: 0, temperature_2m: 33 } }])));
    const jobs = [{ id: 'a', notifyAt: '', subscriptions: [], anchor: { lat: 10.1234, lng: 106.4564 } }, { id: 'b', notifyAt: '', subscriptions: [], anchor: { lat: 11.1234, lng: 107.4564 } }];
    const result = await loadBatchWeather(jobs, rpc, fetcher);
    expect(fetcher).toHaveBeenCalledOnce(); expect(rpc).toHaveBeenCalledTimes(2);
    expect(result.get('a')).toEqual({ weather: 'mua', temperature: 25, fallback: false });
    expect(result.get('b')).toEqual({ weather: 'nong', temperature: 33, fallback: false });
  });
  it('fails closed without network when the budget store fails', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: 'error' } }), fetcher = vi.fn();
    const jobs = [{ id: 'a', notifyAt: '', subscriptions: [], anchor: { lat: 10, lng: 106 } }];
    const result = await loadBatchWeather(jobs, rpc, fetcher);
    expect(fetcher).not.toHaveBeenCalled(); expect(result.get('a')).toEqual({ weather: 'mat', temperature: null, fallback: true });
  });
});
