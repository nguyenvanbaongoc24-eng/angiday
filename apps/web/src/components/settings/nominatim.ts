import { roundCoord3 } from './settings-contract';

export interface NominatimPlace {
  placeId: string;
  displayName: string;
  lat: number;
  lng: number;
}

interface RawNominatimItem {
  place_id?: number | string;
  display_name?: string;
  lat?: string;
  lon?: string;
}

/**
 * Bounding box covering Ho Chi Minh City (left/lon_min, top/lat_max, right/lon_max, bottom/lat_min).
 */
export const HCMC_VIEWBOX = '106.356,11.160,107.026,10.376';

const HCMC_CONTEXT_RE =
  /(hồ chí minh|ho chi minh|tp\.?\s*hcm|tphcm|\bhcm\b|sài gòn|sai gon)/i;

const MIN_INTERVAL_MS = 1100;
let lastRequestAt = 0;

/**
 * Appends Ho Chi Minh City context when the user enters a short street/ward name
 * without mentioning the city, keeping searches scoped to TP.HCM.
 */
export function buildNominatimQuery(rawQuery: string): string {
  const trimmed = rawQuery.trim();
  if (!trimmed) return '';
  if (HCMC_CONTEXT_RE.test(trimmed)) return trimmed;
  return `${trimmed}, TP. Hồ Chí Minh`;
}

export function parseNominatimResults(payload: unknown): NominatimPlace[] {
  if (!Array.isArray(payload)) return [];
  const results: NominatimPlace[] = [];

  for (const raw of payload as RawNominatimItem[]) {
    const lat = Number.parseFloat(raw.lat ?? '');
    const lng = Number.parseFloat(raw.lon ?? '');
    if (
      !raw.display_name ||
      Number.isNaN(lat) ||
      Number.isNaN(lng)
    ) {
      continue;
    }
    results.push({
      placeId: String(raw.place_id ?? `${lat},${lng}`),
      displayName: raw.display_name,
      lat: roundCoord3(lat),
      lng: roundCoord3(lng),
    });
  }

  return results;
}

/**
 * Geocodes a Ho Chi Minh City address via OpenStreetMap Nominatim.
 * Complies with Nominatim Usage Policy:
 * - Only triggered explicitly by user action (never auto-searched per keystroke).
 * - Client-side rate limit / debounce >= 1.1s between requests.
 * - Scoped to TP.HCM via `viewbox` + `bounded=1` and auto-appended HCMC context.
 * - Uses browser-native Referer (`strict-origin-when-cross-origin`) instead of forbidden
 *   CORS User-Agent header overrides in browser fetch.
 * - Coordinates immediately rounded to 3 decimal places.
 */
export async function searchNominatim(
  query: string,
  fetchImpl: typeof fetch = fetch,
): Promise<NominatimPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const now = Date.now();
  const waitMs = MIN_INTERVAL_MS - (now - lastRequestAt);
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  lastRequestAt = Date.now();

  const params = new URLSearchParams({
    q: buildNominatimQuery(trimmed),
    format: 'jsonv2',
    countrycodes: 'vn',
    viewbox: HCMC_VIEWBOX,
    bounded: '1',
    limit: '5',
    addressdetails: '0',
  });

  const response = await fetchImpl(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    {
      referrerPolicy: 'strict-origin-when-cross-origin',
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'vi',
      },
    },
  );

  if (!response.ok) {
    throw new Error(`Nominatim HTTP ${response.status}`);
  }

  const data: unknown = await response.json();
  return parseNominatimResults(data);
}
