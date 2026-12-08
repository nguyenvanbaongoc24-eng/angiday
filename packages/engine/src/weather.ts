import type { Weather, WeatherCondition, WeatherSource } from './types';

export const WEATHER_TIMEZONE = 'Asia/Bangkok';
export const WEATHER_UTC_OFFSET_SECONDS = 7 * 3600;
export const HOT_TEMPERATURE_C = 32;
export const HOURLY_RAIN_PROBABILITY_THRESHOLD = 60;

export interface WmoDescriptor {
  condition: WeatherCondition;
  label: string;
  isRainGroup: boolean;
}

export interface WeatherEvaluation {
  weather: Weather;
  temperature: number | null;
  fallback: boolean;
  condition: WeatherCondition | null;
  label: string | null;
  wmoCode: number | null;
  precipitationMm: number | null;
  precipitationProbability: number | null;
  source: WeatherSource;
  /** Local HH:mm in Asia/Bangkok corresponding to the observation or forecast slot used. */
  observedAt: string | null;
}

export interface WeatherObservationInput {
  code: unknown;
  temperature: unknown;
  precipitation?: unknown;
  precipitationProbability?: unknown;
  mode?: 'current' | 'hourly';
  observedAt?: string | null;
}

export interface OpenMeteoCurrentBlock {
  time?: unknown;
  temperature_2m?: unknown;
  weather_code?: unknown;
  precipitation?: unknown;
}

export interface OpenMeteoHourlyBlock {
  time?: unknown;
  temperature_2m?: unknown;
  weather_code?: unknown;
  precipitation?: unknown;
  precipitation_probability?: unknown;
}

export interface OpenMeteoForecastPayload {
  timezone?: unknown;
  utc_offset_seconds?: unknown;
  current?: OpenMeteoCurrentBlock | null;
  hourly?: OpenMeteoHourlyBlock | null;
}

export interface ResolveWeatherOptions {
  /** Current instant (UTC Date). */
  now?: Date;
  /** Local Vietnam date YYYY-MM-DD of the target meal. */
  targetDate?: string | null;
  /** Local Vietnam meal time HH:mm (e.g. '12:00', '17:30', '19:00'). */
  targetTime?: string | null;
}

export const WEATHER_FALLBACK: WeatherEvaluation = Object.freeze({
  weather: 'mat',
  temperature: null,
  fallback: true,
  condition: null,
  label: null,
  wmoCode: null,
  precipitationMm: null,
  precipitationProbability: null,
  source: 'fallback',
  observedAt: null,
});

const WMO_MAP = new Map<number, WmoDescriptor>([
  [0, { condition: 'nang', label: 'Nắng', isRainGroup: false }],
  [1, { condition: 'it_may', label: 'Ít mây', isRainGroup: false }],
  [2, { condition: 'co_may', label: 'Có mây', isRainGroup: false }],
  [3, { condition: 'nhieu_may', label: 'Nhiều mây', isRainGroup: false }],
  [45, { condition: 'suong_mu', label: 'Sương mù', isRainGroup: false }],
  [48, { condition: 'suong_mu', label: 'Sương mù', isRainGroup: false }],
  [51, { condition: 'mua_phun', label: 'Mưa phùn', isRainGroup: true }],
  [53, { condition: 'mua_phun', label: 'Mưa phùn', isRainGroup: true }],
  [55, { condition: 'mua_phun', label: 'Mưa phùn', isRainGroup: true }],
  [56, { condition: 'mua_phun', label: 'Mưa phùn', isRainGroup: true }],
  [57, { condition: 'mua_phun', label: 'Mưa phùn', isRainGroup: true }],
  [61, { condition: 'mua', label: 'Mưa', isRainGroup: true }],
  [63, { condition: 'mua', label: 'Mưa', isRainGroup: true }],
  [65, { condition: 'mua', label: 'Mưa', isRainGroup: true }],
  [66, { condition: 'mua', label: 'Mưa', isRainGroup: true }],
  [67, { condition: 'mua', label: 'Mưa', isRainGroup: true }],
  [71, { condition: 'tuyet', label: 'Tuyết', isRainGroup: false }],
  [73, { condition: 'tuyet', label: 'Tuyết', isRainGroup: false }],
  [75, { condition: 'tuyet', label: 'Tuyết', isRainGroup: false }],
  [77, { condition: 'tuyet', label: 'Tuyết', isRainGroup: false }],
  [80, { condition: 'mua_rao', label: 'Mưa rào', isRainGroup: true }],
  [81, { condition: 'mua_rao', label: 'Mưa rào', isRainGroup: true }],
  [82, { condition: 'mua_rao', label: 'Mưa rào', isRainGroup: true }],
  [85, { condition: 'tuyet', label: 'Tuyết', isRainGroup: false }],
  [86, { condition: 'tuyet', label: 'Tuyết', isRainGroup: false }],
  [95, { condition: 'dong', label: 'Dông', isRainGroup: true }],
  [96, { condition: 'dong', label: 'Dông', isRainGroup: true }],
  [97, { condition: 'dong', label: 'Dông', isRainGroup: true }],
  [99, { condition: 'dong', label: 'Dông', isRainGroup: true }],
]);

