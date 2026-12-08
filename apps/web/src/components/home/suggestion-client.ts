import type { Meal, Weather } from './engine-contract';

/**
 * Typed HTTP client for `/api/suggestion`, `/api/suggestion/shuffle`,
 * `/api/history`, and `/api/feedback` matching `docs/API.md`.
 */

export interface ApiSuggestionDirections {
  google: string;
  apple: string;
}

export interface ApiSuggestionRestaurant {
  id: string;
  name: string;
  rating: number;
  reviewCount: number | null;
  distanceM: number | null;
  is_placeholder: boolean;
}

export interface ApiSuggestion {
  /**
   * Optional forward-compatible suggestion row ID.
   * NOTE: Current `docs/API.md` contract for GET /api/suggestion and
   * POST /api/suggestion/shuffle does not return `id` yet; when present
   * the UI links to `/s/{id}`.
   */
  id?: string;
  dish: {
    id: string;
    name: string;
    imageUrl?: string | null;
  };
  restaurant: ApiSuggestionRestaurant;
  reasons: string[];
  directions: ApiSuggestionDirections | null;
  maps: ApiSuggestionDirections | null;
}

export interface ApiWeather {
  category: Weather;
  temperatureC: number | null;
  fallback: boolean;
  condition?: string | null;
  label?: string | null;
  anchorName?: string | null;
  observedAt?: string | null;
  source?: 'current' | 'hourly' | 'fallback';
}

export interface ApiSuggestionPayload {
  suggestion: ApiSuggestion | null;
  weather: ApiWeather;
}

export interface ApiFeedbackResponse {
  ok: true;
  blocked: boolean;
  negativeCount: number;
}

export type SuggestionApiErrorCode =
  | 'unauthorized'
  | 'anchor_missing'
  | 'invalid_request'
  | 'server_error'
  | 'network_error';

export class SuggestionApiError extends Error {
  readonly status: number;
  readonly code: SuggestionApiErrorCode | string;

  constructor(
    status: number,
    message: string,
    code: SuggestionApiErrorCode | string = 'server_error',
  ) {
    super(message);
    this.name = 'SuggestionApiError';
    this.status = status;
    this.code = code;
  }
}

interface ApiErrorBody {
  error?: unknown;
  code?: unknown;
}

async function readJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function toApiError(
  status: number,
  body: unknown,
  fallbackMessage: string,
): SuggestionApiError {
  const errorBody =
    body && typeof body === 'object' ? (body as ApiErrorBody) : {};
  const message =
    typeof errorBody.error === 'string' && errorBody.error.trim().length > 0
      ? errorBody.error.trim()
      : fallbackMessage;

  if (status === 401) {
    return new SuggestionApiError(401, message, 'unauthorized');
  }
  if (status === 409) {
    const code =
      typeof errorBody.code === 'string' && errorBody.code.trim().length > 0
        ? errorBody.code.trim()
        : 'anchor_missing';
    return new SuggestionApiError(409, message, code);
  }
  if (status >= 400 && status < 500) {
    return new SuggestionApiError(
      status,
      message,
      typeof errorBody.code === 'string' ? errorBody.code : 'invalid_request',
    );
  }
  return new SuggestionApiError(
    status,
    message,
    typeof errorBody.code === 'string' ? errorBody.code : 'server_error',
  );
}

function parseDirections(raw: unknown): ApiSuggestionDirections | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.google !== 'string' || typeof record.apple !== 'string') {
    return null;
  }
  return { google: record.google, apple: record.apple };
}

