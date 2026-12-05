type Weather = 'mua' | 'nong' | 'mat';
export interface WeatherResult { weather: Weather; temperature: number | null; fallback: boolean }
interface Options { fetcher?: typeof fetch; now?: () => number; timeoutMs?: number; reserve?: (units: number) => Promise<boolean> }
const rain = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99]);
const other = new Set([0, 1, 2, 3, 45, 48, 71, 73, 75, 77, 85, 86]);
const fallback: WeatherResult = { weather: 'mat', temperature: null, fallback: true };
export function classifyWeather(code: unknown, temperature: unknown): WeatherResult {
  if (typeof code !== 'number' || (!rain.has(code) && !other.has(code)) || typeof temperature !== 'number' || !Number.isFinite(temperature)) return { ...fallback };
  return { weather: rain.has(code) ? 'mua' : temperature >= 32 ? 'nong' : 'mat', temperature, fallback: false };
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
        url.search = new URLSearchParams({ latitude, longitude, current: 'temperature_2m,weather_code' }).toString();
        const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('timeout')); }, timeoutMs); });
        const value = await Promise.race([(async () => {
          const response = await fetcher(url, { signal: controller.signal, cache: 'no-store' });
          if (!response.ok) throw new Error('weather unavailable');
          const data: unknown = await response.json();
          if (!data || typeof data !== 'object' || !('current' in data) || !data.current || typeof data.current !== 'object') throw new Error('invalid weather');
          const current = data.current as Record<string, unknown>;
          const code = current.weather_code, temperature = current.temperature_2m;
          const weather = classifyWeather(code, temperature);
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