export function describeWmoCode(code: unknown): WmoDescriptor | null {
  if (typeof code !== 'number' || !Number.isInteger(code)) return null;
  return WMO_MAP.get(code) ?? null;
}

function finiteNonNegative(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

export function classifyWeatherObservation(input: WeatherObservationInput): WeatherEvaluation {
  const wmo = describeWmoCode(input.code);
  if (!wmo || typeof input.temperature !== 'number' || !Number.isFinite(input.temperature)) {
    return { ...WEATHER_FALLBACK };
  }

  const mode = input.mode ?? 'current';
  const precipitationMm = finiteNonNegative(input.precipitation);
  const precipitationProbability = finiteNonNegative(input.precipitationProbability);

  let isRaining = false;
  if (wmo.isRainGroup) {
    if (mode === 'hourly') {
      isRaining =
        (precipitationMm !== null && precipitationMm > 0) ||
        (precipitationProbability !== null && precipitationProbability >= HOURLY_RAIN_PROBABILITY_THRESHOLD);
    } else {
      // Current weather requires actual precipitation > 0 to report rain.
      isRaining = precipitationMm !== null && precipitationMm > 0;
    }
  }

  const observedAt =
    typeof input.observedAt === 'string' && /^\d{2}:\d{2}$/.test(input.observedAt)
      ? input.observedAt
      : null;

  if (isRaining) {
    return {
      weather: 'mua',
      temperature: input.temperature,
      fallback: false,
      condition: wmo.condition,
      label: wmo.label,
      wmoCode: input.code as number,
      precipitationMm,
      precipitationProbability,
      source: mode,
      observedAt,
    };
  }

  const category: Weather = input.temperature >= HOT_TEMPERATURE_C ? 'nong' : 'mat';
  const condition: WeatherCondition = wmo.isRainGroup
    ? (category === 'nong' ? 'nang' : 'co_may')
    : wmo.condition;
  const label = wmo.isRainGroup
    ? (category === 'nong' ? 'Nắng' : 'Có mây')
    : wmo.label;

  return {
    weather: category,
    temperature: input.temperature,
    fallback: false,
    condition,
    label,
    wmoCode: input.code as number,
    precipitationMm,
    precipitationProbability,
    source: mode,
    observedAt,
  };
}

interface BangkokDateParts {
  date: string;
  time: string;
  hourKey: string;
}

export function toBangkokDateParts(date: Date): BangkokDateParts {
  const shifted = new Date(date.getTime() + WEATHER_UTC_OFFSET_SECONDS * 1000);
  const iso = shifted.toISOString();
  const datePart = iso.slice(0, 10);
  const hourPart = iso.slice(11, 13);
  const minutePart = iso.slice(14, 16);
  return {
    date: datePart,
    time: `${hourPart}:${minutePart}`,
    hourKey: `${datePart}T${hourPart}:00`,
  };
}

function resolvePayloadOffsetSeconds(payload: OpenMeteoForecastPayload): number {
  if (typeof payload.utc_offset_seconds === 'number' && Number.isFinite(payload.utc_offset_seconds)) {
    return payload.utc_offset_seconds;
  }
  if (typeof payload.timezone === 'string') {
    const tz = payload.timezone.trim().toUpperCase();
    if (tz === 'GMT' || tz === 'UTC' || tz === 'ETC/UTC' || tz === 'ETC/GMT') return 0;
  }
  return WEATHER_UTC_OFFSET_SECONDS;
}

/**
 * Converts an Open-Meteo local timestamp string ("YYYY-MM-DDTHH:mm") with the
 * payload's `utc_offset_seconds` into Asia/Bangkok date/hour parts.
 */
function openMeteoTimeToBangkokParts(rawTime: unknown, offsetSeconds: number): BangkokDateParts | null {
  if (typeof rawTime !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(rawTime.trim());
  if (!match) return null;
  const utcLikeMs = Date.parse(`${match[1]}T${match[2]}:${match[3]}:${match[4] ?? '00'}Z`);
  if (!Number.isFinite(utcLikeMs)) return null;
  const actualUtcMs = utcLikeMs - offsetSeconds * 1000;
  return toBangkokDateParts(new Date(actualUtcMs));
}

function parseTargetMealSlot(
  options: ResolveWeatherOptions,
  nowParts: BangkokDateParts,
): { targetEpochMs: number; targetHourKey: string; targetHHmm: string } | null {
  const timeStr = typeof options.targetTime === 'string' ? options.targetTime.trim() : '';
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr);
  if (!timeMatch) return null;
  const dateStr =
    typeof options.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(options.targetDate.trim())
      ? options.targetDate.trim()
      : nowParts.date;
  const targetEpochMs = Date.parse(`${dateStr}T${timeMatch[1]}:${timeMatch[2]}:00+07:00`);
  if (!Number.isFinite(targetEpochMs)) return null;
  return {
    targetEpochMs,
    targetHourKey: `${dateStr}T${timeMatch[1]}:00`,
    targetHHmm: `${timeMatch[1]}:00`,
  };
}

/**
 * Builds the Open-Meteo Forecast URL with Asia/Bangkok timezone and both
 * `current` + `hourly` fields required for accurate meal weather evaluation.
 */
export function buildOpenMeteoForecastUrl(
  latitudes: string | readonly string[],
  longitudes: string | readonly string[],
): URL {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: Array.isArray(latitudes) ? latitudes.join(',') : String(latitudes),
    longitude: Array.isArray(longitudes) ? longitudes.join(',') : String(longitudes),
    timezone: WEATHER_TIMEZONE,
    current: 'temperature_2m,weather_code,precipitation',
    hourly: 'temperature_2m,weather_code,precipitation,precipitation_probability',
    forecast_days: '2',
  }).toString();
  return url;
}

