import { classifyWeather, type WeatherResult } from '../../../apps/web/src/lib/server/weather';
import type { BatchJob } from './batch';

interface Cell { lat: number; lng: number }
interface Cached extends Cell { category: 'mua' | 'nong' | 'mat'; temperature: number | null }
type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data?: unknown; error: unknown }>;
const fallback: WeatherResult = { weather: 'mat', temperature: null, fallback: true };
const key = (c: Cell) => `${Number(c.lat).toFixed(3)},${Number(c.lng).toFixed(3)}`;
export async function loadBatchWeather(jobs: BatchJob[], rpc: Rpc, fetcher: typeof fetch = fetch): Promise<Map<string, WeatherResult>> {
  const cells = new Map<string, Cell>(), byJob = new Map<string, string>(), values = new Map<string, WeatherResult>();
  for (const job of jobs) {
    const anchor = job.anchor as Cell | undefined;
    if (!anchor || !Number.isFinite(Number(anchor.lat)) || !Number.isFinite(Number(anchor.lng))) continue;
    const cell = { lat: Math.round(Number(anchor.lat) * 1000) / 1000, lng: Math.round(Number(anchor.lng) * 1000) / 1000 };
    cells.set(key(cell), cell); byJob.set(job.id, key(cell));
  }
  try {
    const budget = await rpc('reserve_weather_batch', { p_cells: [...cells.values()] });
    if (budget.error || !budget.data || typeof budget.data !== 'object') throw new Error('Weather unavailable');
    const { cached, missing } = budget.data as { cached: Cached[]; missing: Cell[] };
    for (const cell of cached) values.set(key(cell), { weather: cell.category, temperature: cell.temperature, fallback: false });
    if (missing.length) {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({ latitude: missing.map(c => c.lat.toFixed(3)).join(','), longitude: missing.map(c => c.lng.toFixed(3)).join(','), current: 'temperature_2m,weather_code,precipitation' }).toString();
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetcher(url, { signal: controller.signal }); if (!response.ok) throw new Error('Weather unavailable');
        const raw: unknown = await response.json(); const locations = Array.isArray(raw) ? raw : [raw];
        if (locations.length !== missing.length) throw new Error('Weather unavailable');
        const toStore: (Cell & { category: string; temperature: number | null })[] = [];
        locations.forEach((location, i) => {
          const current = location && typeof location === 'object' ? (location as { current?: Record<string, unknown> }).current : undefined;
          const weather = classifyWeather(current?.weather_code, current?.temperature_2m, current?.precipitation);
          if (!weather.fallback) { values.set(key(missing[i]), weather); toStore.push({ ...missing[i], category: weather.weather, temperature: weather.temperature }); }
        });
        if (toStore.length) await rpc('store_weather_batch', { p_values: toStore });
      } finally { clearTimeout(timer); }
    }
  } catch { /* Fail closed to the documented weather fallback. */ }
  return new Map(jobs.map(job => [job.id, values.get(byJob.get(job.id) ?? '') ?? { ...fallback }]));
}