function parseWeather(raw: unknown): ApiWeather {
  if (!raw || typeof raw !== 'object') {
    return {
      category: 'mat',
      temperatureC: null,
      fallback: true,
      condition: null,
      label: null,
      anchorName: null,
      observedAt: null,
      source: 'fallback',
    };
  }
  const record = raw as Record<string, unknown>;
  const category: Weather =
    record.category === 'mua' ||
    record.category === 'nong' ||
    record.category === 'mat'
      ? record.category
      : 'mat';
  const temperatureC =
    typeof record.temperatureC === 'number' && Number.isFinite(record.temperatureC)
      ? record.temperatureC
      : null;
  const fallback = Boolean(record.fallback);
  const condition =
    typeof record.condition === 'string' && record.condition.trim().length > 0
      ? record.condition.trim()
      : null;
  const label =
    typeof record.label === 'string' && record.label.trim().length > 0
      ? record.label.trim()
      : null;
  const anchorName =
    typeof record.anchorName === 'string' && record.anchorName.trim().length > 0
      ? record.anchorName.trim()
      : null;
  const observedAt =
    typeof record.observedAt === 'string' && /^\d{2}:\d{2}$/.test(record.observedAt.trim())
      ? record.observedAt.trim()
      : null;
  const source =
    record.source === 'current' ||
    record.source === 'hourly' ||
    record.source === 'fallback'
      ? record.source
      : fallback
        ? 'fallback'
        : undefined;
  return {
    category,
    temperatureC,
    fallback,
    ...(condition !== null ? { condition } : {}),
    ...(label !== null ? { label } : {}),
    ...(anchorName !== null ? { anchorName } : {}),
    ...(observedAt !== null ? { observedAt } : {}),
    ...(source !== undefined ? { source } : {}),
  };
}

export function parseSuggestionPayload(raw: unknown): ApiSuggestionPayload {
  if (!raw || typeof raw !== 'object') {
    throw new SuggestionApiError(
      502,
      'Dữ liệu gợi ý từ máy chủ không đúng định dạng. Vui lòng thử lại.',
      'server_error',
    );
  }
  const record = raw as Record<string, unknown>;
  const weather = parseWeather(record.weather);

  if (record.suggestion === null) {
    return { suggestion: null, weather };
  }
  if (!record.suggestion || typeof record.suggestion !== 'object') {
    throw new SuggestionApiError(
      502,
      'Dữ liệu gợi ý từ máy chủ không đúng định dạng. Vui lòng thử lại.',
      'server_error',
    );
  }

  const s = record.suggestion as Record<string, unknown>;
  const dish =
    s.dish && typeof s.dish === 'object'
      ? (s.dish as Record<string, unknown>)
      : null;
  const restaurant =
    s.restaurant && typeof s.restaurant === 'object'
      ? (s.restaurant as Record<string, unknown>)
      : null;

  if (
    !dish ||
    typeof dish.id !== 'string' ||
    typeof dish.name !== 'string' ||
    !restaurant ||
    typeof restaurant.id !== 'string' ||
    typeof restaurant.name !== 'string' ||
    typeof restaurant.rating !== 'number' ||
    !Number.isFinite(restaurant.rating)
  ) {
    throw new SuggestionApiError(
      502,
      'Dữ liệu món ăn hoặc quán ăn từ máy chủ bị thiếu. Vui lòng thử lại.',
      'server_error',
    );
  }

  const isPlaceholder = Boolean(restaurant.is_placeholder);
  const directions = isPlaceholder
    ? null
    : parseDirections(s.directions) ?? parseDirections(s.maps);
  const id =
    typeof s.id === 'string' && s.id.trim().length > 0
      ? s.id.trim()
      : undefined;

  return {
    suggestion: {
      ...(id ? { id } : {}),
      dish: {
        id: dish.id,
        name: dish.name,
        imageUrl: typeof dish.imageUrl === 'string' ? dish.imageUrl : null,
      },
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        rating: restaurant.rating,
        reviewCount:
          typeof restaurant.reviewCount === 'number' &&
          Number.isFinite(restaurant.reviewCount)
            ? restaurant.reviewCount
            : null,
        distanceM:
          typeof restaurant.distanceM === 'number' &&
          Number.isFinite(restaurant.distanceM)
            ? restaurant.distanceM
            : null,
        is_placeholder: isPlaceholder,
      },
      reasons: Array.isArray(s.reasons)
        ? s.reasons.filter((item): item is string => typeof item === 'string')
        : [],
      directions,
      maps: directions,
    },
    weather,
  };
}

export function getSuggestionDetailHref(
  suggestion: ApiSuggestion | null,
): string | null {
  if (!suggestion?.id) return null;
  const trimmed = suggestion.id.trim();
  if (!trimmed) return null;
  return `/s/${encodeURIComponent(trimmed)}`;
}

