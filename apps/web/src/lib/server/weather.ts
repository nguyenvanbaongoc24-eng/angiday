type Weather = 'mua' | 'nong' | 'mat';
export interface WeatherResult { weather: Weather; temperature: number | null; fallback: boolean }
interface Options { fetcher?: typeof fetch; now?: () => number; timeoutMs?: number; reserve?: (units: number) => Promise<boolean> }
const storm = new Set([95, 96, 97, 99]);
const heavyRain = new Set([55, 56, 57, 63, 65, 66, 67, 81, 82]);
const lightRain = new Set([51, 53, 61, 80]);
const other = new Set([0, 1, 2, 3, 45, 48, 71, 73, 75, 77, 85, 86]);
const fallback: WeatherResult = { weather: 'mat', temperature: null, fallback: true };

/**
 * Maps Open-Meteo `current.weather_code`, `current.temperature_2m`, and optional
 * `current.precipitation` (mm) to Angiday's 3 categories (`mua`, `nong`, `mat`).
 *
 * Combining `weather_code` with actual `precipitation` prevents false `"Trời mưa"`
 * alerts in tropical/cloudy weather when Open-Meteo emits trace drizzle/shower codes
 * (`51`, `53`, `61`, `80`) with `0.0–0.4 mm` of actual rainfall.
 */
export function classifyWeather(code: unknown, temperature: unknown, precipitation?: unknown): WeatherResult {
  const isKnown = typeof code === 'number' && (storm.has(code) || heavyRain.has(code) || lightRain.has(code) || other.has(code));
  if (!isKnown || typeof temperature !== 'number' || !Number.isFinite(temperature)) return { ...fallback };
  const precip = typeof precipitation === 'number' && Number.isFinite(precipitation) && precipitation >= 0 ? precipitation : null;
  let isRain = false;
  if (storm.has(code)) {
    isRain = true;
  } else if (heavyRain.has(code)) {
    isRain = precip === null || precip >= 0.2;
  } else if (lightRain.has(code)) {
    isRain = precip === null || precip >= 0.5;
  } else if (precip !== null && precip >= 1.0) {
    isRain = true;
  }
  return { weather: isRain ? 'mua' : temperature >= 32 ? 'nong' : 'mat', temperature, fallback: false };
}

/** A per-process one-hour cache; pass anchor coordinates only. */
export function createWeatherService(options: Options = {}) {
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? 3000;
  const cache = new Map<string, { value: WeatherResult; expires: number }>();
  const pending = new Map<string, Promise<WeatherResult>>();
  async function get(lat: number, lng: number): Promise<WeatherResult> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { ...fallback };
    const latitude = Number(lat.toFixed(3)).toFixed(3), longitude = Number(lng.toFixed(3)).toFixed(3);
    const key = `${latitude},${longitude}`;
    const entry = cache.get(key);
    if (entry && entry.expires > now()) return entry.value;
    const inflight = pending.get(key);
    if (inflight) return inflight;
    const promise = (async (): Promise<WeatherResult> => {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        if (options.reserve && !(await options.reserve(1))) return { ...fallback };
        const url = new URL('https://api.open-meteo.com/v1/forecast');
        url.search = new URLSearchParams({ latitude, longitude, current: 'temperature_2m,weather_code,precipitation' }).toString();
        const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('timeout')); }, timeoutMs); });
        const value = await Promise.race([(async () => {
          const response = await fetcher(url, { signal: controller.signal, cache: 'no-store' });
          if (!response.ok) throw new Error('weather unavailable');
          const data: unknown = await response.json();
          if (!data || typeof data !== 'object' || !('current' in data) || !data.current || typeof data.current !== 'object') throw new Error('invalid weather');
          const current = data.current as Record<string, unknown>;
          const code = current.weather_code, temperature = current.temperature_2m, precipitation = current.precipitation;
          const weather = classifyWeather(code, temperature, precipitation);
          if (weather.fallback) throw new Error('invalid weather');
          return weather;
        })(), timeout]);
        if (cache.size >= 500) cache.delete(cache.keys().next().value as string);
        cache.set(key, { value, expires: now() + 3_600_000 });
        return value;
      } catch { return { ...fallback }; }
      finally { if (timer !== undefined) clearTimeout(timer); }
    })();
    pending.set(key, promise);
    try { return await promise; } finally { pending.delete(key); }
  }
  return { get };
}
export const weatherService = createWeatherService();
