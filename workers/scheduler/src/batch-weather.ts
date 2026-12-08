import {
  WEATHER_FALLBACK,
  buildOpenMeteoForecastUrl,
  resolveOpenMeteoWeather,
  toBangkokDateParts,
  type OpenMeteoForecastPayload,
  type WeatherEvaluation,
} from '@angiday/engine';
import type { WeatherResult } from '../../../apps/web/src/lib/server/weather';
import type { BatchJob } from './batch';

interface Cell { lat: number; lng: number }
interface Cached extends Cell { category: 'mua' | 'nong' | 'mat'; temperature: number | null }
type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data?: unknown; error: unknown }>;

const fallback: WeatherEvaluation = { ...WEATHER_FALLBACK };
const key = (c: Cell) => `${Number(c.lat).toFixed(3)},${Number(c.lng).toFixed(3)}`;

function cachedLabel(category: 'mua' | 'nong' | 'mat'): string {
  return category === 'mua' ? 'Mưa' : category === 'nong' ? 'Nắng nóng' : 'Dịu mát';
}

function resolveJobTargetTime(job: BatchJob): { targetDate: string | null; targetTime: string | null } {
  const localDate = typeof job.localDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(job.localDate) ? job.localDate : null;
  const mealTime = typeof job.mealTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(job.mealTime) ? job.mealTime : null;
  if (mealTime) return { targetDate: localDate, targetTime: mealTime };

  const notifyMs = Date.parse(job.notifyAt);
  const leadMinutes = typeof job.leadMinutes === 'number' && Number.isFinite(job.leadMinutes) && job.leadMinutes >= 0
    ? job.leadMinutes
    : null;
  if (Number.isFinite(notifyMs) && leadMinutes !== null) {
    const parts = toBangkokDateParts(new Date(notifyMs + leadMinutes * 60_000));
    return { targetDate: localDate ?? parts.date, targetTime: parts.time };
  }
  return { targetDate: localDate, targetTime: null };
}

export async function loadBatchWeather(
  jobs: BatchJob[],
  rpc: Rpc,
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<Map<string, WeatherResult>> {
  const cells = new Map<string, Cell>(), byJob = new Map<string, string>();
  const cachedByCell = new Map<string, WeatherResult>();
  const fetchedByCell = new Map<string, OpenMeteoForecastPayload>();
  const currentInstant = new Date(now());
  const nowParts = toBangkokDateParts(currentInstant);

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
    for (const cell of cached) {
      cachedByCell.set(key(cell), {
        weather: cell.category,
        temperature: cell.temperature,
        fallback: false,
        condition: null,
        label: cachedLabel(cell.category),
        source: 'current',
        observedAt: nowParts.time,
      });
    }
    if (missing.length) {
      const url = buildOpenMeteoForecastUrl(
        missing.map(c => c.lat.toFixed(3)),
        missing.map(c => c.lng.toFixed(3)),
      );
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetcher(url, { signal: controller.signal });
        if (!response.ok) throw new Error('Weather unavailable');
        const raw: unknown = await response.json();
        const locations = Array.isArray(raw) ? raw : [raw];
        if (locations.length !== missing.length) throw new Error('Weather unavailable');
        const toStore: (Cell & { category: string; temperature: number | null })[] = [];
        locations.forEach((location, i) => {
          if (!location || typeof location !== 'object') return;
          const payload = location as OpenMeteoForecastPayload;
          const currentWeather = resolveOpenMeteoWeather(payload, { now: currentInstant });
          if (!currentWeather.fallback) {
            fetchedByCell.set(key(missing[i]), payload);
            toStore.push({ ...missing[i], category: currentWeather.weather, temperature: currentWeather.temperature });
          }
        });
        if (toStore.length) await rpc('store_weather_batch', { p_values: toStore });
      } finally { clearTimeout(timer); }
    }
  } catch { /* Fail closed to the documented weather fallback. */ }

  return new Map(
    jobs.map(job => {
      const cellKey = byJob.get(job.id) ?? '';
      const fetchedPayload = fetchedByCell.get(cellKey);
      if (fetchedPayload) {
        const target = resolveJobTargetTime(job);
        const resolved = resolveOpenMeteoWeather(fetchedPayload, {
          now: currentInstant,
          targetDate: target.targetDate,
          targetTime: target.targetTime,
        });
        return [job.id, resolved];
      }
      return [job.id, cachedByCell.get(cellKey) ?? { ...fallback }];
    }),
  );
}
