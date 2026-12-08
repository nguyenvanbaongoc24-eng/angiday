import {
  WEATHER_FALLBACK,
  buildOpenMeteoForecastUrl,
  classifyWeatherObservation,
  resolveOpenMeteoWeather,
  type OpenMeteoForecastPayload,
  type ResolveWeatherOptions,
  type Weather,
  type WeatherCondition,
  type WeatherEvaluation,
  type WeatherSource,
} from '@angiday/engine';

export interface WeatherResult {
  weather: Weather;
  temperature: number | null;
  fallback: boolean;
  condition?: WeatherCondition | null;
  label?: string | null;
  wmoCode?: number | null;
  precipitationMm?: number | null;
  precipitationProbability?: number | null;
  source?: WeatherSource;
  observedAt?: string | null;
}

interface Options {
  fetcher?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  reserve?: (units: number) => Promise<boolean>;
}

const fallback: WeatherEvaluation = { ...WEATHER_FALLBACK };

export function classifyWeather(
  code: unknown,
  temperature: unknown,
  precipitation?: unknown,
  precipitationProbability?: unknown,
  mode: 'current' | 'hourly' = 'current',
): WeatherEvaluation {
  return classifyWeatherObservation({
    code,
    temperature,
    precipitation,
    precipitationProbability,
    mode,
  });
}

/** A per-process one-hour cache; pass anchor coordinates only. */
export function createWeatherService(options: Options = {}) {
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? 3000;
  const cache = new Map<string, { payload: OpenMeteoForecastPayload; expires: number }>();
  const pending = new Map<string, Promise<OpenMeteoForecastPayload | null>>();

  async function loadPayload(latitude: string, longitude: string, key: string): Promise<OpenMeteoForecastPayload | null> {
    const entry = cache.get(key);
    if (entry && entry.expires > now()) return entry.payload;
    const inflight = pending.get(key);
    if (inflight) return inflight;

    const promise = (async (): Promise<OpenMeteoForecastPayload | null> => {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        if (options.reserve && !(await options.reserve(1))) return null;
        const url = buildOpenMeteoForecastUrl(latitude, longitude);
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error('timeout'));
          }, timeoutMs);
        });
        const payload = await Promise.race([(async () => {
          const response = await fetcher(url, { signal: controller.signal, cache: 'no-store' });
          if (!response.ok) throw new Error('weather unavailable');
          const data: unknown = await response.json();
          if (!data || typeof data !== 'object') throw new Error('invalid weather');
          const parsed = data as OpenMeteoForecastPayload;
          const probe = resolveOpenMeteoWeather(parsed, { now: new Date(now()) });
          if (probe.fallback) throw new Error('invalid weather');
          return parsed;
        })(), timeout]);
        if (cache.size >= 500) cache.delete(cache.keys().next().value as string);
        cache.set(key, { payload, expires: now() + 3_600_000 });
        return payload;
      } catch {
        return null;
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    })();

    pending.set(key, promise);
    try {
      return await promise;
    } finally {
      pending.delete(key);
    }
  }

  async function get(lat: number, lng: number, target: ResolveWeatherOptions = {}): Promise<WeatherEvaluation> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return { ...fallback };
    }
    const latitude = Number(lat.toFixed(3)).toFixed(3);
    const longitude = Number(lng.toFixed(3)).toFixed(3);
    const key = `${latitude},${longitude}`;
    const payload = await loadPayload(latitude, longitude, key);
    if (!payload) return { ...fallback };
    return resolveOpenMeteoWeather(payload, {
      ...target,
      now: target.now ?? new Date(now()),
    });
  }

  return { get };
}

export const weatherService = createWeatherService();