function resolveWeatherText(weather: ApiWeather): string {
  if (typeof weather.label === 'string' && weather.label.trim().length > 0) {
    return weather.label.trim();
  }
  return weather.category === 'mua'
    ? 'Mưa'
    : weather.category === 'nong'
      ? 'Nắng nóng'
      : 'Dịu mát';
}

export function formatWeatherLabel(weather: ApiWeather): string {
  if (weather.fallback) {
    return 'Chưa lấy được thời tiết';
  }
  const label = resolveWeatherText(weather);
  if (weather.temperatureC !== null) {
    return `${label} · ${Math.round(weather.temperatureC)}°C`;
  }
  return label;
}

export function formatWeatherSource(
  weather: ApiWeather,
  fallbackAnchorName?: string,
): string | null {
  if (weather.fallback) return null;
  const anchor =
    (typeof weather.anchorName === 'string' && weather.anchorName.trim()) ||
    (typeof fallbackAnchorName === 'string' && fallbackAnchorName.trim()) ||
    'điểm neo';
  const label = resolveWeatherText(weather);
  const timePart = weather.observedAt ? ` lúc ${weather.observedAt}` : '';
  const tempPart =
    weather.temperatureC !== null ? `, ${Math.round(weather.temperatureC)}°C` : '';
  return `Thời tiết tại ${anchor}${timePart}: ${label}${tempPart}`;
}

export async function fetchSuggestion(
  meal: Meal,
  signal?: AbortSignal,
): Promise<ApiSuggestionPayload> {
  let response: Response;
  try {
    response = await fetch(`/api/suggestion?meal=${encodeURIComponent(meal)}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new SuggestionApiError(
      0,
      'Không thể kết nối máy chủ để tải gợi ý. Hãy kiểm tra mạng và bấm Thử lại.',
      'network_error',
    );
  }

  const body = await readJsonSafe(response);
  if (!response.ok) {
    throw toApiError(
      response.status,
      body,
      'Không thể tải gợi ý lúc này. Hãy thử lại sau vài giây.',
    );
  }
  return parseSuggestionPayload(body);
}

export async function shuffleSuggestion(
  meal: Meal,
): Promise<ApiSuggestionPayload> {
  let response: Response;
  try {
    response = await fetch('/api/suggestion/shuffle', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meal }),
    });
  } catch {
    throw new SuggestionApiError(
      0,
      'Không thể kết nối máy chủ để đổi món. Hãy kiểm tra mạng và thử lại.',
      'network_error',
    );
  }

  const body = await readJsonSafe(response);
  if (!response.ok) {
    throw toApiError(
      response.status,
      body,
      'Không thể đổi món lúc này. Hãy thử lại sau vài giây.',
    );
  }
  return parseSuggestionPayload(body);
}

export async function recordEatenDish(dishId: string): Promise<{ ok: true }> {
  let response: Response;
  try {
    response = await fetch('/api/history', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dishId }),
    });
  } catch {
    throw new SuggestionApiError(
      0,
      'Không thể kết nối máy chủ để lưu lịch sử món ăn. Hãy thử lại.',
      'network_error',
    );
  }

  const body = await readJsonSafe(response);
  if (!response.ok) {
    throw toApiError(
      response.status,
      body,
      'Không thể ghi nhận món đã chọn lúc này. Hãy thử lại.',
    );
  }
  return { ok: true };
}

export async function submitRestaurantFeedback(
  restaurantId: string,
  positive: boolean,
): Promise<ApiFeedbackResponse> {
  let response: Response;
  try {
    response = await fetch('/api/feedback', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ restaurantId, positive }),
    });
  } catch {
    throw new SuggestionApiError(
      0,
      'Không thể kết nối máy chủ để gửi đánh giá quán. Hãy thử lại.',
      'network_error',
    );
  }

  const body = await readJsonSafe(response);
  if (!response.ok) {
    throw toApiError(
      response.status,
      body,
      'Không thể gửi đánh giá quán lúc này. Hãy thử lại.',
    );
  }

  const record =
    body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  return {
    ok: true,
    blocked: Boolean(record.blocked),
    negativeCount:
      typeof record.negativeCount === 'number' &&
      Number.isFinite(record.negativeCount)
        ? record.negativeCount
        : 0,
  };
}