/**
 * Resolves an Open-Meteo Forecast payload into a normalized WeatherEvaluation:
 * - Uses `hourly` at the meal's exact Asia/Bangkok hour when the target meal is in a future hour.
 * - Otherwise uses `current` (live observation) with `current.precipitation > 0` gating rain.
 * - Normalizes timestamps from either Asia/Bangkok or GMT/UTC payloads into Asia/Bangkok.
 */
export function resolveOpenMeteoWeather(
  payload: unknown,
  options: ResolveWeatherOptions = {},
): WeatherEvaluation {
  if (!payload || typeof payload !== 'object') return { ...WEATHER_FALLBACK };
  const record = payload as OpenMeteoForecastPayload;
  const offsetSeconds = resolvePayloadOffsetSeconds(record);
  const now = options.now ?? new Date();
  const nowParts = toBangkokDateParts(now);

  const targetSlot = parseTargetMealSlot(options, nowParts);
  const useHourly =
    targetSlot !== null &&
    targetSlot.targetEpochMs > now.getTime() &&
    targetSlot.targetHourKey !== nowParts.hourKey;

  if (useHourly && record.hourly && typeof record.hourly === 'object') {
    const hourly = record.hourly;
    const times = Array.isArray(hourly.time) ? hourly.time : null;
    const temps = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : null;
    const codes = Array.isArray(hourly.weather_code) ? hourly.weather_code : null;
    const precips = Array.isArray(hourly.precipitation) ? hourly.precipitation : null;
    const probs = Array.isArray(hourly.precipitation_probability) ? hourly.precipitation_probability : null;

    if (times && temps && codes) {
      let matchedIndex = -1;
      for (let i = 0; i < times.length; i++) {
        const slotParts = openMeteoTimeToBangkokParts(times[i], offsetSeconds);
        if (slotParts && slotParts.hourKey === targetSlot.targetHourKey) {
          matchedIndex = i;
          break;
        }
      }
      if (matchedIndex !== -1) {
        const slotParts = openMeteoTimeToBangkokParts(times[matchedIndex], offsetSeconds);
        const evaluated = classifyWeatherObservation({
          code: codes[matchedIndex],
          temperature: temps[matchedIndex],
          precipitation: precips ? precips[matchedIndex] : null,
          precipitationProbability: probs ? probs[matchedIndex] : null,
          mode: 'hourly',
          observedAt: slotParts?.time ?? targetSlot.targetHHmm,
        });
        if (!evaluated.fallback) return evaluated;
      }
    }
  }

  if (record.current && typeof record.current === 'object') {
    const current = record.current;
    const currentParts = openMeteoTimeToBangkokParts(current.time, offsetSeconds);
    return classifyWeatherObservation({
      code: current.weather_code,
      temperature: current.temperature_2m,
      precipitation: current.precipitation,
      mode: 'current',
      observedAt: currentParts?.time ?? nowParts.time,
    });
  }

  return { ...WEATHER_FALLBACK };
}
